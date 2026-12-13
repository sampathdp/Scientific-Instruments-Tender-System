<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PurchaseOrderRequest extends FormRequest
{
    use SalesLineRules;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $creating = $this->isMethod('post');

        return [
            'customer_po_number' => [$creating ? 'required' : 'sometimes', 'string', 'max:100'],
            'customer_id' => [$creating ? 'required' : 'prohibited', 'string', 'exists:customers,id'],
            'tender_id' => ['nullable', 'string', 'exists:tenders,id'],
            'po_date' => ['nullable', 'date'],
            'delivery_deadline' => ['nullable', 'date'],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'delivery_address' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'salesperson_id' => ['nullable', 'string', 'exists:users,id'],
            'discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ] + ($creating ? $this->lineRules(true) : []);
    }
}
