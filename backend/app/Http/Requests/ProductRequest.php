<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $c = $this->isMethod('post');
        $id = $this->route('product')?->id;

        return [
            'sku' => [$c ? 'required' : 'sometimes', 'string', 'max:50', Rule::unique('products', 'sku')->ignore($id)],
            'name' => [$c ? 'required' : 'sometimes', 'string', 'max:255'],
            'category_id' => ['nullable', 'string', 'exists:product_categories,id'],
            'brand' => ['nullable', 'string', 'max:100'],
            'model' => ['nullable', 'string', 'max:100'],
            'manufacturer' => ['nullable', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:5000'],
            'unit' => ['nullable', 'string', 'max:30'],
            'purchase_price' => ['nullable', 'numeric', 'min:0'],
            'selling_price' => [$c ? 'required' : 'sometimes', 'numeric', 'min:0'],
            'tax_rate_id' => ['nullable', 'string', 'exists:tax_rates,id'],
            'min_stock_level' => ['nullable', 'numeric', 'min:0'],
            'is_serialized' => ['sometimes', 'boolean'],
            'track_batches' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
