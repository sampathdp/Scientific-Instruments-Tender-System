<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Payment;
use App\Support\Clock;
use App\Support\Money;
use Illuminate\Database\QueryException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Records customer receipts and allocates them to invoices atomically.
 * Invoice rows are locked during allocation, so concurrent payments cannot over-settle an invoice.
 */
class PaymentService
{
    public function __construct(
        private DocumentNumberService $numbers,
        private ActivityLogger $audit,
        private InvoiceService $invoices,
        private NotificationService $notifications,
    ) {}

    public function record(array $data): Payment
    {
        return DB::transaction(function () use ($data) {
            $customer = Customer::findOrFail($data['customer_id']);
            $amount = Money::of((string) $data['amount']);
            if (Money::cmp($amount, '0') <= 0) {
                throw new BusinessRuleException('Payment amount must be greater than zero.', ['amount' => ['Must be greater than zero.']]);
            }
            $allocations = collect($data['allocations'] ?? [])->filter(fn ($a) => Money::cmp((string) $a['amount'], '0') > 0)->values();
            if ($allocations->isEmpty()) {
                throw new BusinessRuleException('Allocate the payment to at least one invoice.', ['allocations' => ['Required.']]);
            }
            if ($allocations->pluck('invoice_id')->duplicates()->isNotEmpty()) {
                throw new BusinessRuleException('Each invoice may appear only once in a payment.');
            }
            $allocTotal = Money::add(...$allocations->map(fn ($a) => Money::of((string) $a['amount']))->all());
            if (Money::cmp($allocTotal, $amount) > 0) {
                throw new BusinessRuleException("Allocated total ({$allocTotal}) exceeds the payment amount ({$amount}).", ['allocations' => ['Over-allocated.']]);
            }

            // Soft duplicate guard for payments without a bank reference (cash etc.).
            if (empty($data['bank_reference'])) {
                $dup = Payment::query()->where('customer_id', $customer->id)->where('payment_date', $data['payment_date'])
                    ->where('amount', $amount)->where('method', $data['method'])->where('created_at', '>=', now()->subMinutes(10))->exists();
                if ($dup && empty($data['confirm_duplicate'])) {
                    throw new BusinessRuleException('An identical payment was recorded a few minutes ago. Confirm to record it again.', ['confirm_duplicate' => ['Possible duplicate.']]);
                }
            }

            try {
                $payment = Payment::create(Arr::only($data, ['payment_date', 'method', 'bank_reference', 'cheque_no', 'bank_name', 'notes']) + [
                    'number' => $this->numbers->next('payment'),
                    'customer_id' => $customer->id,
                    'amount' => $amount,
                    'allocated_amount' => $allocTotal,
                    'received_by' => Auth::id(),
                ]);
            } catch (QueryException $e) {
                if (str_contains($e->getMessage(), 'payments_duplicate_guard') || str_contains($e->getMessage(), 'Duplicate')) {
                    throw new BusinessRuleException('A payment with this bank reference has already been recorded for this customer.', ['bank_reference' => ['Duplicate payment reference.']]);
                }
                throw $e;
            }

            $invoices = Invoice::query()->whereIn('id', $allocations->pluck('invoice_id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            foreach ($allocations as $i => $alloc) {
                /** @var Invoice|null $invoice */
                $invoice = $invoices->get($alloc['invoice_id']);
                if (! $invoice || $invoice->customer_id !== $customer->id) {
                    throw new BusinessRuleException('An allocated invoice does not belong to this customer.', ["allocations.$i.invoice_id" => ['Invalid invoice.']]);
                }
                if (! $invoice->status->acceptsPayments()) {
                    throw new BusinessRuleException("Invoice {$invoice->number} is {$invoice->status->label()} and cannot receive payments.");
                }
                $allocAmount = Money::of((string) $alloc['amount']);
                $outstanding = $invoice->outstanding();
                if (Money::cmp($allocAmount, $outstanding) > 0) {
                    throw new BusinessRuleException("Allocation to {$invoice->number} ({$allocAmount}) exceeds its outstanding balance ({$outstanding}).", ["allocations.$i.amount" => ["Max {$outstanding}."]]);
                }
                $payment->allocations()->create(['invoice_id' => $invoice->id, 'amount' => $allocAmount]);
                $invoice->paid_amount = Money::add((string) $invoice->paid_amount, $allocAmount);
                $invoice->save();
                $this->invoices->refreshStatus($invoice);
            }

            $this->audit->log('recorded', 'payments', $payment, "Payment {$payment->number} of LKR {$amount} from {$customer->name}", [
                'allocations' => $allocations->map(fn ($a) => ['invoice' => $invoices->get($a['invoice_id'])?->number, 'amount' => Money::of((string) $a['amount'])])->all(),
            ]);
            $this->notifications->notify(
                $this->notifications->usersWithPermission('payments.view')->where('id', '!=', Auth::id()),
                'payment_received', 'Payment received',
                "LKR ".number_format((float) $amount, 2)." received from {$customer->name} ({$payment->number}).",
                "/payments/{$payment->id}", 'success'
            );

            return $payment;
        });
    }
}
