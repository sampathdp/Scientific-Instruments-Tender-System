<?php

namespace App\Services;

use App\Support\Clock;
use App\Support\Money;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Aggregates for the management dashboard. All values come from SQL aggregates on live data.
 * The date range (default: current year to date) filters period-based KPIs; balances such as
 * "outstanding" are always as of today.
 */
class DashboardService
{
    private const INVOICED = ReportService::INVOICED;

    public function summary(?string $from, ?string $to, bool $financial): array
    {
        $from ??= Clock::now()->startOfYear()->toDateString();
        $to ??= Clock::today();
        $today = Clock::today();
        $monthStart = Clock::now()->startOfMonth()->toDateString();

        $quotations = DB::table('quotations')->whereNull('deleted_at')->whereBetween('quotation_date', [$from, $to]);
        $kpis = [
            'total_quotations' => (clone $quotations)->count(),
            'pending_quotations' => (clone $quotations)->whereIn('status', ['draft', 'pending_approval', 'submitted', 'under_evaluation'])->count(),
            'approved_tenders' => DB::table('tenders')->whereNull('deleted_at')->where('status', 'awarded')->whereBetween(DB::raw('DATE(status_changed_at)'), [$from, $to])->count(),
            'active_purchase_orders' => DB::table('purchase_orders')->whereNull('deleted_at')->whereIn('status', ['pending', 'confirmed', 'processing', 'partially_delivered', 'fully_delivered'])->count(),
            'pending_deliveries' => DB::table('deliveries')->whereIn('status', ['pending', 'scheduled', 'in_transit'])->count(),
        ];
        if ($financial) {
            $kpis['monthly_sales'] = Money::of((string) DB::table('invoices')->whereIn('status', self::INVOICED)->whereBetween('invoice_date', [$monthStart, $today])->sum(DB::raw('subtotal - discount_total')));
            $kpis['total_invoiced'] = Money::of((string) DB::table('invoices')->whereIn('status', self::INVOICED)->whereBetween('invoice_date', [$from, $to])->sum('total'));
            $kpis['outstanding_payments'] = Money::of((string) DB::table('invoices')->whereIn('status', ['issued', 'partially_paid', 'overdue'])->sum(DB::raw('total - paid_amount - credited_amount')));
            $kpis['overdue_amount'] = Money::of((string) DB::table('invoices')->whereIn('status', ['issued', 'partially_paid', 'overdue'])->where('due_date', '<', $today)->sum(DB::raw('total - paid_amount - credited_amount')));
        }

        return [
            'range' => ['from' => $from, 'to' => $to],
            'kpis' => $kpis,
            'charts' => [
                'monthly_sales' => $financial ? $this->monthlySales() : [],
                'quotation_conversion' => $this->quotationConversion($from, $to),
                'tender_status' => $this->distribution('tenders', 'status', fn ($q) => $q->whereNull('deleted_at')),
                'po_status' => $this->distribution('purchase_orders', 'status', fn ($q) => $q->whereNull('deleted_at')),
                'outstanding_summary' => $financial ? $this->outstandingSummary($today) : [],
                'product_sales' => $financial ? $this->productSales($from, $to) : [],
            ],
            'tables' => [
                'recent_quotations' => DB::table('quotations as q')->join('customers as c', 'c.id', '=', 'q.customer_id')->whereNull('q.deleted_at')
                    ->orderByDesc('q.created_at')->limit(6)->get(['q.id', 'q.number', 'q.revision', 'c.name as customer', 'q.quotation_date', 'q.total', 'q.status']),
                'latest_purchase_orders' => DB::table('purchase_orders as p')->join('customers as c', 'c.id', '=', 'p.customer_id')->whereNull('p.deleted_at')
                    ->orderByDesc('p.created_at')->limit(6)->get(['p.id', 'p.number', 'c.name as customer', 'p.po_date', 'p.delivery_deadline', 'p.total', 'p.status']),
                'upcoming_deliveries' => DB::table('purchase_orders as p')->join('customers as c', 'c.id', '=', 'p.customer_id')->whereNull('p.deleted_at')
                    ->whereIn('p.status', ['confirmed', 'processing', 'partially_delivered'])->whereNotNull('p.delivery_deadline')
                    ->orderBy('p.delivery_deadline')->limit(6)
                    ->selectRaw('p.id, p.number, c.name as customer, p.delivery_deadline, p.status, DATEDIFF(p.delivery_deadline, ?) as days_left', [$today])->get(),
                'overdue_invoices' => $financial ? DB::table('invoices as i')->join('customers as c', 'c.id', '=', 'i.customer_id')
                    ->whereIn('i.status', ['issued', 'partially_paid', 'overdue'])->where('i.due_date', '<', $today)->orderBy('i.due_date')->limit(6)
                    ->selectRaw('i.id, i.number, c.name as customer, i.due_date, (i.total - i.paid_amount - i.credited_amount) as outstanding, DATEDIFF(?, i.due_date) as days_overdue', [$today])->get() : [],
                'recent_payments' => $financial ? DB::table('payments as p')->join('customers as c', 'c.id', '=', 'p.customer_id')
                    ->orderByDesc('p.payment_date')->orderByDesc('p.created_at')->limit(6)->get(['p.id', 'p.number', 'c.name as customer', 'p.payment_date', 'p.method', 'p.amount']) : [],
            ],
            'alerts' => [
                'low_stock' => DB::table('products as pr')->whereNull('pr.deleted_at')->where('pr.is_active', true)->where('pr.min_stock_level', '>', 0)
                    ->leftJoin('stock_levels as s', 's.product_id', '=', 'pr.id')
                    ->groupBy('pr.id', 'pr.min_stock_level')->havingRaw('COALESCE(SUM(s.quantity),0) <= pr.min_stock_level')->get(['pr.id'])->count(),
                'tender_deadlines_7d' => DB::table('tenders')->whereNull('deleted_at')->whereIn('status', ['identified', 'preparing'])
                    ->whereBetween('deadline', [now(), now()->addDays(7)])->count(),
                'quotations_expiring_7d' => DB::table('quotations')->whereNull('deleted_at')->whereIn('status', ['submitted', 'under_evaluation'])
                    ->whereBetween('expiry_date', [$today, Clock::now()->addDays(7)->toDateString()])->count(),
            ],
        ];
    }

    private function monthlySales(): array
    {
        $start = Clock::now()->startOfMonth()->subMonths(11)->toDateString();
        $sales = DB::table('invoices')->whereIn('status', self::INVOICED)->where('invoice_date', '>=', $start)
            ->selectRaw("DATE_FORMAT(invoice_date, '%Y-%m') as m, SUM(subtotal - discount_total) as net, SUM(cost_total) as cost")
            ->groupBy('m')->get()->keyBy('m');
        $collected = DB::table('payments')->where('payment_date', '>=', $start)
            ->selectRaw("DATE_FORMAT(payment_date, '%Y-%m') as m, SUM(amount) as amount")->groupBy('m')->pluck('amount', 'm');
        $out = [];
        for ($i = 11; $i >= 0; $i--) {
            $m = Clock::now()->startOfMonth()->subMonths($i);
            $k = $m->format('Y-m');
            $out[] = [
                'month' => $m->format('M y'),
                'sales' => (float) ($sales[$k]->net ?? 0),
                'cost' => (float) ($sales[$k]->cost ?? 0),
                'collected' => (float) ($collected[$k] ?? 0),
            ];
        }

        return $out;
    }

    private function quotationConversion(string $from, string $to): array
    {
        $rows = DB::table('quotations')->whereNull('deleted_at')->whereBetween('quotation_date', [$from, $to])
            ->selectRaw("DATE_FORMAT(quotation_date, '%Y-%m') as m, COUNT(*) as total,
                SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as won,
                SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as lost")
            ->groupBy('m')->orderBy('m')->get();

        return $rows->map(fn ($r) => [
            'month' => CarbonImmutable::createFromFormat('Y-m-d', $r->m.'-01')->format('M y'),
            'total' => (int) $r->total, 'won' => (int) $r->won, 'lost' => (int) $r->lost,
            'rate' => ($r->won + $r->lost) > 0 ? round($r->won / ($r->won + $r->lost) * 100, 1) : 0,
        ])->all();
    }

    private function distribution(string $table, string $col, callable $scope): array
    {
        $q = DB::table($table);
        $scope($q);

        return $q->groupBy($col)->selectRaw("{$col} as status, COUNT(*) as count")->get()
            ->map(fn ($r) => ['status' => $r->status, 'count' => (int) $r->count])->all();
    }

    private function outstandingSummary(string $today): array
    {
        $r = DB::table('invoices')->whereIn('status', ['issued', 'partially_paid', 'overdue'])
            ->selectRaw("
                SUM(CASE WHEN due_date >= ? THEN total - paid_amount - credited_amount ELSE 0 END) as current_amt,
                SUM(CASE WHEN DATEDIFF(?, due_date) BETWEEN 1 AND 30 THEN total - paid_amount - credited_amount ELSE 0 END) as d30,
                SUM(CASE WHEN DATEDIFF(?, due_date) BETWEEN 31 AND 60 THEN total - paid_amount - credited_amount ELSE 0 END) as d60,
                SUM(CASE WHEN DATEDIFF(?, due_date) BETWEEN 61 AND 90 THEN total - paid_amount - credited_amount ELSE 0 END) as d90,
                SUM(CASE WHEN DATEDIFF(?, due_date) > 90 THEN total - paid_amount - credited_amount ELSE 0 END) as d90p", [$today, $today, $today, $today, $today])
            ->first();

        return [
            ['bucket' => 'Current', 'amount' => (float) ($r->current_amt ?? 0)],
            ['bucket' => '1-30 days', 'amount' => (float) ($r->d30 ?? 0)],
            ['bucket' => '31-60 days', 'amount' => (float) ($r->d60 ?? 0)],
            ['bucket' => '61-90 days', 'amount' => (float) ($r->d90 ?? 0)],
            ['bucket' => '90+ days', 'amount' => (float) ($r->d90p ?? 0)],
        ];
    }

    private function productSales(string $from, string $to): array
    {
        return DB::table('invoice_items as ii')->join('invoices as i', 'i.id', '=', 'ii.invoice_id')
            ->whereIn('i.status', self::INVOICED)->whereBetween('i.invoice_date', [$from, $to])
            ->groupBy('ii.item_code')
            ->selectRaw('ii.item_code as code, MAX(ii.description) as name, SUM(ii.line_subtotal - ii.discount_amount) as revenue')
            ->orderByDesc('revenue')->limit(8)->get()
            ->map(fn ($r) => ['code' => $r->code, 'name' => $r->name, 'revenue' => (float) $r->revenue])->all();
    }
}
