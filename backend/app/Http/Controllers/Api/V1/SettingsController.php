<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CompanySetting;
use App\Models\DocumentSequence;
use App\Models\TaxRate;
use App\Services\ActivityLogger;
use App\Support\Clock;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SettingsController extends Controller
{
    public function __construct(private ActivityLogger $audit) {}

    public function show(): JsonResponse
    {
        $s = CompanySetting::query()->firstOrFail();

        return response()->json(['data' => [
            'company' => $s->toArray() + ['notification_rules' => array_merge(CompanySetting::DEFAULT_RULES, $s->notification_rules ?? [])],
            'tax_rates' => TaxRate::query()->orderBy('rate')->get(),
            'sequences' => DocumentSequence::query()->where('year', (int) Clock::now()->format('Y'))->orderBy('document_type')->get(),
        ]]);
    }

    public function update(Request $request): JsonResponse
    {
        $v = $request->validate([
            'company_name' => ['sometimes', 'string', 'max:255'], 'legal_name' => ['nullable', 'string', 'max:255'],
            'registration_no' => ['nullable', 'string', 'max:60'], 'vat_no' => ['nullable', 'string', 'max:60'],
            'address' => ['nullable', 'string', 'max:1000'], 'phone' => ['nullable', 'string', 'max:40'], 'email' => ['nullable', 'email'],
            'website' => ['nullable', 'string', 'max:255'], 'bank_details' => ['nullable', 'string', 'max:2000'],
            'quotation_terms' => ['nullable', 'string', 'max:5000'], 'invoice_terms' => ['nullable', 'string', 'max:5000'],
            'default_payment_terms_days' => ['sometimes', 'integer', 'min:0', 'max:365'],
            'default_quotation_validity_days' => ['sometimes', 'integer', 'min:1', 'max:365'],
            'allow_negative_stock' => ['sometimes', 'boolean'],
            'notification_rules' => ['sometimes', 'array'],
            'notification_rules.quotation_deadline_days' => ['integer', 'min:0', 'max:60'],
            'notification_rules.quotation_expiry_days' => ['integer', 'min:0', 'max:60'],
            'notification_rules.tender_deadline_days' => ['integer', 'min:0', 'max:60'],
            'notification_rules.delivery_deadline_days' => ['integer', 'min:0', 'max:60'],
            'notification_rules.low_stock_enabled' => ['boolean'],
            'notification_rules.overdue_invoice_enabled' => ['boolean'],
            'notification_rules.payment_received_enabled' => ['boolean'],
            'notification_rules.approval_requests_enabled' => ['boolean'],
        ]);
        $s = CompanySetting::query()->firstOrFail();
        $s->fill($v);
        $changes = $this->audit->diff($s);
        $s->save();
        CompanySetting::flush();
        $this->audit->log('updated', 'settings', $s, 'Company settings updated', $changes, 'Company settings');

        return response()->json(['data' => $s]);
    }

    public function storeTaxRate(Request $request): JsonResponse
    {
        $v = $request->validate([
            'code' => ['required', 'string', 'max:30', 'unique:tax_rates,code'], 'name' => ['required', 'string', 'max:100'],
            'rate' => ['required', 'numeric', 'min:0', 'max:100'], 'is_default' => ['sometimes', 'boolean'],
        ]);
        $rate = DB::transaction(function () use ($v) {
            if (! empty($v['is_default'])) {
                TaxRate::query()->update(['is_default' => false]);
            }

            return TaxRate::create($v);
        });
        $this->audit->log('created', 'settings', $rate, "Tax rate {$rate->code} ({$rate->rate}%) created");

        return response()->json(['data' => $rate], 201);
    }

    public function updateTaxRate(Request $request, TaxRate $taxRate): JsonResponse
    {
        $v = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'], 'rate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'is_default' => ['sometimes', 'boolean'], 'is_active' => ['sometimes', 'boolean'],
        ]);
        DB::transaction(function () use ($v, $taxRate) {
            if (! empty($v['is_default'])) {
                TaxRate::query()->whereKeyNot($taxRate->id)->update(['is_default' => false]);
            }
            $taxRate->fill($v);
            $changes = $this->audit->diff($taxRate);
            $taxRate->save();
            // Existing documents keep their snapshotted rate; only new lines use the updated rate.
            $this->audit->log('updated', 'settings', $taxRate, 'Tax rate updated', $changes);
        });

        return response()->json(['data' => $taxRate]);
    }

    public function updateSequence(Request $request, DocumentSequence $sequence): JsonResponse
    {
        $v = $request->validate([
            'prefix' => ['required', 'string', 'max:20', 'regex:/^[A-Z0-9\-]+$/'],
            'padding' => ['required', 'integer', 'min:3', 'max:8'],
            'next_number' => ['required', 'integer', 'min:'.$sequence->next_number],
            'format' => ['required', 'string', 'max:60', Rule::in(['{prefix}-{year}-{number}', '{prefix}/{year}/{number}', '{prefix}{year}{number}', '{prefix}-{number}'])],
        ], ['next_number.min' => 'The next number cannot be lowered (it would create duplicate document numbers).']);
        $sequence->fill($v);
        $changes = $this->audit->diff($sequence);
        $sequence->save();
        $this->audit->log('updated', 'settings', null, "Numbering for {$sequence->document_type} updated", $changes, $sequence->document_type);

        return response()->json(['data' => $sequence]);
    }
}
