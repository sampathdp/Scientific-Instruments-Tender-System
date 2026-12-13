<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums;
use App\Http\Controllers\Controller;
use App\Models;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Lightweight option lists for selects/comboboxes (searchable, capped). */
class LookupController extends Controller
{
    public function enums(): JsonResponse
    {
        return response()->json(['data' => [
            'quotation_status' => Enums\QuotationStatus::options(),
            'tender_status' => Enums\TenderStatus::options(),
            'purchase_order_status' => Enums\PurchaseOrderStatus::options(),
            'delivery_status' => Enums\DeliveryStatus::options(),
            'invoice_status' => Enums\InvoiceStatus::options(),
            'supplier_po_status' => Enums\SupplierPurchaseOrderStatus::options(),
            'payment_method' => Enums\PaymentMethod::options(),
            'institution_type' => Enums\InstitutionType::options(),
        ]]);
    }

    public function options(Request $request, string $type): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $like = '%'.$q.'%';
        $limit = 30;

        $data = match ($type) {
            'customers' => Models\Customer::query()->where('is_active', true)
                ->when($q, fn ($b) => $b->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('code', 'like', $like)))
                ->orderBy('name')->limit($limit)->get(['id', 'code', 'name', 'payment_terms_days', 'delivery_address'])
                ->map(fn ($c) => ['value' => $c->id, 'label' => $c->name, 'hint' => $c->code, 'meta' => ['payment_terms_days' => $c->payment_terms_days, 'delivery_address' => $c->delivery_address]]),
            'suppliers' => Models\Supplier::query()->where('is_active', true)
                ->when($q, fn ($b) => $b->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('code', 'like', $like)))
                ->orderBy('name')->limit($limit)->get(['id', 'code', 'name'])
                ->map(fn ($s) => ['value' => $s->id, 'label' => $s->name, 'hint' => $s->code]),
            'products' => Models\Product::query()->withStock()->with('taxRate:id,rate')->where('is_active', true)
                ->when($q, fn ($b) => $b->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('sku', 'like', $like)->orWhere('model', 'like', $like)))
                ->orderBy('name')->limit($limit)->get()
                ->map(fn ($p) => ['value' => $p->id, 'label' => $p->name, 'hint' => $p->sku, 'meta' => [
                    'code' => $p->sku, 'unit' => $p->unit, 'selling_price' => $p->selling_price, 'purchase_price' => $p->purchase_price,
                    'tax_rate_id' => $p->tax_rate_id, 'tax_rate' => $p->taxRate?->rate ?? '0', 'stock' => (float) $p->current_stock,
                    'is_serialized' => $p->is_serialized,
                ]]),
            'services' => Models\Service::query()->with('taxRate:id,rate')->where('is_active', true)
                ->when($q, fn ($b) => $b->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('code', 'like', $like)))
                ->orderBy('name')->limit($limit)->get()
                ->map(fn ($s) => ['value' => $s->id, 'label' => $s->name, 'hint' => $s->code, 'meta' => [
                    'code' => $s->code, 'unit' => $s->unit, 'selling_price' => $s->selling_price, 'tax_rate_id' => $s->tax_rate_id, 'tax_rate' => $s->taxRate?->rate ?? '0',
                ]]),
            'tenders' => Models\Tender::query()
                ->when($request->query('customer_id'), fn ($b, $v) => $b->where('customer_id', $v))
                ->when($q, fn ($b) => $b->where(fn ($w) => $w->where('reference_no', 'like', $like)->orWhere('title', 'like', $like)))
                ->orderByDesc('deadline')->limit($limit)->get(['id', 'number', 'reference_no', 'title', 'customer_id'])
                ->map(fn ($t) => ['value' => $t->id, 'label' => "{$t->reference_no} – {$t->title}", 'hint' => $t->number, 'meta' => ['customer_id' => $t->customer_id]]),
            'contacts' => Models\CustomerContact::query()->where('customer_id', $request->query('customer_id'))->orderBy('name')->get(['id', 'name', 'designation'])
                ->map(fn ($c) => ['value' => $c->id, 'label' => $c->name, 'hint' => $c->designation]),
            'users', 'salespeople' => Models\User::query()->where('is_active', true)
                ->when($type === 'salespeople', fn ($b) => $b->whereHas('role', fn ($r) => $r->whereIn('slug', ['salesperson', 'management', 'super_admin'])))
                ->orderBy('name')->get(['id', 'name', 'designation'])
                ->map(fn ($u) => ['value' => $u->id, 'label' => $u->name, 'hint' => $u->designation]),
            'tax-rates' => Models\TaxRate::query()->where('is_active', true)->orderBy('rate')->get()
                ->map(fn ($t) => ['value' => $t->id, 'label' => "{$t->name} ({$t->rate}%)", 'meta' => ['rate' => $t->rate, 'is_default' => $t->is_default]]),
            'locations' => Models\InventoryLocation::query()->where('is_active', true)->orderByDesc('is_default')->orderBy('name')->get()
                ->map(fn ($l) => ['value' => $l->id, 'label' => $l->name, 'hint' => $l->code, 'meta' => ['is_default' => $l->is_default]]),
            'categories' => Models\ProductCategory::query()->when($request->query('kind'), fn ($b, $v) => $b->where('type', $v))->orderBy('name')->get()
                ->map(fn ($c) => ['value' => $c->id, 'label' => $c->name, 'hint' => $c->type]),
            'roles' => Models\Role::query()->orderBy('id')->get()->map(fn ($r) => ['value' => $r->id, 'label' => $r->name]),
            default => abort(404),
        };

        return response()->json(['data' => $data->values()]);
    }
}
