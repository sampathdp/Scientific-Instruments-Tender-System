<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ServiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $c = $this->isMethod('post');
        $id = $this->route('service')?->id;

        return [
            'code' => [$c ? 'required' : 'sometimes', 'string', 'max:50', Rule::unique('services', 'code')->ignore($id)],
            'name' => [$c ? 'required' : 'sometimes', 'string', 'max:255'],
            'category_id' => ['nullable', 'string', 'exists:product_categories,id'],
            'description' => ['nullable', 'string', 'max:5000'],
            'unit' => ['nullable', 'string', 'max:30'],
            'selling_price' => [$c ? 'required' : 'sometimes', 'numeric', 'min:0'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'tax_rate_id' => ['nullable', 'string', 'exists:tax_rates,id'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
