<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PurchaseOrderStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\PurchaseOrderRequest;
use App\Http\Resources\PurchaseOrderResource;
use App\Models\InventoryLocation;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Services\DeliveryService;
use App\Services\PdfService;
use App\Services\PurchaseOrderService;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PurchaseOrderController extends Controller
{
    public function __construct(private PurchaseOrderService $orders) {}

    public function index(Request $request)
    {
        $query = PurchaseOrder::query()->with('customer:id,name', 'quotation:id,number,revision')
            ->select(['id', 'number', 'customer_po_number', 'customer_id', 'quotation_id', 'po_date', 'delivery_deadline', 'total', 'status', 'created_at'])
            ->withSum('items as ordered_qty', 'quantity')->withSum('items as delivered_qty', 'delivered_quantity');

        return PurchaseOrderResource::collection(ListQuery::apply($query, $request,
            ['number', 'customer_po_number', 'customer.name'],
            ['status' => 'status', 'customer_id' => 'customer_id', 'salesperson_id' => 'salesperson_id', 'date_from' => 'po_date', 'date_to' => 'po_date'],
            ['number', 'po_date', 'delivery_deadline', 'total', 'created_at']));
    }

    public function show(PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        $po = $purchaseOrder->load([
            'customer:id,name,code', 'quotation:id,number,revision', 'tender:id,number,reference_no,title', 'salesperson:id,name', 'creator:id,name',
            'items.adjustments', 'attachments',
            'deliveries' => fn ($q) => $q->select(['id', 'purchase_order_id', 'number', 'scheduled_date', 'delivered_date', 'status']),
            'invoices' => fn ($q) => $q->select(['id', 'purchase_order_id', 'number', 'invoice_date', 'due_date', 'total', 'paid_amount', 'credited_amount', 'status']),
            'statusHistory.changedBy:id,name',
            'supplierPurchaseOrders' => fn ($q) => $q->with('supplier:id,name')->select(['id', 'purchase_order_id', 'supplier_id', 'number', 'order_date', 'total', 'status']),
            'allocations' => fn ($q) => $q->with('product:id,sku,name', 'location:id,name')->where('status', 'allocated'),
        ]);
        foreach ($po->items as $item) {
            $item->setAttribute('remaining_to_deliver', $this->orders->remainingToDeliver($item));
        }

        return new PurchaseOrderResource($po);
    }

    public function store(PurchaseOrderRequest $request): JsonResponse
    {
        return (new PurchaseOrderResource($this->orders->create($request->validated())))->response()->setStatusCode(201);
    }

    public function update(PurchaseOrderRequest $request, PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        return new PurchaseOrderResource($this->orders->update($purchaseOrder, $request->validated()));
    }

    public function changeStatus(Request $request, PurchaseOrder $purchaseOrder): PurchaseOrderResource
    {
        $v = $request->validate(['status' => ['required', Rule::enum(PurchaseOrderStatus::class)], 'note' => ['nullable', 'string', 'max:500']]);

        return new PurchaseOrderResource($this->orders->changeStatus($purchaseOrder, PurchaseOrderStatus::from($v['status']), $v['note'] ?? null));
    }

    public function allocate(Request $request, PurchaseOrder $purchaseOrder): JsonResponse
    {
        $v = $request->validate([
            'purchase_order_item_id' => ['required', 'string'], 'location_id' => ['required', 'string', 'exists:inventory_locations,id'],
            'quantity' => ['required', 'numeric', 'gt:0'], 'notes' => ['nullable', 'string', 'max:500'],
        ]);
        $item = PurchaseOrderItem::with('product')->where('purchase_order_id', $purchaseOrder->id)->findOrFail($v['purchase_order_item_id']);
        $alloc = $this->orders->allocate($purchaseOrder, $item, InventoryLocation::findOrFail($v['location_id']), (string) $v['quantity'], $v['notes'] ?? null);

        return response()->json(['data' => $alloc], 201);
    }

    public function adjustment(Request $request, PurchaseOrder $purchaseOrder, DeliveryService $deliveries): JsonResponse
    {
        $v = $request->validate([
            'purchase_order_item_id' => ['required', 'string'], 'quantity' => ['required', 'numeric', 'gt:0'], 'reason' => ['required', 'string', 'max:500'],
        ]);
        $item = PurchaseOrderItem::with('purchaseOrder')->where('purchase_order_id', $purchaseOrder->id)->findOrFail($v['purchase_order_item_id']);

        return response()->json(['data' => $deliveries->authoriseAdjustment($item, (string) $v['quantity'], $v['reason'])], 201);
    }

    public function pdf(Request $request, PurchaseOrder $purchaseOrder, PdfService $pdf)
    {
        return $pdf->purchaseOrder($purchaseOrder, $request->boolean('download'));
    }
}
