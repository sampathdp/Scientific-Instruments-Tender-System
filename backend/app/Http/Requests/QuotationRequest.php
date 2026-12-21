<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class QuotationRequest extends FormRequest
{
    use SalesLineRules;

    public function authorize(): bool
    {
        return true; // route middleware enforces quotations.manage
    }

    public function rules(): array
    {
        $creating = $this->isMethod('post');

        return [
            'customer_id' => [$creating ? 'required' : 'sometimes', 'string', 'exists:customers,id'],
            'tender_id' => ['nullable', 'string', 'exists:tenders,id'],
            'contact_id' => ['nullable', 'string', 'exists:customer_contacts,id'],
            'quotation_date' => ['nullable', 'date'],
            'submission_deadline' => ['nullable', 'date'],
            'expiry_date' => ['nullable', 'date', 'after_or_equal:quotation_date'],
            'salesperson_id' => ['nullable', 'string', 'exists:users,id'],
            'currency' => ['nullable', 'string', 'size:3'],
            'discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'make' => ['nullable', 'string', 'max:150'],
            'availability' => ['nullable', 'string', 'max:255'],
            'warranty' => ['nullable', 'string', 'max:100'],
            'terms' => ['nullable', 'string', 'max:5000'],
            'internal_notes' => ['nullable', 'string', 'max:5000'],
        ] + $this->lineRules($creating);
    }
}
