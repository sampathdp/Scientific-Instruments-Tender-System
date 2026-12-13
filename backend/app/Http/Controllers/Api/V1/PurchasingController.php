<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\SupplierPurchaseOrderStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\PurchasingRequest;
use App\Http\Resources\BaseResource;
use App\Http\Resources\SupplierInvoiceResource;
use App\Http\Resources\SupplierPurchaseOrderResource;
use App\Models\GoodsReceipt;
use App\Models\PurchaseRequest;
use App\Models\SupplierInvoice;
use App\Models\SupplierPayment;
use App\Models\SupplierPurchaseOrder;
use App\Models\SupplierQuotation;
use App\Services\PdfService;
use App\Services\PurchasingService;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Purchasing workflow endpoints:
 * purchase requests → supplier quotations (+comparison) → supplier POs → goods receipts → supplier invoices → supplier payments.
 */
class PurchasingController extends Controller
{
    public function __construct(private PurchasingService $purchasing) {}

    // ----- Purchase requests
    public function requests(Request $request)
    {
        $q = PurchaseRequest::query()->with('purchaseOrder:id,number', 'requester:id,name')->withCount('items', 'supplierQuotations');

        return BaseResource::collection(ListQuery::apply($q, $request, ['number'], ['status' => 'status'], ['number', 'request_date', 'created_at']));
    }

    public function showRequest(PurchaseRequest $purchaseRequest): JsonResponse
    {
        $pr = $purchaseRequest->load('items.product:id,sku,name,unit', 'purchaseOrder:id,number,customer_id', 'requester:id,name',
            'supplierQuotations.supplier:id,name', 'supplierPurchaseOrders.supplier:id,name');

        return response()->json(['data' => array_merge($pr->toArray(), ['comparison' => $this->purchasing->comparison($pr)])]);
    }

    public function storeRequest(PurchasingRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->purchasing->createPurchaseRequest($request->validated())], 201);
    }

    // ----- Supplier quotations
    public function supplierQuotations(Request $request)
    {
        $q = SupplierQuotation::query()->with('supplier:id,name', 'purchaseRequest:id,number');

        return BaseResource::collection(ListQuery::apply($q, $request, ['number', 'supplier_reference', 'supplier.name'],
            ['status' => 'status', 'supplier_id' => 'supplier_id', 'purchase_request_id' => 'purchase_request_id'], ['number', 'quotation_date', 'total', 'created_at']));
    }

    public function showSupplierQuotation(SupplierQuotation $supplierQuotation): JsonResponse
    {
        return response()->json(['data' => $supplierQuotation->load('supplier:id,name,code', 'purchaseRequest:id,number', 'items.product:id,sku,name,unit', 'attachments')]);
    }

    public function storeSupplierQuotation(PurchasingRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->purchasing->createSupplierQuotation($request->validated())], 201);
    }

    public function decideSupplierQuotation(Request $request, SupplierQuotation $supplierQuotation): JsonResponse
    {
        $v = $request->validate(['decision' => ['required', 'in:accepted,rejected']]);

        return response()->json(['data' => $this->purchasing->decideSupplierQuotation($supplierQuotation, $v['decision'])]);
    }

    // ----- Supplier purchase orders
    public function supplierOrders(Request $request)
    {
        $q = SupplierPurchaseOrder::query()->with('supplier:id,name', 'purchaseOrder:id,number');

        return SupplierPurchaseOrderResource::collection(ListQuery::apply($q, $request, ['number', 'supplier.name'],
            ['status' => 'status', 'supplier_id' => 'supplier_id', 'purchase_order_id' => 'purchase_order_id', 'date_from' => 'order_date', 'date_to' => 'order_date'],
            ['number', 'order_date', 'expected_date', 'total', 'created_at']));
    }

    public function showSupplierOrder(SupplierPurchaseOrder $supplierPurchaseOrder): SupplierPurchaseOrderResource
    {
        return new SupplierPurchaseOrderResource($supplierPurchaseOrder->load(
            'supplier:id,name,code,address,phone,email', 'supplierQuotation:id,number', 'purchaseRequest:id,number', 'purchaseOrder:id,number',
            'location:id,name', 'items.product:id,sku,name,unit,is_serialized', 'goodsReceipts.items', 'goodsReceipts.receiver:id,name',
            'supplierInvoices', 'attachments'
        ));
    }

    public function storeSupplierOrder(PurchasingRequest $request): JsonResponse
    {
        return (new SupplierPurchaseOrderResource($this->purchasing->createSupplierPurchaseOrder($request->validated())))->response()->setStatusCode(201);
    }

    public function supplierOrderStatus(Request $request, SupplierPurchaseOrder $supplierPurchaseOrder): SupplierPurchaseOrderResource
    {
        $v = $request->validate(['status' => ['required', 'in:issued,cancelled,closed']]);

        return new SupplierPurchaseOrderResource($this->purchasing->changeSupplierPOStatus($supplierPurchaseOrder, SupplierPurchaseOrderStatus::from($v['status'])));
    }

    public function receive(PurchasingRequest $request, SupplierPurchaseOrder $supplierPurchaseOrder): JsonResponse
    {
        return response()->json(['data' => $this->purchasing->receiveGoods($supplierPurchaseOrder, $request->validated())->load('items')], 201);
    }

    public function supplierOrderPdf(Request $request, SupplierPurchaseOrder $supplierPurchaseOrder, PdfService $pdf)
    {
        return $pdf->supplierPurchaseOrder($supplierPurchaseOrder, $request->boolean('download'));
    }

    // ----- Goods receipts (read)
    public function goodsReceipts(Request $request)
    {
        $q = GoodsReceipt::query()->with('supplier:id,name', 'supplierPurchaseOrder:id,number', 'location:id,name', 'receiver:id,name')->withCount('items');

        return BaseResource::collection(ListQuery::apply($q, $request, ['number', 'supplier.name', 'supplier_delivery_ref'],
            ['supplier_id' => 'supplier_id', 'date_from' => 'received_date', 'date_to' => 'received_date'], ['number', 'received_date', 'created_at']));
    }

    public function showGoodsReceipt(GoodsReceipt $goodsReceipt): JsonResponse
    {
        return response()->json(['data' => $goodsReceipt->load('supplier:id,name', 'supplierPurchaseOrder:id,number', 'location:id,name', 'receiver:id,name', 'items.product:id,sku,name,unit', 'items.serials:id,goods_receipt_item_id,serial_number,status')]);
    }

    // ----- Supplier invoices & payments
    public function supplierInvoices(Request $request)
    {
        $q = SupplierInvoice::query()->with('supplier:id,name', 'supplierPurchaseOrder:id,number');

        return SupplierInvoiceResource::collection(ListQuery::apply($q, $request, ['number', 'supplier_invoice_number', 'supplier.name'],
            ['status' => 'status', 'supplier_id' => 'supplier_id'], ['number', 'invoice_date', 'due_date', 'total', 'created_at']));
    }

    public function showSupplierInvoice(SupplierInvoice $supplierInvoice): SupplierInvoiceResource
    {
        return new SupplierInvoiceResource($supplierInvoice->load('supplier:id,name,bank_name,bank_account_no', 'supplierPurchaseOrder:id,number,total', 'payments', 'attachments'));
    }

    public function storeSupplierInvoice(PurchasingRequest $request): JsonResponse
    {
        return (new SupplierInvoiceResource($this->purchasing->createSupplierInvoice($request->validated())))->response()->setStatusCode(201);
    }

    public function paySupplierInvoice(PurchasingRequest $request, SupplierInvoice $supplierInvoice): JsonResponse
    {
        return response()->json(['data' => $this->purchasing->recordSupplierPayment($supplierInvoice, $request->validated())], 201);
    }

    public function supplierPayments(Request $request)
    {
        $q = SupplierPayment::query()->with('supplier:id,name', 'supplierInvoice:id,number,supplier_invoice_number');

        return BaseResource::collection(ListQuery::apply($q, $request, ['number', 'reference', 'supplier.name'],
            ['supplier_id' => 'supplier_id', 'method' => 'method', 'date_from' => 'payment_date', 'date_to' => 'payment_date'], ['number', 'payment_date', 'amount', 'created_at']));
    }
}
