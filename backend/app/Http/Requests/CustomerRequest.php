<?php

namespace App\Http\Requests;

use App\Enums\InstitutionType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CustomerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $c = $this->isMethod('post');
        $id = $this->route('customer')?->id;

        return [
            'code' => ['nullable', 'string', 'max:30', Rule::unique('customers', 'code')->ignore($id)],
            'name' => [$c ? 'required' : 'sometimes', 'string', 'max:255'],
            'institution_type' => [$c ? 'required' : 'sometimes', Rule::enum(InstitutionType::class)],
            'registration_no' => ['nullable', 'string', 'max:60'],
            'contact_person' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:255'],
            'billing_address' => ['nullable', 'string', 'max:1000'],
            'delivery_address' => ['nullable', 'string', 'max:1000'],
            'city' => ['nullable', 'string', 'max:80'],
            'province' => ['nullable', 'string', 'max:80'],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'credit_limit' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
