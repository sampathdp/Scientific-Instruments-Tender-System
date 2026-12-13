<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ConvertQuotationRequest;
use App\Http\Requests\QuotationRequest;
use App\Http\Resources\PurchaseOrderResource;
use App\Http\Resources\QuotationResource;
use App\Models\Quotation;
use App\Services\PdfService;
use App\Services\QuotationService;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuotationController extends Controller
{
    public function __construct(private QuotationService $quotations) {}

    public function index(Request $request)
    {
        $query = Quotation::query()->with('customer:id,name', 'tender:id,reference_no', 'salesperson:id,name')
            ->select(['id', 'number', 'revision', 'customer_id', 'tender_id', 'salesperson_id', 'quotation_date', 'submission_deadline', 'expiry_date', 'total', 'status', 'created_at']);

        return QuotationResource::collection(ListQuery::apply($query, $request,
            ['number', 'customer.name', 'tender.reference_no'],
            ['status' => 'status', 'customer_id' => 'customer_id', 'tender_id' => 'tender_id', 'salesperson_id' => 'salesperson_id', 'date_from' => 'quotation_date', 'date_to' => 'quotation_date'],
            ['number', 'quotation_date', 'expiry_date', 'total', 'created_at']));
    }

    public function show(Quotation $quotation): QuotationResource
    {
        return new QuotationResource($quotation->load([
            'customer:id,name,code,billing_address', 'tender:id,number,reference_no,title', 'contact:id,name,designation',
            'salesperson:id,name', 'approver:id,name', 'creator:id,name', 'items', 'attachments', 'duplicatedFrom:id,number',
            'revisions' => fn ($q) => $q->with('creator:id,name')->select(['id', 'quotation_id', 'revision', 'status_at_snapshot', 'total', 'reason', 'created_by', 'created_at']),
            'purchaseOrder:id,quotation_id,number,status',
        ]));
    }

    public function revision(Quotation $quotation, int $revision): JsonResponse
    {
        $rev = $quotation->revisions()->where('revision', $revision)->firstOrFail();

        return response()->json(['data' => $rev]);
    }

    public function store(QuotationRequest $request): JsonResponse
    {
        return (new QuotationResource($this->quotations->create($request->validated())->load('purchaseOrder')))->response()->setStatusCode(201);
    }

    public function update(QuotationRequest $request, Quotation $quotation): QuotationResource
    {
        $this->authorize('update', $quotation);

        return new QuotationResource($this->quotations->update($quotation, $request->validated())->load('purchaseOrder'));
    }

    public function duplicate(Quotation $quotation): JsonResponse
    {
        return (new QuotationResource($this->quotations->duplicate($quotation)->load('purchaseOrder')))->response()->setStatusCode(201);
    }

    public function action(Request $request, Quotation $quotation, string $action): QuotationResource
    {
        $reason = fn (bool $required) => $request->validate(['reason' => [$required ? 'required' : 'nullable', 'string', 'max:500']])['reason'] ?? null;

        $result = match ($action) {
            'request-approval' => $this->quotations->requestApproval($quotation),
            'mark-under-evaluation' => $this->quotations->markUnderEvaluation($quotation),
            'mark-rejected' => $this->quotations->markRejected($quotation, $reason(true)),
            'cancel' => $this->quotations->cancel($quotation, $reason(true)),
            'revise' => $this->quotations->createRevision($quotation, $reason(true)),
            default => abort(404),
        };

        return new QuotationResource($result->load('purchaseOrder'));
    }

    /** Approval actions require quotations.approve (enforced by route middleware). */
    public function approval(Request $request, Quotation $quotation, string $action): QuotationResource
    {
        $reason = $request->validate(['reason' => [$action === 'return' ? 'required' : 'nullable', 'string', 'max:500']])['reason'] ?? null;
        $result = match ($action) {
            'approve' => $this->quotations->approveAndSubmit($quotation, $reason),
            'return' => $this->quotations->returnToDraft($quotation, $reason),
            'mark-approved' => $this->quotations->markApproved($quotation, $reason),
            default => abort(404),
        };

        return new QuotationResource($result->load('purchaseOrder'));
    }

    public function convert(ConvertQuotationRequest $request, Quotation $quotation): JsonResponse
    {
        $po = $this->quotations->convertToPurchaseOrder($quotation, $request->validated());

        return (new PurchaseOrderResource($po))->response()->setStatusCode(201);
    }

    public function pdf(Request $request, Quotation $quotation, PdfService $pdf)
    {
        return $pdf->quotation($quotation, $request->boolean('download'));
    }
}
