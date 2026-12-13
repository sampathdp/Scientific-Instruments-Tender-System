<?php

namespace App\Services;

use App\Support\Clock;
use App\Support\Money;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Management reports. Every figure is computed by SQL from posted records - nothing is hard-coded.
 * Each report returns: title, columns[{key,label,type}], rows[], summary[{label,value,type}], definitions[].
 *
 * Revenue definitions (see docs/workflows/profitability.md):
 *  - "Invoiced" = invoices with status issued / partially_paid / paid / overdue (drafts and cancelled excluded).
 *  - Net sales = sum(line_subtotal - discount_amount) of invoiced lines (excludes tax), less credit-note net amounts.
 *  - Product cost = sum(quantity x unit_cost) of invoiced product lines; unit_cost = weighted-average cost of goods issued.
 *  - Service direct cost = sum(quantity x unit_cost) of invoiced service lines (configured service cost).
 *  - Gross profit = Net sales - Product cost - Service direct cost. Tax is a liability, never revenue.
 */
class ReportService
{
    public const INVOICED = ['issued', 'partially_paid', 'paid', 'overdue'];

    /** key => [title, required permission] */
    public const REPORTS = [
        'quotation-status' => ['Quotation Status Report', 'reports.view'],
        'tender-performance' => ['Tender Performance Report', 'reports.view'],
        'purchase-orders' => ['Purchase Order Report', 'reports.view'],
        'monthly-sales' => ['Monthly Sales Report', 'reports.financial'],
        'yearly-sales' => ['Yearly Sales Report', 'reports.financial'],
        'invoice-aging' => ['Invoice Aging Report', 'reports.financial'],
        'outstanding-payments' => ['Outstanding Payment Report', 'reports.financial'],
        'supplier-purchasing' => ['Supplier Purchasing Report', 'reports.view'],
        'product-sales' => ['Product-wise Sales Report', 'reports.view'],
        'product-profitability' => ['Product-wise Profitability Report', 'reports.financial'],
        'salesperson-performance' => ['Salesperson Performance Report', 'reports.view'],
        'customer-sales' => ['Customer-wise Sales Report', 'reports.financial'],
        'delivery-performance' => ['Delivery Performance Report', 'reports.view'],
        'stock-movements' => ['Stock Movement Report', 'reports.view'],
        'business-profitability' => ['Business Profitability Report', 'reports.financial'],
    ];

    public function run(string $key, array $f): array
    {
        if (! isset(self::REPORTS[$key])) {
            throw new InvalidArgumentException('Unknown report.');
        }
        $f['from'] = $f['from'] ?? Clock::now()->startOfYear()->toDateString();
        $f['to'] = $f['to'] ?? Clock::today();
        $method = lcfirst(str_replace(' ', '', ucwords(str_replace('-', ' ', $key))));
        $result = $this->{$method}($f);

        return ['key' => $key, 'title' => self::REPORTS[$key][0], 'filters' => $f, 'generated_at' => now()->toIso8601String()]
            + $result + ['definitions' => []];
    }

    // ---- helpers ------------------------------------------------------------------

    private function col(string $key, string $label, string $type = 'text'): array
    {
        return compact('key', 'label', 'type');
    }

    private function sum(string $label, mixed $value, string $type = 'money'): array
    {
        return compact('label', 'value', 'type');
    }

    private function invoiceLines(array $f): Builder
    {
        return DB::table('invoice_items as ii')
            ->join('invoices as i', 'i.id', '=', 'ii.invoice_id')
            ->join('customers as c', 'c.id', '=', 'i.customer_id')
            ->leftJoin('purchase_orders as po', 'po.id', '=', 'i.purchase_order_id')
            ->whereIn('i.status', self::INVOICED)
            ->whereBetween('i.invoice_date', [$f['from'], $f['to']])
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('i.customer_id', $v))
            ->when($f['institution_type'] ?? null, fn ($q, $v) => $q->where('c.institution_type', $v))
            ->when($f['salesperson_id'] ?? null, fn ($q, $v) => $q->where('po.salesperson_id', $v))
            ->when($f['product_id'] ?? null, fn ($q, $v) => $q->where('ii.product_id', $v));
    }

    private function pct(string|float|int|null $part, string|float|int|null $whole): string
    {
        return (float) $whole == 0.0 ? '0.0' : number_format(((float) $part / (float) $whole) * 100, 1, '.', '');
    }

    private function m(mixed $v): string
    {
        return Money::of($v === null ? '0' : (string) $v);
    }

    // ---- 1. Quotation status --------------------------------------------------------

    private function quotationStatus(array $f): array
    {
        $rows = DB::table('quotations as q')->join('customers as c', 'c.id', '=', 'q.customer_id')
            ->whereNull('q.deleted_at')
            ->whereBetween('q.quotation_date', [$f['from'], $f['to']])
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('q.customer_id', $v))
            ->when($f['salesperson_id'] ?? null, fn ($q, $v) => $q->where('q.salesperson_id', $v))
            ->when($f['status'] ?? null, fn ($q, $v) => $q->where('q.status', $v))
            ->when($f['institution_type'] ?? null, fn ($q, $v) => $q->where('c.institution_type', $v))
            ->groupBy('q.status')
            ->selectRaw('q.status, COUNT(*) as count, SUM(q.total) as value, AVG(q.total) as average')
            ->orderByDesc('count')->get();
        $total = (int) $rows->sum('count');
        $won = (int) ($rows->firstWhere('status', 'approved')->count ?? 0);
        $lost = (int) ($rows->firstWhere('status', 'rejected')->count ?? 0);

        return [
            'columns' => [$this->col('status', 'Status', 'status'), $this->col('count', 'Quotations', 'number'), $this->col('share', '% of Total', 'percent'), $this->col('value', 'Total Value', 'money'), $this->col('average', 'Average Value', 'money')],
            'rows' => $rows->map(fn ($r) => ['status' => $r->status, 'count' => (int) $r->count, 'share' => $this->pct($r->count, $total), 'value' => $this->m($r->value), 'average' => $this->m($r->average)])->all(),
            'summary' => [
                $this->sum('Total quotations', $total, 'number'),
                $this->sum('Total quoted value', $this->m($rows->sum('value'))),
                $this->sum('Win rate (approved / decided)', $this->pct($won, $won + $lost), 'percent'),
            ],
        ];
    }

    // ---- 2. Tender performance ------------------------------------------------------

    private function tenderPerformance(array $f): array
    {
        $rows = DB::table('tenders as t')->join('customers as c', 'c.id', '=', 't.customer_id')
            ->leftJoin('users as u', 'u.id', '=', 't.salesperson_id')
            ->whereNull('t.deleted_at')
            ->whereBetween(DB::raw('DATE(t.deadline)'), [$f['from'], $f['to']])
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('t.customer_id', $v))
            ->when($f['salesperson_id'] ?? null, fn ($q, $v) => $q->where('t.salesperson_id', $v))
            ->when($f['status'] ?? null, fn ($q, $v) => $q->where('t.status', $v))
            ->when($f['institution_type'] ?? null, fn ($q, $v) => $q->where('c.institution_type', $v))
            ->orderBy('t.deadline')
            ->get(['t.number', 't.reference_no', 't.title', 'c.name as institution', 'u.name as salesperson', 't.deadline', 't.estimated_value', 't.awarded_value', 't.status']);
        $awarded = $rows->where('status', 'awarded');
        $decided = $rows->whereIn('status', ['awarded', 'lost'])->count();

        return [
            'columns' => [$this->col('number', 'Tender #'), $this->col('reference_no', 'Reference'), $this->col('title', 'Title'), $this->col('institution', 'Institution'), $this->col('salesperson', 'Salesperson'), $this->col('deadline', 'Deadline', 'date'), $this->col('estimated_value', 'Estimated', 'money'), $this->col('awarded_value', 'Awarded', 'money'), $this->col('status', 'Status', 'status')],
            'rows' => $rows->map(fn ($r) => [
                'number' => $r->number, 'reference_no' => $r->reference_no, 'title' => $r->title, 'institution' => $r->institution,
                'salesperson' => $r->salesperson, 'deadline' => substr((string) $r->deadline, 0, 10),
                'estimated_value' => $this->m($r->estimated_value), 'awarded_value' => $r->awarded_value !== null ? $this->m($r->awarded_value) : null, 'status' => $r->status,
            ])->all(),
            'summary' => [
                $this->sum('Tenders', $rows->count(), 'number'),
                $this->sum('Awarded', $awarded->count(), 'number'),
                $this->sum('Win rate (awarded / decided)', $this->pct($awarded->count(), $decided), 'percent'),
                $this->sum('Open pipeline (estimated)', $this->m($rows->whereIn('status', ['identified', 'preparing', 'submitted', 'under_evaluation'])->sum('estimated_value'))),
                $this->sum('Total awarded value', $this->m($awarded->sum('awarded_value'))),
            ],
        ];
    }

    // ---- 3. Purchase orders ---------------------------------------------------------

    private function purchaseOrders(array $f): array
    {
        $rows = DB::table('purchase_orders as p')->join('customers as c', 'c.id', '=', 'p.customer_id')
            ->whereNull('p.deleted_at')
            ->whereBetween('p.po_date', [$f['from'], $f['to']])
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('p.customer_id', $v))
            ->when($f['salesperson_id'] ?? null, fn ($q, $v) => $q->where('p.salesperson_id', $v))
            ->when($f['status'] ?? null, fn ($q, $v) => $q->where('p.status', $v))
            ->when($f['institution_type'] ?? null, fn ($q, $v) => $q->where('c.institution_type', $v))
            ->selectRaw("p.number, p.customer_po_number, c.name as customer, p.po_date, p.delivery_deadline, p.total, p.status,
                (SELECT COALESCE(SUM(LEAST(pi.delivered_quantity, pi.quantity)) / NULLIF(SUM(pi.quantity),0) * 100, 0) FROM purchase_order_items pi WHERE pi.purchase_order_id = p.id) as delivered_pct,
                (SELECT COALESCE(SUM(i.total),0) FROM invoices i WHERE i.purchase_order_id = p.id AND i.status IN ('issued','partially_paid','paid','overdue')) as invoiced")
            ->orderByDesc('p.po_date')->get();
        $active = $rows->where('status', '!=', 'cancelled');

        return [
            'columns' => [$this->col('number', 'PO #'), $this->col('customer_po_number', 'Customer PO'), $this->col('customer', 'Customer'), $this->col('po_date', 'PO Date', 'date'), $this->col('delivery_deadline', 'Deadline', 'date'), $this->col('total', 'PO Value', 'money'), $this->col('delivered_pct', 'Delivered', 'percent'), $this->col('invoiced', 'Invoiced', 'money'), $this->col('status', 'Status', 'status')],
            'rows' => $rows->map(fn ($r) => ['number' => $r->number, 'customer_po_number' => $r->customer_po_number, 'customer' => $r->customer, 'po_date' => $r->po_date, 'delivery_deadline' => $r->delivery_deadline, 'total' => $this->m($r->total), 'delivered_pct' => number_format((float) $r->delivered_pct, 1, '.', ''), 'invoiced' => $this->m($r->invoiced), 'status' => $r->status])->all(),
            'summary' => [
                $this->sum('Purchase orders', $rows->count(), 'number'),
                $this->sum('Total PO value (excl. cancelled)', $this->m($active->sum('total'))),
                $this->sum('Total invoiced', $this->m($active->sum('invoiced'))),
                $this->sum('Uninvoiced balance', Money::sub($this->m($active->sum('total')), $this->m($active->sum('invoiced')))),
            ],
        ];
    }

    // ---- 4/5. Sales by period -------------------------------------------------------

    private function salesByPeriod(array $f, string $format, string $label): array
    {
        $rows = $this->invoiceLines($f)
            ->selectRaw("DATE_FORMAT(i.invoice_date, '{$format}') as period, COUNT(DISTINCT i.id) as invoices,
                SUM(ii.line_subtotal) as gross, SUM(ii.discount_amount) as discount, SUM(ii.line_subtotal - ii.discount_amount) as net,
                SUM(ii.tax_amount) as tax, SUM(ii.line_total) as total")
            ->groupBy('period')->orderBy('period')->get();
        $collected = DB::table('payments')->whereBetween('payment_date', [$f['from'], $f['to']])
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('customer_id', $v))
            ->selectRaw("DATE_FORMAT(payment_date, '{$format}') as period, SUM(amount) as amount")->groupBy('period')->pluck('amount', 'period');

        return [
            'columns' => [$this->col('period', $label), $this->col('invoices', 'Invoices', 'number'), $this->col('gross', 'Gross Sales', 'money'), $this->col('discount', 'Discounts', 'money'), $this->col('net', 'Net Sales', 'money'), $this->col('tax', 'Tax', 'money'), $this->col('total', 'Invoiced Total', 'money'), $this->col('collected', 'Collected', 'money')],
            'rows' => $rows->map(fn ($r) => ['period' => $r->period, 'invoices' => (int) $r->invoices, 'gross' => $this->m($r->gross), 'discount' => $this->m($r->discount), 'net' => $this->m($r->net), 'tax' => $this->m($r->tax), 'total' => $this->m($r->total), 'collected' => $this->m($collected[$r->period] ?? '0')])->all(),
            'summary' => [
                $this->sum('Net sales (excl. tax)', $this->m($rows->sum('net'))),
                $this->sum('Tax invoiced', $this->m($rows->sum('tax'))),
                $this->sum('Invoiced total', $this->m($rows->sum('total'))),
                $this->sum('Payments collected', $this->m($collected->sum())),
            ],
            'definitions' => ['Net sales = line subtotal - discounts on issued invoices, excluding tax. Credit notes are shown in the business profitability report.'],
        ];
    }

    private function monthlySales(array $f): array
    {
        return $this->salesByPeriod($f, '%Y-%m', 'Month');
    }

    private function yearlySales(array $f): array
    {
        return $this->salesByPeriod($f, '%Y', 'Year');
    }

    // ---- 6. Invoice aging -----------------------------------------------------------

    private function invoiceAging(array $f): array
    {
        $asOf = $f['to'];
        $rows = DB::table('invoices as i')->join('customers as c', 'c.id', '=', 'i.customer_id')
            ->whereIn('i.status', ['issued', 'partially_paid', 'overdue'])
            ->where('i.invoice_date', '<=', $asOf)
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('i.customer_id', $v))
            ->when($f['institution_type'] ?? null, fn ($q, $v) => $q->where('c.institution_type', $v))
            ->selectRaw('i.number, c.name as customer, i.invoice_date, i.due_date, i.total, (i.total - i.paid_amount - i.credited_amount) as outstanding, DATEDIFF(?, i.due_date) as days_overdue', [$asOf])
            ->orderByDesc('days_overdue')->get();
        $bucketOf = fn (int $d) => match (true) {
            $d <= 0 => 'Current', $d <= 30 => '1-30 days', $d <= 60 => '31-60 days', $d <= 90 => '61-90 days', default => '90+ days',
        };
        $buckets = ['Current' => '0.00', '1-30 days' => '0.00', '31-60 days' => '0.00', '61-90 days' => '0.00', '90+ days' => '0.00'];
        $out = [];
        foreach ($rows as $r) {
            $b = $bucketOf((int) $r->days_overdue);
            $buckets[$b] = Money::add($buckets[$b], $this->m($r->outstanding));
            $out[] = ['number' => $r->number, 'customer' => $r->customer, 'invoice_date' => $r->invoice_date, 'due_date' => $r->due_date, 'total' => $this->m($r->total), 'outstanding' => $this->m($r->outstanding), 'days_overdue' => max(0, (int) $r->days_overdue), 'bucket' => $b];
        }
        $summary = [];
        foreach ($buckets as $k => $v) {
            $summary[] = $this->sum($k, $v);
        }
        $summary[] = $this->sum('Total outstanding', Money::add(...array_values($buckets)));

        return [
            'columns' => [$this->col('number', 'Invoice #'), $this->col('customer', 'Customer'), $this->col('invoice_date', 'Invoice Date', 'date'), $this->col('due_date', 'Due Date', 'date'), $this->col('total', 'Total', 'money'), $this->col('outstanding', 'Outstanding', 'money'), $this->col('days_overdue', 'Days Overdue', 'number'), $this->col('bucket', 'Aging Bucket')],
            'rows' => $out,
            'summary' => $summary,
            'definitions' => ["Aging is measured as at {$asOf} (the 'to' date) from each invoice's due date."],
        ];
    }

    // ---- 7. Outstanding payments ----------------------------------------------------

    private function outstandingPayments(array $f): array
    {
        $asOf = $f['to'];
        $rows = DB::table('invoices as i')->join('customers as c', 'c.id', '=', 'i.customer_id')
            ->whereIn('i.status', ['issued', 'partially_paid', 'overdue'])
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('i.customer_id', $v))
            ->when($f['institution_type'] ?? null, fn ($q, $v) => $q->where('c.institution_type', $v))
            ->groupBy('c.id', 'c.name', 'c.credit_limit')
            ->selectRaw('c.name as customer, c.credit_limit, COUNT(*) as invoices, SUM(i.total) as invoiced, SUM(i.paid_amount + i.credited_amount) as settled,
                SUM(i.total - i.paid_amount - i.credited_amount) as outstanding,
                SUM(CASE WHEN i.due_date < ? THEN i.total - i.paid_amount - i.credited_amount ELSE 0 END) as overdue, MIN(i.due_date) as oldest_due', [$asOf])
            ->orderByDesc('outstanding')->get();

        return [
            'columns' => [$this->col('customer', 'Customer'), $this->col('invoices', 'Open Invoices', 'number'), $this->col('invoiced', 'Invoiced', 'money'), $this->col('settled', 'Paid / Credited', 'money'), $this->col('outstanding', 'Outstanding', 'money'), $this->col('overdue', 'Overdue', 'money'), $this->col('oldest_due', 'Oldest Due', 'date'), $this->col('credit_limit', 'Credit Limit', 'money')],
            'rows' => $rows->map(fn ($r) => ['customer' => $r->customer, 'invoices' => (int) $r->invoices, 'invoiced' => $this->m($r->invoiced), 'settled' => $this->m($r->settled), 'outstanding' => $this->m($r->outstanding), 'overdue' => $this->m($r->overdue), 'oldest_due' => $r->oldest_due, 'credit_limit' => $this->m($r->credit_limit)])->all(),
            'summary' => [
                $this->sum('Customers with balances', $rows->count(), 'number'),
                $this->sum('Total outstanding', $this->m($rows->sum('outstanding'))),
                $this->sum('Total overdue', $this->m($rows->sum('overdue'))),
            ],
        ];
    }

    // ---- 8. Supplier purchasing -----------------------------------------------------

    private function supplierPurchasing(array $f): array
    {
        $p = [$f['from'], $f['to']];
        $rows = DB::table('suppliers as s')
            ->whereNull('s.deleted_at')
            ->when($f['supplier_id'] ?? null, fn ($q, $v) => $q->where('s.id', $v))
            ->selectRaw("s.code, s.name as supplier,
                (SELECT COUNT(*) FROM supplier_purchase_orders o WHERE o.supplier_id = s.id AND o.deleted_at IS NULL AND o.status <> 'cancelled' AND o.order_date BETWEEN ? AND ?) as orders,
                (SELECT COALESCE(SUM(o.total),0) FROM supplier_purchase_orders o WHERE o.supplier_id = s.id AND o.deleted_at IS NULL AND o.status <> 'cancelled' AND o.order_date BETWEEN ? AND ?) as ordered,
                (SELECT COALESCE(SUM(gi.quantity * gi.unit_cost),0) FROM goods_receipt_items gi JOIN goods_receipts g ON g.id = gi.goods_receipt_id WHERE g.supplier_id = s.id AND g.received_date BETWEEN ? AND ?) as received,
                (SELECT COALESCE(SUM(si.total),0) FROM supplier_invoices si WHERE si.supplier_id = s.id AND si.status <> 'cancelled' AND si.invoice_date BETWEEN ? AND ?) as invoiced,
                (SELECT COALESCE(SUM(sp.amount),0) FROM supplier_payments sp WHERE sp.supplier_id = s.id AND sp.payment_date BETWEEN ? AND ?) as paid,
                (SELECT COALESCE(SUM(si.total - si.paid_amount),0) FROM supplier_invoices si WHERE si.supplier_id = s.id AND si.status IN ('unpaid','partially_paid')) as outstanding",
                array_merge($p, $p, $p, $p, $p))
            ->orderByDesc('ordered')->get()
            ->filter(fn ($r) => (float) $r->ordered > 0 || (float) $r->outstanding > 0 || ! empty($f['supplier_id']))
            ->values();

        return [
            'columns' => [$this->col('code', 'Code'), $this->col('supplier', 'Supplier'), $this->col('orders', 'Supplier POs', 'number'), $this->col('ordered', 'Ordered Value', 'money'), $this->col('received', 'Received (excl. tax)', 'money'), $this->col('invoiced', 'Invoiced', 'money'), $this->col('paid', 'Paid', 'money'), $this->col('outstanding', 'Outstanding Payable', 'money')],
            'rows' => $rows->map(fn ($r) => ['code' => $r->code, 'supplier' => $r->supplier, 'orders' => (int) $r->orders, 'ordered' => $this->m($r->ordered), 'received' => $this->m($r->received), 'invoiced' => $this->m($r->invoiced), 'paid' => $this->m($r->paid), 'outstanding' => $this->m($r->outstanding)])->all(),
            'summary' => [
                $this->sum('Total ordered', $this->m($rows->sum('ordered'))),
                $this->sum('Total paid', $this->m($rows->sum('paid'))),
                $this->sum('Outstanding payable', $this->m($rows->sum('outstanding'))),
            ],
        ];
    }

    // ---- 9/10. Product sales & profitability -----------------------------------------

    private function itemAggregate(array $f): Collection
    {
        return $this->invoiceLines($f)
            ->groupBy('ii.item_type', 'ii.item_code')
            ->selectRaw('ii.item_type, ii.item_code, MAX(ii.description) as name, SUM(ii.quantity) as quantity,
                SUM(ii.line_subtotal - ii.discount_amount) as revenue, SUM(ii.quantity * ii.unit_cost) as cost, SUM(ii.discount_amount) as discount')
            ->orderByDesc('revenue')->get();
    }

    private function productSales(array $f): array
    {
        $rows = $this->itemAggregate($f);
        $total = $rows->sum('revenue');

        return [
            'columns' => [$this->col('item_code', 'Code'), $this->col('name', 'Product / Service'), $this->col('item_type', 'Type', 'status'), $this->col('quantity', 'Qty Sold', 'number'), $this->col('discount', 'Discounts', 'money'), $this->col('revenue', 'Net Sales', 'money'), $this->col('share', 'Share', 'percent')],
            'rows' => $rows->map(fn ($r) => ['item_code' => $r->item_code, 'name' => $r->name, 'item_type' => $r->item_type, 'quantity' => (float) $r->quantity, 'discount' => $this->m($r->discount), 'revenue' => $this->m($r->revenue), 'share' => $this->pct($r->revenue, $total)])->all(),
            'summary' => [$this->sum('Items sold', $rows->count(), 'number'), $this->sum('Net sales', $this->m($total))],
        ];
    }

    private function productProfitability(array $f): array
    {
        $rows = $this->itemAggregate($f);
        $revenue = $this->m($rows->sum('revenue'));
        $cost = $this->m($rows->sum('cost'));

        return [
            'columns' => [$this->col('item_code', 'Code'), $this->col('name', 'Product / Service'), $this->col('item_type', 'Type', 'status'), $this->col('quantity', 'Qty', 'number'), $this->col('revenue', 'Net Sales', 'money'), $this->col('cost', 'Direct Cost', 'money'), $this->col('profit', 'Gross Profit', 'money'), $this->col('margin', 'Margin', 'percent')],
            'rows' => $rows->map(function ($r) {
                $profit = Money::sub($this->m($r->revenue), $this->m($r->cost));

                return ['item_code' => $r->item_code, 'name' => $r->name, 'item_type' => $r->item_type, 'quantity' => (float) $r->quantity, 'revenue' => $this->m($r->revenue), 'cost' => $this->m($r->cost), 'profit' => $profit, 'margin' => $this->pct($profit, $r->revenue)];
            })->sortByDesc(fn ($r) => (float) $r['profit'])->values()->all(),
            'summary' => [
                $this->sum('Net sales', $revenue), $this->sum('Direct cost', $cost),
                $this->sum('Gross profit', Money::sub($revenue, $cost)), $this->sum('Gross margin', $this->pct(Money::sub($revenue, $cost), $revenue), 'percent'),
            ],
            'definitions' => [
                'Direct cost of products = invoiced quantity x weighted-average cost of the goods issued on delivery.',
                'Service cost = invoiced quantity x configured service cost.',
                'Credit notes are not allocated to individual items (see Business Profitability).',
            ],
        ];
    }

    // ---- 11. Salesperson performance -------------------------------------------------

    private function salespersonPerformance(array $f): array
    {
        $p = [$f['from'], $f['to']];
        $rows = DB::table('users as u')
            ->whereNull('u.deleted_at')
            ->when($f['salesperson_id'] ?? null, fn ($q, $v) => $q->where('u.id', $v))
            ->selectRaw("u.name as salesperson,
                (SELECT COUNT(*) FROM quotations q WHERE q.salesperson_id = u.id AND q.deleted_at IS NULL AND q.quotation_date BETWEEN ? AND ?) as quotations,
                (SELECT COALESCE(SUM(q.total),0) FROM quotations q WHERE q.salesperson_id = u.id AND q.deleted_at IS NULL AND q.quotation_date BETWEEN ? AND ?) as quoted,
                (SELECT COUNT(*) FROM quotations q WHERE q.salesperson_id = u.id AND q.deleted_at IS NULL AND q.status = 'approved' AND q.quotation_date BETWEEN ? AND ?) as won,
                (SELECT COUNT(*) FROM quotations q WHERE q.salesperson_id = u.id AND q.deleted_at IS NULL AND q.status = 'rejected' AND q.quotation_date BETWEEN ? AND ?) as lost,
                (SELECT COALESCE(SUM(po.total),0) FROM purchase_orders po WHERE po.salesperson_id = u.id AND po.deleted_at IS NULL AND po.status <> 'cancelled' AND po.po_date BETWEEN ? AND ?) as po_value,
                (SELECT COALESCE(SUM(i.subtotal - i.discount_total),0) FROM invoices i JOIN purchase_orders po ON po.id = i.purchase_order_id WHERE po.salesperson_id = u.id AND i.status IN ('issued','partially_paid','paid','overdue') AND i.invoice_date BETWEEN ? AND ?) as net_sales",
                array_merge($p, $p, $p, $p, $p, $p))
            ->get()
            ->filter(fn ($r) => $r->quotations > 0 || (float) $r->po_value > 0)
            ->sortByDesc(fn ($r) => (float) $r->net_sales)->values();

        return [
            'columns' => [$this->col('salesperson', 'Salesperson'), $this->col('quotations', 'Quotations', 'number'), $this->col('quoted', 'Quoted Value', 'money'), $this->col('won', 'Won', 'number'), $this->col('win_rate', 'Win Rate', 'percent'), $this->col('po_value', 'PO Value', 'money'), $this->col('net_sales', 'Net Invoiced Sales', 'money')],
            'rows' => $rows->map(fn ($r) => ['salesperson' => $r->salesperson, 'quotations' => (int) $r->quotations, 'quoted' => $this->m($r->quoted), 'won' => (int) $r->won, 'win_rate' => $this->pct($r->won, $r->won + $r->lost), 'po_value' => $this->m($r->po_value), 'net_sales' => $this->m($r->net_sales)])->all(),
            'summary' => [$this->sum('Total PO value', $this->m($rows->sum('po_value'))), $this->sum('Total net sales', $this->m($rows->sum('net_sales')))],
            'definitions' => ['Win rate = approved / (approved + rejected) quotations dated in the period.'],
        ];
    }

    // ---- 12. Customer sales ----------------------------------------------------------

    private function customerSales(array $f): array
    {
        $p = [$f['from'], $f['to']];
        $rows = DB::table('customers as c')->whereNull('c.deleted_at')
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('c.id', $v))
            ->when($f['institution_type'] ?? null, fn ($q, $v) => $q->where('c.institution_type', $v))
            ->selectRaw("c.name as customer, c.institution_type,
                (SELECT COUNT(*) FROM purchase_orders po WHERE po.customer_id = c.id AND po.deleted_at IS NULL AND po.status <> 'cancelled' AND po.po_date BETWEEN ? AND ?) as orders,
                (SELECT COALESCE(SUM(i.subtotal - i.discount_total),0) FROM invoices i WHERE i.customer_id = c.id AND i.status IN ('issued','partially_paid','paid','overdue') AND i.invoice_date BETWEEN ? AND ?) as net_sales,
                (SELECT COALESCE(SUM(i.tax_total),0) FROM invoices i WHERE i.customer_id = c.id AND i.status IN ('issued','partially_paid','paid','overdue') AND i.invoice_date BETWEEN ? AND ?) as tax,
                (SELECT COALESCE(SUM(pm.amount),0) FROM payments pm WHERE pm.customer_id = c.id AND pm.payment_date BETWEEN ? AND ?) as collected,
                (SELECT COALESCE(SUM(i.total - i.paid_amount - i.credited_amount),0) FROM invoices i WHERE i.customer_id = c.id AND i.status IN ('issued','partially_paid','overdue')) as outstanding",
                array_merge($p, $p, $p, $p))
            ->get()
            ->filter(fn ($r) => (float) $r->net_sales > 0 || (float) $r->outstanding > 0 || $r->orders > 0)
            ->sortByDesc(fn ($r) => (float) $r->net_sales)->values();

        return [
            'columns' => [$this->col('customer', 'Customer'), $this->col('institution_type', 'Type', 'status'), $this->col('orders', 'POs', 'number'), $this->col('net_sales', 'Net Sales', 'money'), $this->col('tax', 'Tax', 'money'), $this->col('collected', 'Collected', 'money'), $this->col('outstanding', 'Outstanding (all time)', 'money')],
            'rows' => $rows->map(fn ($r) => ['customer' => $r->customer, 'institution_type' => $r->institution_type, 'orders' => (int) $r->orders, 'net_sales' => $this->m($r->net_sales), 'tax' => $this->m($r->tax), 'collected' => $this->m($r->collected), 'outstanding' => $this->m($r->outstanding)])->all(),
            'summary' => [$this->sum('Net sales', $this->m($rows->sum('net_sales'))), $this->sum('Collected', $this->m($rows->sum('collected'))), $this->sum('Outstanding', $this->m($rows->sum('outstanding')))],
        ];
    }

    // ---- 13. Delivery performance ----------------------------------------------------

    private function deliveryPerformance(array $f): array
    {
        $rows = DB::table('deliveries as d')
            ->join('purchase_orders as p', 'p.id', '=', 'd.purchase_order_id')
            ->join('customers as c', 'c.id', '=', 'd.customer_id')
            ->where(fn ($q) => $q->whereBetween('d.scheduled_date', [$f['from'], $f['to']])->orWhereBetween('d.delivered_date', [$f['from'], $f['to']]))
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('d.customer_id', $v))
            ->when($f['status'] ?? null, fn ($q, $v) => $q->where('d.status', $v))
            ->orderByDesc('d.scheduled_date')
            ->get(['d.number', 'p.number as po_number', 'c.name as customer', 'd.scheduled_date', 'd.delivered_date', 'p.delivery_deadline', 'd.status']);
        $out = $rows->map(function ($r) {
            $perf = $r->delivered_date && $r->delivery_deadline
                ? ($r->delivered_date <= $r->delivery_deadline ? 'On time' : 'Late')
                : ($r->delivered_date ? 'Delivered' : 'Open');
            $delta = $r->delivered_date && $r->delivery_deadline
                ? (int) round((strtotime($r->delivered_date) - strtotime($r->delivery_deadline)) / 86400) : null;

            return ['number' => $r->number, 'po_number' => $r->po_number, 'customer' => $r->customer, 'scheduled_date' => $r->scheduled_date, 'delivered_date' => $r->delivered_date, 'delivery_deadline' => $r->delivery_deadline, 'days_vs_deadline' => $delta, 'performance' => $perf, 'status' => $r->status];
        });
        $done = $out->whereIn('performance', ['On time', 'Late']);

        return [
            'columns' => [$this->col('number', 'Delivery #'), $this->col('po_number', 'PO #'), $this->col('customer', 'Customer'), $this->col('scheduled_date', 'Scheduled', 'date'), $this->col('delivered_date', 'Delivered', 'date'), $this->col('delivery_deadline', 'PO Deadline', 'date'), $this->col('days_vs_deadline', 'Days vs Deadline', 'number'), $this->col('performance', 'Performance'), $this->col('status', 'Status', 'status')],
            'rows' => $out->values()->all(),
            'summary' => [
                $this->sum('Deliveries', $out->count(), 'number'),
                $this->sum('Delivered on time', $done->where('performance', 'On time')->count(), 'number'),
                $this->sum('On-time rate', $this->pct($done->where('performance', 'On time')->count(), $done->count()), 'percent'),
            ],
            'definitions' => ['On time = delivered on or before the purchase order delivery deadline. Negative "days vs deadline" means early.'],
        ];
    }

    // ---- 14. Stock movements ---------------------------------------------------------

    private function stockMovements(array $f): array
    {
        $rows = DB::table('stock_movements as m')
            ->join('products as p', 'p.id', '=', 'm.product_id')
            ->join('inventory_locations as l', 'l.id', '=', 'm.location_id')
            ->whereBetween(DB::raw('DATE(m.moved_at)'), [$f['from'], $f['to']])
            ->when($f['product_id'] ?? null, fn ($q, $v) => $q->where('m.product_id', $v))
            ->when($f['status'] ?? null, fn ($q, $v) => $q->where('m.type', $v))
            ->orderByDesc('m.moved_at')->limit(2000)
            ->get(['m.moved_at', 'p.sku', 'p.name as product', 'l.name as location', 'm.type', 'm.quantity', 'm.unit_cost', 'm.balance_after', 'm.reference']);

        return [
            'columns' => [$this->col('moved_at', 'Date', 'datetime'), $this->col('sku', 'SKU'), $this->col('product', 'Product'), $this->col('location', 'Location'), $this->col('type', 'Type', 'status'), $this->col('quantity', 'Qty', 'number'), $this->col('unit_cost', 'Unit Cost', 'money'), $this->col('value', 'Value', 'money'), $this->col('balance_after', 'Balance', 'number'), $this->col('reference', 'Reference')],
            'rows' => $rows->map(fn ($r) => ['moved_at' => $r->moved_at, 'sku' => $r->sku, 'product' => $r->product, 'location' => $r->location, 'type' => $r->type, 'quantity' => (float) $r->quantity, 'unit_cost' => $this->m($r->unit_cost), 'value' => Money::mul((string) $r->quantity, (string) $r->unit_cost), 'balance_after' => (float) $r->balance_after, 'reference' => $r->reference])->all(),
            'summary' => [
                $this->sum('Movements', $rows->count(), 'number'),
                $this->sum('Units in', (float) $rows->where('quantity', '>', 0)->sum('quantity'), 'number'),
                $this->sum('Units out', abs((float) $rows->where('quantity', '<', 0)->sum('quantity')), 'number'),
            ],
        ];
    }

    // ---- 15. Business profitability --------------------------------------------------

    private function businessProfitability(array $f): array
    {
        $rows = $this->invoiceLines($f)
            ->selectRaw("DATE_FORMAT(i.invoice_date, '%Y-%m') as period,
                SUM(ii.line_subtotal) as gross, SUM(ii.discount_amount) as discount, SUM(ii.tax_amount) as tax,
                SUM(CASE WHEN ii.item_type = 'product' THEN ii.quantity * ii.unit_cost ELSE 0 END) as product_cost,
                SUM(CASE WHEN ii.item_type = 'service' THEN ii.quantity * ii.unit_cost ELSE 0 END) as service_cost")
            ->groupBy('period')->orderBy('period')->get()->keyBy('period');
        $credits = DB::table('credit_notes as cn')->join('customers as c', 'c.id', '=', 'cn.customer_id')
            ->whereBetween('cn.credit_date', [$f['from'], $f['to']])
            ->when($f['customer_id'] ?? null, fn ($q, $v) => $q->where('cn.customer_id', $v))
            ->when($f['institution_type'] ?? null, fn ($q, $v) => $q->where('c.institution_type', $v))
            ->selectRaw("DATE_FORMAT(cn.credit_date, '%Y-%m') as period, SUM(cn.subtotal) as amount")->groupBy('period')->pluck('amount', 'period');

        $periods = $rows->keys()->merge($credits->keys())->unique()->sort()->values();
        $out = [];
        $t = ['gross' => '0.00', 'discount' => '0.00', 'credits' => '0.00', 'net' => '0.00', 'tax' => '0.00', 'product_cost' => '0.00', 'service_cost' => '0.00', 'profit' => '0.00'];
        foreach ($periods as $period) {
            $r = $rows->get($period);
            $credit = $this->m($credits[$period] ?? '0');
            $gross = $this->m($r->gross ?? 0);
            $discount = $this->m($r->discount ?? 0);
            $net = Money::sub(Money::sub($gross, $discount), $credit);
            $productCost = $this->m($r->product_cost ?? 0);
            $serviceCost = $this->m($r->service_cost ?? 0);
            $profit = Money::sub(Money::sub($net, $productCost), $serviceCost);
            $line = ['period' => $period, 'gross' => $gross, 'discount' => $discount, 'credits' => $credit, 'net' => $net, 'product_cost' => $productCost, 'service_cost' => $serviceCost, 'profit' => $profit, 'margin' => $this->pct($profit, $net), 'tax' => $this->m($r->tax ?? 0)];
            foreach ($t as $k => $v) {
                $t[$k] = Money::add($v, $line[$k]);
            }
            $out[] = $line;
        }
        $supplierSpend = $this->m(DB::table('supplier_invoices')->where('status', '<>', 'cancelled')->whereBetween('invoice_date', [$f['from'], $f['to']])->sum('subtotal'));

        return [
            'columns' => [$this->col('period', 'Month'), $this->col('gross', 'Gross Sales', 'money'), $this->col('discount', 'Discounts', 'money'), $this->col('credits', 'Credit Notes', 'money'), $this->col('net', 'Net Revenue', 'money'), $this->col('product_cost', 'Product Cost', 'money'), $this->col('service_cost', 'Service Cost', 'money'), $this->col('profit', 'Gross Profit', 'money'), $this->col('margin', 'Margin', 'percent'), $this->col('tax', 'Tax Collected', 'money')],
            'rows' => $out,
            'summary' => [
                $this->sum('Gross sales', $t['gross']), $this->sum('Discounts', $t['discount']), $this->sum('Credit notes (net)', $t['credits']),
                $this->sum('Net revenue', $t['net']), $this->sum('Product purchase cost', $t['product_cost']), $this->sum('Direct service cost', $t['service_cost']),
                $this->sum('Gross profit', $t['profit']), $this->sum('Gross margin', $this->pct($t['profit'], $t['net']), 'percent'),
                $this->sum('Tax collected (excluded)', $t['tax']), $this->sum('Supplier purchases invoiced (info)', $supplierSpend),
            ],
            'definitions' => [
                'Gross sales = sum of quantity x unit price on issued invoices.',
                'Net revenue = gross sales - discounts - credit notes (all excluding tax).',
                'Product purchase cost = invoiced quantity x weighted-average cost of the goods issued.',
                'Direct service cost = invoiced service quantity x configured service cost.',
                'Gross profit = net revenue - product cost - direct service cost. Overheads are not included.',
                'Tax collected is a liability to the tax authority and is excluded from revenue and profit.',
                'Supplier purchases are shown for information only; cost of sales uses the cost of stock actually issued.',
            ],
        ];
    }
}
