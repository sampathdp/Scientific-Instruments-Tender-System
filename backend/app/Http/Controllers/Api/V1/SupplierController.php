<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\SupplierRequest;
use App\Http\Resources\BaseResource;
use App\Models\Supplier;
use App\Services\ActivityLogger;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SupplierController extends Controller
{
    public function __construct(private ActivityLogger $audit) {}

    public function index(Request $request)
    {
        $query = Supplier::query()
            ->select(['id', 'code', 'name', 'contact_person', 'phone', 'email', 'country', 'payment_terms_days', 'is_active', 'created_at'])
            ->withSum(['purchaseOrders as purchased' => fn ($q) => $q->where('status', '<>', 'cancelled')], 'total')
            ->withSum(['invoices as outstanding' => fn ($q) => $q->whereIn('status', ['unpaid', 'partially_paid'])], DB::raw('total - paid_amount'));

        return BaseResource::collection(ListQuery::apply($query, $request,
            ['name', 'code', 'contact_person', 'email'], ['is_active' => 'is_active'], ['name', 'code', 'created_at'], 'name', 'asc'));
    }

    public function show(Supplier $supplier): JsonResponse
    {
        $supplier->load('attachments');

        return response()->json(['data' => array_merge($supplier->toArray(), [
            'summary' => [
                'purchased' => $supplier->purchaseOrders()->where('status', '<>', 'cancelled')->sum('total'),
                'invoiced' => $supplier->invoices()->where('status', '<>', 'cancelled')->sum('total'),
                'paid' => $supplier->payments()->sum('amount'),
                'outstanding' => $supplier->invoices()->whereIn('status', ['unpaid', 'partially_paid'])->sum(DB::raw('total - paid_amount')),
            ],
            'recent_quotations' => $supplier->quotations()->latest()->limit(10)->get(['id', 'number', 'quotation_date', 'total', 'status']),
            'recent_purchase_orders' => $supplier->purchaseOrders()->latest()->limit(10)->get(['id', 'number', 'order_date', 'total', 'status']),
            'recent_invoices' => $supplier->invoices()->latest()->limit(10)->get(['id', 'number', 'supplier_invoice_number', 'invoice_date', 'due_date', 'total', 'paid_amount', 'status']),
            'recent_payments' => $supplier->payments()->latest()->limit(10)->get(['id', 'number', 'payment_date', 'method', 'amount', 'reference']),
        ])]);
    }

    public function store(SupplierRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['code'] ??= 'SUP-'.str_pad((string) (Supplier::withTrashed()->count() + 1), 3, '0', STR_PAD_LEFT);
        $supplier = Supplier::create($data);
        $this->audit->log('created', 'suppliers', $supplier, "Supplier {$supplier->name} created");

        return response()->json(['data' => $supplier], 201);
    }

    public function update(SupplierRequest $request, Supplier $supplier): JsonResponse
    {
        $supplier->fill($request->validated());
        $changes = $this->audit->diff($supplier);
        $supplier->save();
        $this->audit->log('updated', 'suppliers', $supplier, null, $changes);

        return response()->json(['data' => $supplier]);
    }

    public function destroy(Supplier $supplier): JsonResponse
    {
        $supplier->update(['is_active' => false]);
        $supplier->delete();
        $this->audit->log('archived', 'suppliers', $supplier, "Supplier {$supplier->name} archived");

        return response()->json(['message' => 'Supplier archived.']);
    }
}
