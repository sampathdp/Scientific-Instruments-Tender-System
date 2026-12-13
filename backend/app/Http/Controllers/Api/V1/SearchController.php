<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Global search across the main business documents the user is allowed to see. */
class SearchController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $term = trim((string) $request->validate(['q' => ['required', 'string', 'min:2', 'max:100']])['q']);
        $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $term).'%';
        $u = $request->user();
        $results = [];

        $add = function (string $perm, string $group, $query, callable $map) use (&$results, $u) {
            if ($u->hasPermission($perm)) {
                foreach ($query->limit(5)->get() as $row) {
                    $results[] = ['group' => $group] + $map($row);
                }
            }
        };

        $add('customers.view', 'Customers', Models\Customer::where(fn ($q) => $q->where('name', 'like', $like)->orWhere('code', 'like', $like)),
            fn ($r) => ['id' => $r->id, 'title' => $r->name, 'subtitle' => $r->code, 'href' => "/customers/{$r->id}"]);
        $add('tenders.view', 'Tenders', Models\Tender::where(fn ($q) => $q->where('reference_no', 'like', $like)->orWhere('title', 'like', $like)->orWhere('number', 'like', $like)),
            fn ($r) => ['id' => $r->id, 'title' => "{$r->reference_no} – {$r->title}", 'subtitle' => $r->status->label(), 'href' => "/tenders/{$r->id}"]);
        $add('quotations.view', 'Quotations', Models\Quotation::with('customer:id,name')->where('number', 'like', $like),
            fn ($r) => ['id' => $r->id, 'title' => $r->displayNumber(), 'subtitle' => $r->customer?->name, 'href' => "/quotations/{$r->id}"]);
        $add('purchase_orders.view', 'Purchase Orders', Models\PurchaseOrder::with('customer:id,name')->where(fn ($q) => $q->where('number', 'like', $like)->orWhere('customer_po_number', 'like', $like)),
            fn ($r) => ['id' => $r->id, 'title' => $r->number, 'subtitle' => "{$r->customer_po_number} · {$r->customer?->name}", 'href' => "/purchase-orders/{$r->id}"]);
        $add('invoices.view', 'Invoices', Models\Invoice::with('customer:id,name')->where('number', 'like', $like),
            fn ($r) => ['id' => $r->id, 'title' => $r->number, 'subtitle' => $r->customer?->name, 'href' => "/invoices/{$r->id}"]);
        $add('products.view', 'Products', Models\Product::where(fn ($q) => $q->where('name', 'like', $like)->orWhere('sku', 'like', $like)),
            fn ($r) => ['id' => $r->id, 'title' => $r->name, 'subtitle' => $r->sku, 'href' => "/products/{$r->id}"]);
        $add('suppliers.view', 'Suppliers', Models\Supplier::where(fn ($q) => $q->where('name', 'like', $like)->orWhere('code', 'like', $like)),
            fn ($r) => ['id' => $r->id, 'title' => $r->name, 'subtitle' => $r->code, 'href' => "/suppliers/{$r->id}"]);
        $add('deliveries.view', 'Deliveries', Models\Delivery::with('customer:id,name')->where('number', 'like', $like),
            fn ($r) => ['id' => $r->id, 'title' => $r->number, 'subtitle' => $r->customer?->name, 'href' => "/deliveries/{$r->id}"]);

        return response()->json(['data' => $results]);
    }
}
