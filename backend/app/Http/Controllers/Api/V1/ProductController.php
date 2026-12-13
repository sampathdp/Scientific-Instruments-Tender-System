<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProductRequest;
use App\Http\Resources\BaseResource;
use App\Models\Product;
use App\Services\ActivityLogger;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class ProductController extends Controller
{
    public function __construct(private ActivityLogger $audit) {}

    public function index(Request $request)
    {
        // select() first: withStock() appends its aggregate columns to the select list.
        $query = Product::query()
            ->select(['id', 'sku', 'name', 'category_id', 'brand', 'model', 'unit', 'purchase_price', 'average_cost', 'selling_price', 'tax_rate_id', 'min_stock_level', 'is_serialized', 'track_batches', 'image_path', 'is_active', 'created_at'])
            ->withStock()->with('category:id,name', 'taxRate:id,name,rate');
        if ($request->boolean('low_stock')) {
            $query->whereRaw('(SELECT COALESCE(SUM(quantity),0) FROM stock_levels s WHERE s.product_id = products.id) <= products.min_stock_level')->where('min_stock_level', '>', 0);
        }

        return BaseResource::collection(ListQuery::apply($query, $request,
            ['name', 'sku', 'brand', 'model', 'manufacturer'],
            ['category_id' => 'category_id', 'is_active' => 'is_active'],
            ['name', 'sku', 'selling_price', 'created_at'], 'name', 'asc'));
    }

    public function show(Product $product): JsonResponse
    {
        $product->load('category', 'taxRate', 'stockLevels.location', 'attachments');
        $product->loadSum('stockLevels as current_stock', 'quantity');

        return response()->json(['data' => array_merge($product->toArray(), [
            'image_url' => $product->image_path ? url("/api/v1/products/{$product->id}/image") : null,
            'recent_movements' => $product->movements()->with('location:id,name')->latest('moved_at')->limit(15)->get(),
            'serials_in_stock' => $product->is_serialized ? $product->serials()->where('status', 'in_stock')->orderBy('serial_number')->limit(100)->get(['id', 'serial_number', 'batch_number', 'location_id']) : [],
        ])]);
    }

    public function store(ProductRequest $request): JsonResponse
    {
        $product = Product::create($request->validated());
        $this->audit->log('created', 'products', $product, "Product {$product->sku} created");

        return response()->json(['data' => $product], 201);
    }

    public function update(ProductRequest $request, Product $product): JsonResponse
    {
        $product->fill($request->validated());
        $changes = $this->audit->diff($product);
        $product->save();
        $this->audit->log('updated', 'products', $product, null, $changes);

        return response()->json(['data' => $product]);
    }

    public function destroy(Product $product): JsonResponse
    {
        $product->update(['is_active' => false]);
        $product->delete();
        $this->audit->log('archived', 'products', $product);

        return response()->json(['message' => 'Product archived.']);
    }

    public function uploadImage(Request $request, Product $product): JsonResponse
    {
        $request->validate(['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048']]);
        if ($product->image_path) {
            Storage::disk('local')->delete($product->image_path);
        }
        $product->image_path = $request->file('image')->store("products/{$product->id}", 'local');
        $product->save();

        return response()->json(['data' => ['image_url' => url("/api/v1/products/{$product->id}/image")]]);
    }

    public function image(Product $product)
    {
        abort_unless($product->image_path && Storage::disk('local')->exists($product->image_path), 404);

        return Storage::disk('local')->response($product->image_path, null, ['Cache-Control' => 'private, max-age=3600']);
    }
}
