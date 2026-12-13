<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\BaseResource;
use App\Models\EquipmentAllocation;
use App\Models\EquipmentSerial;
use App\Models\InventoryLocation;
use App\Models\Product;
use App\Models\StockMovement;
use App\Services\ActivityLogger;
use App\Services\InventoryService;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class InventoryController extends Controller
{
    public function __construct(private InventoryService $inventory, private ActivityLogger $audit) {}

    /** Stock overview: one row per product with on-hand, allocated, available, value and low-stock flag. */
    public function stock(Request $request)
    {
        // select() must come before withStock(): withSum() adds its columns to the select list.
        $q = Product::query()
            ->select(['id', 'sku', 'name', 'category_id', 'unit', 'average_cost', 'purchase_price', 'min_stock_level', 'is_serialized', 'is_active', 'created_at'])
            ->withStock()->with('category:id,name')
            ->where('is_active', true);
        if ($loc = $request->query('location_id')) {
            $q->whereHas('stockLevels', fn ($s) => $s->where('location_id', $loc));
        }
        if ($request->boolean('low_stock')) {
            $q->where('min_stock_level', '>', 0)->whereRaw('(SELECT COALESCE(SUM(quantity),0) FROM stock_levels s WHERE s.product_id = products.id) <= products.min_stock_level');
        }
        $page = ListQuery::apply($q, $request, ['name', 'sku'], ['category_id' => 'category_id'], ['name', 'sku'], 'name', 'asc');
        $page->getCollection()->transform(function (Product $p) {
            $onHand = (float) $p->current_stock;
            $allocated = (float) $p->allocated_stock;
            $p->setAttribute('available', $onHand - $allocated);
            $p->setAttribute('stock_value', round($onHand * (float) $p->effectiveCost(), 2));
            $p->setAttribute('is_low', (float) $p->min_stock_level > 0 && $onHand <= (float) $p->min_stock_level);

            return $p;
        });

        return BaseResource::collection($page);
    }

    public function summary(): JsonResponse
    {
        $value = DB::table('stock_levels as s')->join('products as p', 'p.id', '=', 's.product_id')
            ->selectRaw('COALESCE(SUM(s.quantity * CASE WHEN p.average_cost > 0 THEN p.average_cost ELSE p.purchase_price END),0) as value, COALESCE(SUM(s.quantity),0) as units, COALESCE(SUM(s.allocated_quantity),0) as allocated')->first();

        return response()->json(['data' => [
            'stock_value' => round((float) $value->value, 2), 'units' => (float) $value->units, 'allocated' => (float) $value->allocated,
            'low_stock' => Product::query()->where('is_active', true)->where('min_stock_level', '>', 0)
                ->whereRaw('(SELECT COALESCE(SUM(quantity),0) FROM stock_levels s WHERE s.product_id = products.id) <= products.min_stock_level')->count(),
            'serials_in_stock' => EquipmentSerial::where('status', 'in_stock')->count(),
            'locations' => InventoryLocation::query()->withSum('stockLevels as units', 'quantity')->get(['id', 'code', 'name', 'is_default']),
        ]]);
    }

    public function movements(Request $request)
    {
        $q = StockMovement::query()->with('product:id,sku,name', 'location:id,name', 'creator:id,name');

        return BaseResource::collection(ListQuery::apply($q, $request, ['reference', 'product.sku', 'product.name'],
            ['product_id' => 'product_id', 'location_id' => 'location_id', 'type' => 'type', 'date_from' => 'moved_at', 'date_to' => 'moved_at'],
            ['moved_at', 'created_at'], 'moved_at'));
    }

    public function serials(Request $request)
    {
        $q = EquipmentSerial::query()->with('product:id,sku,name', 'location:id,name', 'customer:id,name', 'purchaseOrder:id,number');

        return BaseResource::collection(ListQuery::apply($q, $request, ['serial_number', 'batch_number', 'product.sku', 'product.name'],
            ['product_id' => 'product_id', 'status' => 'status', 'location_id' => 'location_id', 'customer_id' => 'customer_id'], ['serial_number', 'created_at']));
    }

    public function allocations(Request $request)
    {
        $q = EquipmentAllocation::query()->with('product:id,sku,name', 'location:id,name', 'customer:id,name', 'purchaseOrder:id,number');

        return BaseResource::collection(ListQuery::apply($q, $request, ['product.sku', 'customer.name'],
            ['status' => 'status', 'product_id' => 'product_id', 'purchase_order_id' => 'purchase_order_id'], ['created_at']));
    }

    public function adjust(Request $request): JsonResponse
    {
        $v = $request->validate([
            'product_id' => ['required', 'string', 'exists:products,id'],
            'location_id' => ['required', 'string', 'exists:inventory_locations,id'],
            'quantity' => ['required', 'numeric', 'not_in:0'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $movement = DB::transaction(function () use ($v) {
            $product = Product::findOrFail($v['product_id']);
            $location = InventoryLocation::findOrFail($v['location_id']);
            $source = new StockMovement(); // adjustments are their own source document
            $source->id = (string) Str::ulid();
            $m = $this->inventory->adjust($product, $location, number_format((float) $v['quantity'], 2, '.', ''), $source, $v['reason']);
            $this->audit->log('stock_adjusted', 'inventory', $product, "Adjusted {$v['quantity']} at {$location->name}: {$v['reason']}");

            return $m;
        });

        return response()->json(['data' => $movement], 201);
    }

    public function locations(): JsonResponse
    {
        return response()->json(['data' => InventoryLocation::query()->withSum('stockLevels as units', 'quantity')->orderByDesc('is_default')->get()]);
    }

    public function storeLocation(Request $request): JsonResponse
    {
        $v = $request->validate([
            'code' => ['required', 'string', 'max:30', 'unique:inventory_locations,code'], 'name' => ['required', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
        ]);
        $loc = InventoryLocation::create($v);
        $this->audit->log('created', 'inventory', $loc, "Location {$loc->name} created");

        return response()->json(['data' => $loc], 201);
    }
}
