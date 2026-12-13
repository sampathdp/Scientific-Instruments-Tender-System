<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CustomerRequest;
use App\Http\Resources\BaseResource;
use App\Models\Customer;
use App\Models\CustomerAddress;
use App\Models\CustomerContact;
use App\Services\ActivityLogger;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CustomerController extends Controller
{
    public function __construct(private ActivityLogger $audit) {}

    public function index(Request $request)
    {
        $query = Customer::query()
            ->select(['id', 'code', 'name', 'institution_type', 'contact_person', 'phone', 'email', 'city', 'payment_terms_days', 'credit_limit', 'is_active', 'created_at'])
            ->withSum(['invoices as outstanding' => fn ($q) => $q->whereIn('status', ['issued', 'partially_paid', 'overdue'])], DB::raw('total - paid_amount - credited_amount'));

        return BaseResource::collection(ListQuery::apply($query, $request,
            ['name', 'code', 'contact_person', 'email', 'city'],
            ['institution_type' => 'institution_type', 'is_active' => 'is_active'],
            ['name', 'code', 'created_at', 'city'], 'name', 'asc'));
    }

    public function show(Customer $customer): JsonResponse
    {
        $customer->load('contacts', 'addresses', 'attachments');
        $recent = fn ($rel, $cols) => $customer->{$rel}()->latest()->limit(10)->get($cols);
        $summary = DB::table('invoices')->where('customer_id', $customer->id)->whereIn('status', ['issued', 'partially_paid', 'paid', 'overdue'])
            ->selectRaw('COALESCE(SUM(total),0) as invoiced, COALESCE(SUM(paid_amount),0) as paid, COALESCE(SUM(CASE WHEN status <> "paid" THEN total - paid_amount - credited_amount ELSE 0 END),0) as outstanding')->first();

        return response()->json(['data' => array_merge($customer->toArray(), [
            'summary' => [
                'quotations' => $customer->quotations()->count(),
                'tenders' => $customer->tenders()->count(),
                'purchase_orders' => $customer->purchaseOrders()->count(),
                'invoiced' => $summary->invoiced, 'paid' => $summary->paid, 'outstanding' => $summary->outstanding,
            ],
            'recent_quotations' => $recent('quotations', ['id', 'number', 'revision', 'quotation_date', 'total', 'status']),
            'recent_tenders' => $recent('tenders', ['id', 'number', 'reference_no', 'title', 'deadline', 'status']),
            'recent_purchase_orders' => $recent('purchaseOrders', ['id', 'number', 'customer_po_number', 'po_date', 'total', 'status']),
            'recent_invoices' => $recent('invoices', ['id', 'number', 'invoice_date', 'due_date', 'total', 'paid_amount', 'credited_amount', 'status']),
            'recent_payments' => $recent('payments', ['id', 'number', 'payment_date', 'method', 'amount']),
        ])]);
    }

    public function store(CustomerRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['code'] ??= 'CUS-'.str_pad((string) (Customer::withTrashed()->count() + 1), 4, '0', STR_PAD_LEFT);
        $customer = Customer::create($data);
        $this->audit->log('created', 'customers', $customer, "Customer {$customer->name} created");

        return response()->json(['data' => $customer], 201);
    }

    public function update(CustomerRequest $request, Customer $customer): JsonResponse
    {
        $customer->fill($request->validated());
        $changes = $this->audit->diff($customer);
        $customer->save();
        $this->audit->log('updated', 'customers', $customer, null, $changes);

        return response()->json(['data' => $customer]);
    }

    public function destroy(Customer $customer): JsonResponse
    {
        // Customers with transactions are archived (soft delete) so financial history is preserved.
        $customer->update(['is_active' => false]);
        $customer->delete();
        $this->audit->log('archived', 'customers', $customer, "Customer {$customer->name} archived");

        return response()->json(['message' => 'Customer archived.']);
    }

    public function storeContact(Request $request, Customer $customer): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'], 'designation' => ['nullable', 'string', 'max:255'],
            'department' => ['nullable', 'string', 'max:255'], 'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email'], 'is_primary' => ['sometimes', 'boolean'],
        ]);
        $contact = $customer->contacts()->create($data);
        $this->audit->log('contact_added', 'customers', $customer, "Contact {$contact->name} added");

        return response()->json(['data' => $contact], 201);
    }

    public function destroyContact(Customer $customer, CustomerContact $contact): JsonResponse
    {
        abort_unless($contact->customer_id === $customer->id, 404);
        $contact->delete();

        return response()->json(['message' => 'Contact removed.']);
    }

    public function storeAddress(Request $request, Customer $customer): JsonResponse
    {
        $data = $request->validate([
            'label' => ['required', 'string', 'max:100'], 'address' => ['required', 'string', 'max:1000'],
            'city' => ['nullable', 'string', 'max:80'], 'contact_name' => ['nullable', 'string', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:40'], 'is_default' => ['sometimes', 'boolean'],
        ]);

        return response()->json(['data' => $customer->addresses()->create($data)], 201);
    }

    public function destroyAddress(Customer $customer, CustomerAddress $address): JsonResponse
    {
        abort_unless($address->customer_id === $customer->id, 404);
        $address->delete();

        return response()->json(['message' => 'Address removed.']);
    }
}
