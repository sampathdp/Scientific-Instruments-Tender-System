<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ProductCategory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CategoryController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => ProductCategory::query()->withCount('products', 'services')->orderBy('type')->orderBy('name')->get()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('product_categories')->where('type', $request->input('type'))],
            'type' => ['required', 'in:product,service'],
            'description' => ['nullable', 'string', 'max:255'],
        ]);

        return response()->json(['data' => ProductCategory::create($data)], 201);
    }
}
