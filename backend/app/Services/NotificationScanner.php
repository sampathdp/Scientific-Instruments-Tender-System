<?php

namespace App\Services;

use App\Enums\QuotationStatus;
use App\Models\CompanySetting;
use App\Models\Quotation;
use App\Support\Clock;
use Illuminate\Support\Facades\DB;

/**
 * Rule-driven deadline and threshold notifications. Thresholds come from company_settings.notification_rules.
 * Safe to run repeatedly: dedupe keys make each alert fire once per user per subject/day.
 */
class NotificationScanner
{
    public function __construct(
        private NotificationService $notifications,
        private QuotationService $quotations,
        private InvoiceService $invoices,
    ) {}

    /** @return array<string, int> */
    public function run(): array
    {
        $rules = CompanySetting::current();
        $today = Clock::today();
        $stats = [];

        // Expire quotations past validity.
        $expired = 0;
        Quotation::query()->whereIn('status', [QuotationStatus::Submitted->value, QuotationStatus::UnderEvaluation->value])
            ->where('expiry_date', '<', $today)->each(function (Quotation $q) use (&$expired) {
                $this->quotations->expire($q);
                $expired++;
            });
        $stats['quotations_expired'] = $expired;
        $stats['invoices_overdue'] = $this->invoices->markOverdue();

        $sales = $this->notifications->usersWithPermission('quotations.manage');
        $n = 0;

        $limit = Clock::now()->addDays((int) $rules->rule('quotation_deadline_days'))->endOfDay()->utc();
        foreach (DB::table('quotations')->whereNull('deleted_at')->whereIn('status', ['draft', 'pending_approval'])
            ->whereNotNull('submission_deadline')->whereBetween('submission_deadline', [now(), $limit])->get(['id', 'number', 'submission_deadline']) as $q) {
            $n += $this->notifications->notify($sales, 'quotation_deadline', 'Quotation submission deadline',
                "{$q->number} must be submitted by ".Clock::now()->parse($q->submission_deadline)->setTimezone(Clock::tz())->format('d M Y H:i').'.',
                "/quotations/{$q->id}", 'warning', "q-deadline-{$q->id}");
        }

        $expiry = Clock::now()->addDays((int) $rules->rule('quotation_expiry_days'))->toDateString();
        foreach (DB::table('quotations')->whereNull('deleted_at')->whereIn('status', ['submitted', 'under_evaluation'])
            ->whereBetween('expiry_date', [$today, $expiry])->get(['id', 'number', 'expiry_date']) as $q) {
            $n += $this->notifications->notify($sales, 'quotation_expiring', 'Quotation expiring soon',
                "{$q->number} expires on {$q->expiry_date}.", "/quotations/{$q->id}", 'info', "q-expiry-{$q->id}");
        }

        $tenderUsers = $this->notifications->usersWithPermission('tenders.manage');
        $tLimit = Clock::now()->addDays((int) $rules->rule('tender_deadline_days'))->endOfDay()->utc();
        foreach (DB::table('tenders')->whereNull('deleted_at')->whereIn('status', ['identified', 'preparing'])
            ->whereBetween('deadline', [now(), $tLimit])->get(['id', 'reference_no', 'title', 'deadline']) as $t) {
            $n += $this->notifications->notify($tenderUsers, 'tender_deadline', 'Tender deadline approaching',
                "{$t->reference_no} – {$t->title} closes ".Clock::now()->parse($t->deadline)->setTimezone(Clock::tz())->format('d M Y H:i').'.',
                "/tenders/{$t->id}", 'warning', "t-deadline-{$t->id}");
        }

        $ops = $this->notifications->usersWithPermission('deliveries.manage');
        $dLimit = Clock::now()->addDays((int) $rules->rule('delivery_deadline_days'))->toDateString();
        foreach (DB::table('purchase_orders')->whereNull('deleted_at')->whereIn('status', ['confirmed', 'processing', 'partially_delivered'])
            ->whereNotNull('delivery_deadline')->where('delivery_deadline', '<=', $dLimit)->get(['id', 'number', 'delivery_deadline']) as $po) {
            $overdue = $po->delivery_deadline < $today;
            $n += $this->notifications->notify($ops, $overdue ? 'delivery_overdue' : 'delivery_deadline',
                $overdue ? 'Delivery overdue' : 'Delivery deadline approaching',
                "{$po->number} delivery deadline ".($overdue ? 'passed on ' : 'is ')."{$po->delivery_deadline}.",
                "/purchase-orders/{$po->id}", $overdue ? 'danger' : 'warning', ($overdue ? 'po-overdue-' : 'po-deadline-').$po->id);
        }

        if ($rules->rule('low_stock_enabled')) {
            $inv = $this->notifications->usersWithPermission('inventory.manage');
            $low = DB::table('products as p')->leftJoin('stock_levels as s', 's.product_id', '=', 'p.id')
                ->whereNull('p.deleted_at')->where('p.is_active', true)->where('p.min_stock_level', '>', 0)
                ->groupBy('p.id', 'p.sku', 'p.name', 'p.min_stock_level')
                ->havingRaw('COALESCE(SUM(s.quantity),0) <= p.min_stock_level')
                ->selectRaw('p.id, p.sku, p.name, p.min_stock_level, COALESCE(SUM(s.quantity),0) as qty')->get();
            foreach ($low as $p) {
                $n += $this->notifications->notify($inv, 'low_stock', 'Low stock',
                    "{$p->sku} {$p->name}: ".(float) $p->qty." on hand (minimum ".(float) $p->min_stock_level.').',
                    "/inventory?product={$p->id}", 'warning', "low-stock-{$p->id}-{$today}");
            }
        }

        if ($rules->rule('overdue_invoice_enabled')) {
            $fin = $this->notifications->usersWithPermission('invoices.issue');
            foreach (DB::table('invoices')->where('status', 'overdue')->get(['id', 'number', 'due_date']) as $i) {
                $n += $this->notifications->notify($fin, 'invoice_overdue', 'Invoice overdue',
                    "{$i->number} was due on {$i->due_date}.", "/invoices/{$i->id}", 'danger', "inv-overdue-{$i->id}");
            }
        }
        $stats['notifications_created'] = $n;

        return $stats;
    }
}
