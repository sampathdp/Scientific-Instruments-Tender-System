<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\DeliveryRequest;
use App\Http\Resources\DeliveryResource;
use App\Models\Delivery;
use App\Models\Installation;
use App\Models\PurchaseOrder;
use App\Services\DeliveryService;
use App\Services\PdfService;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DeliveryController extends Controller
{
    public function __construct(private DeliveryService $deliveries) {}

    public function index(Request $request)
    {
        $q = Delivery::query()->with('customer:id,name', 'purchaseOrder:id,number,delivery_deadline')->withCount('items');

        return DeliveryResource::collection(ListQuery::apply($q, $request, ['number', 'customer.name', 'purchaseOrder.number', 'recipient_name'],
            ['status' => 'status', 'customer_id' => 'customer_id', 'purchase_order_id' => 'purchase_order_id', 'date_from' => 'scheduled_date', 'date_to' => 'scheduled_date'],
            ['number', 'scheduled_date', 'delivered_date', 'created_at']));
    }

    public function show(Delivery $delivery): DeliveryResource
    {
        $delivery->load('customer:id,name,code', 'purchaseOrder:id,number,customer_po_number,delivery_deadline', 'location:id,name', 'creator:id,name',
            'items.product:id,sku,name,unit,is_serialized', 'items.service:id,code,name', 'items.serials:id,delivery_item_id,serial_number',
            'installations.completedBy:id,name', 'attachments');

        $available = [];
        foreach ($delivery->items as $item) {
            if ($item->product?->is_serialized && ! $delivery->stock_issued) {
                $available[$item->id] = \App\Models\EquipmentSerial::where('product_id', $item->product_id)->where('location_id', $delivery->location_id)
                    ->whereIn('status', ['in_stock', 'allocated'])->orderBy('serial_number')->pluck('serial_number');
            }
        }

        return (new DeliveryResource($delivery))->additional(['meta' => ['available_serials' => (object) $available]]);
    }

    public function store(DeliveryRequest $request): JsonResponse
    {
        $data = $request->validated();
        $po = PurchaseOrder::findOrFail($data['purchase_order_id']);

        return (new DeliveryResource($this->deliveries->create($po, $data)))->response()->setStatusCode(201);
    }

    public function action(Request $request, Delivery $delivery, string $action)
    {
        $result = match ($action) {
            'schedule' => $this->deliveries->schedule($delivery, $request->validate(['scheduled_date' => ['required', 'date']])['scheduled_date']),
            'dispatch' => $this->deliveries->dispatch($delivery, $request->validate([
                'dispatched_date' => ['nullable', 'date'], 'vehicle_no' => ['nullable', 'string', 'max:30'], 'driver_name' => ['nullable', 'string', 'max:255'],
                'serials' => ['nullable', 'array'], 'serials.*.delivery_item_id' => ['required', 'string'],
                'serials.*.serial_numbers' => ['array'], 'serials.*.serial_numbers.*' => ['string', 'max:100'],
            ])),
            'confirm' => $this->deliveries->confirm($delivery, $request->validate([
                'delivered_date' => ['nullable', 'date'], 'recipient_name' => ['required', 'string', 'max:255'],
                'recipient_designation' => ['nullable', 'string', 'max:255'], 'recipient_phone' => ['nullable', 'string', 'max:40'],
                'notes' => ['nullable', 'string', 'max:1000'],
                'items' => ['nullable', 'array'], 'items.*.id' => ['required', 'string'], 'items.*.delivered_quantity' => ['required', 'numeric', 'min:0'],
            ])),
            'complete' => $this->deliveries->complete($delivery),
            'cancel' => tap(null, fn () => $this->deliveries->cancel($delivery)),
            default => abort(404),
        };

        return $result ? new DeliveryResource($result) : response()->json(['message' => 'Delivery cancelled.']);
    }

    public function scheduleInstallation(Request $request, Delivery $delivery): JsonResponse
    {
        $v = $request->validate([
            'delivery_item_id' => ['nullable', 'string', 'exists:delivery_items,id'], 'scheduled_date' => ['required', 'date'],
            'technician' => ['nullable', 'string', 'max:255'], 'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        return response()->json(['data' => $this->deliveries->scheduleInstallation($delivery, $v)], 201);
    }

    public function completeInstallation(Request $request, Delivery $delivery, Installation $installation): JsonResponse
    {
        $v = $request->validate([
            'completed_date' => ['nullable', 'date'], 'technician' => ['nullable', 'string', 'max:255'],
            'customer_signoff_name' => ['required', 'string', 'max:255'], 'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        return response()->json(['data' => $this->deliveries->completeInstallation($delivery, $installation, $v)]);
    }

    public function pdf(Request $request, Delivery $delivery, PdfService $pdf)
    {
        return $pdf->deliveryNote($delivery, $request->boolean('download'));
    }
}
