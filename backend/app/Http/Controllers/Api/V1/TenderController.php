<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\TenderStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\TenderRequest;
use App\Http\Resources\TenderResource;
use App\Models\Tender;
use App\Services\TenderService;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TenderController extends Controller
{
    public function __construct(private TenderService $tenders) {}

    public function index(Request $request)
    {
        $query = Tender::query()->with('customer:id,name', 'salesperson:id,name')->withCount('quotations');

        return TenderResource::collection(ListQuery::apply($query, $request,
            ['number', 'reference_no', 'title', 'customer.name'],
            ['status' => 'status', 'customer_id' => 'customer_id', 'salesperson_id' => 'salesperson_id', 'deadline_from' => 'deadline', 'deadline_to' => 'deadline'],
            ['deadline', 'estimated_value', 'created_at', 'number'], 'deadline', 'asc'));
    }

    /** Pipeline (kanban) view: open + recently decided tenders grouped by status. */
    public function pipeline(): JsonResponse
    {
        $rows = Tender::query()->with('customer:id,name', 'salesperson:id,name')
            ->where(fn ($q) => $q->whereIn('status', ['identified', 'preparing', 'submitted', 'under_evaluation'])
                ->orWhere('status_changed_at', '>=', now()->subDays(90)))
            ->orderBy('deadline')->get();

        return response()->json(['data' => collect(TenderStatus::cases())->map(fn ($s) => [
            'status' => $s->value, 'label' => $s->label(),
            'total' => (string) $rows->where('status', $s)->sum('estimated_value'),
            'tenders' => $rows->where('status', $s)->values()->map(fn ($t) => [
                'id' => $t->id, 'number' => $t->number, 'reference_no' => $t->reference_no, 'title' => $t->title,
                'customer' => $t->customer?->name, 'salesperson' => $t->salesperson?->name,
                'deadline' => $t->deadline?->toIso8601String(), 'estimated_value' => $t->estimated_value, 'awarded_value' => $t->awarded_value,
            ]),
        ])]);
    }

    public function show(Tender $tender): TenderResource
    {
        return new TenderResource($tender->load([
            'customer:id,name,code', 'salesperson:id,name', 'attachments',
            'quotations' => fn ($q) => $q->select(['id', 'tender_id', 'number', 'revision', 'quotation_date', 'total', 'status']),
            'purchaseOrders:id,tender_id,number,customer_po_number,po_date,total,status',
        ]));
    }

    public function store(TenderRequest $request): JsonResponse
    {
        return (new TenderResource($this->tenders->create($request->validated())))->response()->setStatusCode(201);
    }

    public function update(TenderRequest $request, Tender $tender): TenderResource
    {
        return new TenderResource($this->tenders->update($tender, $request->validated()));
    }

    public function changeStatus(Request $request, Tender $tender): TenderResource
    {
        $v = $request->validate([
            'status' => ['required', Rule::enum(TenderStatus::class)],
            'notes' => ['nullable', 'string', 'max:2000'],
            'awarded_value' => ['nullable', 'numeric', 'min:0'],
        ]);

        return new TenderResource($this->tenders->changeStatus($tender, TenderStatus::from($v['status']), $v['notes'] ?? null, isset($v['awarded_value']) ? (string) $v['awarded_value'] : null));
    }
}
