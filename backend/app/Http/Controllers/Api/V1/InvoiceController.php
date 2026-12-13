<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\InvoiceRequest;
use App\Http\Resources\InvoiceResource;
use App\Models\Invoice;
use App\Models\PurchaseOrder;
use App\Services\InvoiceService;
use App\Services\PdfService;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InvoiceController extends Controller
{
    public function __construct(private InvoiceService $invoices) {}

    public function index(Request $request)
    {
        $q = Invoice::query()->with('customer:id,name', 'purchaseOrder:id,number')
            ->select(['id', 'number', 'customer_id', 'purchase_order_id', 'invoice_date', 'due_date', 'total', 'paid_amount', 'credited_amount', 'status', 'created_at']);
        if ($request->boolean('open')) {
            $q->whereIn('status', ['issued', 'partially_paid', 'overdue']);
        }

        return InvoiceResource::collection(ListQuery::apply($q, $request, ['number', 'customer.name', 'purchaseOrder.number'],
            ['status' => 'status', 'customer_id' => 'customer_id', 'purchase_order_id' => 'purchase_order_id', 'date_from' => 'invoice_date', 'date_to' => 'invoice_date'],
            ['number', 'invoice_date', 'due_date', 'total', 'created_at']));
    }

    public function show(Invoice $invoice): InvoiceResource
    {
        return new InvoiceResource($invoice->load(
            'customer:id,name,code,billing_address', 'purchaseOrder:id,number,customer_po_number', 'delivery:id,number',
            'items', 'creator:id,name', 'issuer:id,name', 'creditNotes.creator:id,name',
            'allocations.payment:id,number,payment_date,method,bank_reference', 'attachments'
        ));
    }

    public function store(InvoiceRequest $request): JsonResponse
    {
        $data = $request->validated();
        $invoice = $this->invoices->createFromPurchaseOrder(PurchaseOrder::findOrFail($data['purchase_order_id']), $data);

        return (new InvoiceResource($invoice))->response()->setStatusCode(201);
    }

    public function issue(Invoice $invoice): InvoiceResource
    {
        return new InvoiceResource($this->invoices->issue($invoice));
    }

    public function cancel(Request $request, Invoice $invoice): InvoiceResource
    {
        $v = $request->validate(['reason' => ['required', 'string', 'max:500']]);

        return new InvoiceResource($this->invoices->cancel($invoice, $v['reason']));
    }

    public function creditNote(Request $request, Invoice $invoice): JsonResponse
    {
        $v = $request->validate(['amount' => ['required', 'numeric', 'gt:0'], 'reason' => ['required', 'string', 'max:500'], 'credit_date' => ['nullable', 'date']]);

        return response()->json(['data' => $this->invoices->creditNote($invoice, $v)], 201);
    }

    public function pdf(Request $request, Invoice $invoice, PdfService $pdf)
    {
        return $pdf->invoice($invoice, $request->boolean('download'));
    }
}
