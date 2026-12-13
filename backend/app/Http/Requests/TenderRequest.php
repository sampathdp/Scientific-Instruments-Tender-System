<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class TenderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * The amount columns are NOT NULL (default 0), but the form may leave them empty.
     * An empty value means "none", so store it as 0 instead of null.
     */
    protected function prepareForValidation(): void
    {
        foreach (['estimated_value', 'bid_security_amount'] as $field) {
            if ($this->has($field) && ($this->input($field) === null || $this->input($field) === '')) {
                $this->merge([$field => 0]);
            }
        }
    }

    public function rules(): array
    {
        $c = $this->isMethod('post');

        return [
            'reference_no' => [$c ? 'required' : 'sometimes', 'string', 'max:100'],
            'customer_id' => [$c ? 'required' : 'sometimes', 'string', 'exists:customers,id'],
            'title' => [$c ? 'required' : 'sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'submission_date' => ['nullable', 'date'],
            'opening_date' => ['nullable', 'date'],
            'deadline' => [$c ? 'required' : 'sometimes', 'date'],
            'estimated_value' => ['nullable', 'numeric', 'min:0'],
            'bid_security_amount' => ['nullable', 'numeric', 'min:0'],
            'salesperson_id' => ['nullable', 'string', 'exists:users,id'],
        ];
    }
}
