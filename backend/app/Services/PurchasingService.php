<?php

namespace App\Services;

use App\Enums\SupplierPurchaseOrderStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\EquipmentSerial;
use App\Models\GoodsReceipt;
use App\Models\InventoryLocation;
use App\Models\Product;
use App\Models\PurchaseRequest;
use App\Models\SupplierInvoice;
use App\Models\SupplierPayment;
use App\Models\SupplierPurchaseOrder;
use App\Models\SupplierQuotation;
use App\Support\Clock;
use App\Support\Money;
use Illuminate\Database\QueryException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Internal purchasing workflow:
 * Purchase Request → Supplier Quotation → Supplier PO → Goods Receipt → Supplier Invoice → Supplier Payment.
 */
class PurchasingService
{
    public function __construct(
        private DocumentNumberService $numbers,
        private ActivityLogger $audit,
        private InventoryService $inventory,
        private NotificationService $notifications,
    ) {}

    public function createPurchaseRequest(array $data): PurchaseRequest
    {
        return DB::transaction(function () use ($data) {
            $pr = new PurchaseRequest(Arr::only($data, ['purchase_order_id', 'required_date', 'notes']));
            $pr->number = $this->numbers->next('purchase_request');
            $pr->request_date = $data['request_date'] ?? Clock::today();
            $pr->status = 'open';
            $pr->requested_by = Auth::id();
            $pr->save();
            foreach ($data['items'] as $item) {
                $pr->items()->create(Arr::only($item, ['product_id', 'quantity', 'notes']));
            }
            $this->audit->log('created', 'purchasing', $pr, "Purchase request {$pr->number} raised");

            return $pr;
        });
    }

    public function createSupplierQuotation(array $data): SupplierQuotation
    {
        return DB::transaction(function () use ($data) {
            $sq = new SupplierQuotation(Arr::only($data, ['supplier_id', 'purchase_request_id', 'supplier_reference', 'quotation_date', 'valid_until', 'lead_time_days', 'notes']));
            $sq->number = $this->numbers->next('supplier_quotation');
            $sq->status = 'received';
            $sq->created_by = Auth::id();
            $sq->save();
            [$subtotal, $tax] = ['0.00', '0.00'];
            foreach ($data['items'] as $item) {
                $net = Money::mul((string) $item['quantity'], (string) $item['unit_price']);
                $lineTax = Money::percent($net, (string) ($item['tax_rate'] ?? '0'));
                $sq->items()->create([
                    'product_id' => $item['product_id'], 'description' => $item['description'] ?? null,
                    'quantity' => $item['quantity'], 'unit_price' => $item['unit_price'], 'tax_rate' => $item['tax_rate'] ?? 0,
                    'tax_amount' => $lineTax, 'line_total' => Money::add($net, $lineTax),
                ]);
                $subtotal = Money::add($subtotal, $net);
                $tax = Money::add($tax, $lineTax);
            }
            $sq->forceFill(['subtotal' => $subtotal, 'tax_total' => $tax, 'total' => Money::add($subtotal, $tax)])->save();
            if ($sq->purchase_request_id) {
                PurchaseRequest::whereKey($sq->purchase_request_id)->where('status', 'open')->update(['status' => 'quoting']);
            }
            $this->audit->log('created', 'purchasing', $sq, "Supplier quotation {$sq->number} recorded");

            return $sq;
        });
    }

    public function decideSupplierQuotation(SupplierQuotation $sq, string $decision): SupplierQuotation
    {
        if ($sq->status !== 'received') {
            throw new BusinessRuleException('This supplier quotation has already been decided.');
        }
        $sq->update(['status' => $decision]);
        $this->audit->log($decision, 'purchasing', $sq, "Supplier quotation {$sq->number} {$decision}");

        return $sq;
    }

    /** Price comparison matrix for a purchase request: product × supplier. */
    public function comparison(PurchaseRequest $pr): array
    {
        $pr->load('items.product', 'supplierQuotations.supplier', 'supplierQuotations.items');
        $rows = [];
        foreach ($pr->items as $item) {
            $offers = [];
            foreach ($pr->supplierQuotations as $sq) {
                $line = $sq->items->firstWhere('product_id', $item->product_id);
                if ($line) {
                    $offers[] = [
                        'supplier_quotation_id' => $sq->id, 'supplier_quotation_number' => $sq->number,
                        'supplier' => $sq->supplier->name, 'unit_price' => (string) $line->unit_price,
                        'tax_rate' => (string) $line->tax_rate, 'lead_time_days' => $sq->lead_time_days, 'status' => $sq->status,
                    ];
                }
            }
            usort($offers, fn ($a, $b) => bccomp($a['unit_price'], $b['unit_price'], 2));
            if ($offers) {
                $offers[0]['is_best'] = true;
            }
            $rows[] = [
                'product_id' => $item->product_id, 'sku' => $item->product->sku, 'product' => $item->product->name,
                'quantity' => (string) $item->quantity, 'offers' => $offers,
            ];
        }

        return $rows;
    }

    public function createSupplierPurchaseOrder(array $data): SupplierPurchaseOrder
    {
        return DB::transaction(function () use ($data) {
            $spo = new SupplierPurchaseOrder(Arr::only($data, [
                'supplier_id', 'supplier_quotation_id', 'purchase_request_id', 'purchase_order_id',
                'order_date', 'expected_date', 'location_id', 'notes',
            ]));
            $items = $data['items'] ?? [];
            if (! $items && $spo->supplier_quotation_id) {
                $sq = SupplierQuotation::with('items')->findOrFail($spo->supplier_quotation_id);
                if ($sq->supplier_id !== $spo->supplier_id) {
                    throw new BusinessRuleException('The supplier quotation belongs to a different supplier.');
                }
                $spo->purchase_request_id ??= $sq->purchase_request_id;
                $items = $sq->items->map(fn ($i) => [
                    'product_id' => $i->product_id, 'description' => $i->description, 'quantity' => (string) $i->quantity,
                    'unit_cost' => (string) $i->unit_price, 'tax_rate' => (string) $i->tax_rate,
                ])->all();
            }
            if (! $items) {
                throw new BusinessRuleException('At least one item is required.', ['items' => ['At least one item is required.']]);
            }
            $spo->number = $this->numbers->next('supplier_purchase_order');
            $spo->order_date ??= Clock::today();
            $spo->location_id ??= InventoryLocation::default()->id;
            $spo->status = SupplierPurchaseOrderStatus::Draft;
            $spo->created_by = Auth::id();
            $spo->save();

            [$subtotal, $tax] = ['0.00', '0.00'];
            foreach ($items as $item) {
                $net = Money::mul((string) $item['quantity'], (string) $item['unit_cost']);
                $lineTax = Money::percent($net, (string) ($item['tax_rate'] ?? '0'));
                $spo->items()->create([
                    'product_id' => $item['product_id'], 'description' => $item['description'] ?? null,
                    'quantity' => $item['quantity'], 'unit_cost' => $item['unit_cost'], 'tax_rate' => $item['tax_rate'] ?? 0,
                    'tax_amount' => $lineTax, 'line_total' => Money::add($net, $lineTax),
                ]);
                $subtotal = Money::add($subtotal, $net);
                $tax = Money::add($tax, $lineTax);
            }
            $spo->forceFill(['subtotal' => $subtotal, 'tax_total' => $tax, 'total' => Money::add($subtotal, $tax)])->save();

            if ($spo->supplier_quotation_id) {
                SupplierQuotation::whereKey($spo->supplier_quotation_id)->where('status', 'received')->update(['status' => 'accepted']);
            }
            if ($spo->purchase_request_id) {
                PurchaseRequest::whereKey($spo->purchase_request_id)->whereIn('status', ['open', 'quoting'])->update(['status' => 'ordered']);
            }
            $this->audit->log('created', 'purchasing', $spo, "Supplier PO {$spo->number} created");

            return $spo;
        });
    }

    public function changeSupplierPOStatus(SupplierPurchaseOrder $spo, SupplierPurchaseOrderStatus $to): SupplierPurchaseOrder
    {
        return DB::transaction(function () use ($spo, $to) {
            $spo = SupplierPurchaseOrder::query()->lockForUpdate()->findOrFail($spo->id);
            $from = $spo->status;
            $from->assertCanTransitionTo($to);
            if ($to === SupplierPurchaseOrderStatus::Cancelled && $spo->goodsReceipts()->exists()) {
                throw new BusinessRuleException('Supplier POs with goods receipts cannot be cancelled.');
            }
            $spo->status = $to;
            if ($to === SupplierPurchaseOrderStatus::Issued) {
                $spo->issued_at = now();
            }
            $spo->save();
            $this->audit->log('status_changed', 'purchasing', $spo, null, ['status' => ['old' => $from->value, 'new' => $to->value]]);

            return $spo;
        });
    }

    /** Posts a (partial) goods receipt and updates stock through the ledger. */
    public function receiveGoods(SupplierPurchaseOrder $spo, array $data): GoodsReceipt
    {
        return DB::transaction(function () use ($spo, $data) {
            $spo = SupplierPurchaseOrder::query()->with('items.product')->lockForUpdate()->findOrFail($spo->id);
            if (! $spo->status->acceptsReceipts()) {
                throw new BusinessRuleException("Goods cannot be received against a supplier PO in status {$spo->status->label()}.");
            }
            $location = InventoryLocation::findOrFail($data['location_id'] ?? $spo->location_id ?? InventoryLocation::default()->id);
            $lines = collect($data['items'])->filter(fn ($l) => Money::cmp((string) $l['quantity'], '0') > 0)->values();
            if ($lines->isEmpty()) {
                throw new BusinessRuleException('Enter a received quantity for at least one line.');
            }

            $grn = GoodsReceipt::create([
                'number' => $this->numbers->next('goods_receipt'),
                'supplier_purchase_order_id' => $spo->id,
                'supplier_id' => $spo->supplier_id,
                'location_id' => $location->id,
                'received_date' => $data['received_date'] ?? Clock::today(),
                'supplier_delivery_ref' => $data['supplier_delivery_ref'] ?? null,
                'notes' => $data['notes'] ?? null,
                'received_by' => Auth::id(),
            ]);

            foreach ($lines as $i => $line) {
                $spoItem = $spo->items->firstWhere('id', $line['supplier_purchase_order_item_id']);
                if (! $spoItem) {
                    throw new BusinessRuleException('A receipt line does not belong to this supplier PO.', ["items.$i" => ['Invalid line.']]);
                }
                $qty = Money::of((string) $line['quantity']);
                $remaining = Money::sub((string) $spoItem->quantity, (string) $spoItem->received_quantity);
                if (Money::cmp($qty, $remaining) > 0) {
                    throw new BusinessRuleException("Received quantity for {$spoItem->product->sku} exceeds the outstanding quantity ({$remaining}).", ["items.$i.quantity" => ["Max {$remaining}."]]);
                }
                /** @var Product $product */
                $product = $spoItem->product;
                $serials = array_values(array_filter(array_map('trim', $line['serial_numbers'] ?? [])));
                if ($product->is_serialized) {
                    if (bccomp($qty, (string) count($serials), 2) !== 0) {
                        throw new BusinessRuleException("{$product->sku} is serialised: enter exactly ".(int) $qty.' serial numbers.', ["items.$i.serial_numbers" => ['Serial count must equal quantity.']]);
                    }
                    if (count($serials) !== count(array_unique($serials))) {
                        throw new BusinessRuleException("Duplicate serial numbers entered for {$product->sku}.");
                    }
                }

                $grnItem = $grn->items()->create([
                    'supplier_purchase_order_item_id' => $spoItem->id, 'product_id' => $product->id, 'quantity' => $qty,
                    'unit_cost' => $spoItem->unit_cost, 'batch_number' => $line['batch_number'] ?? null,
                    'expiry_date' => $line['expiry_date'] ?? null,
                ]);
                $this->inventory->receive($product, $location, $qty, (string) $spoItem->unit_cost, $grnItem, $grn->number, $line['batch_number'] ?? null);

                foreach ($serials as $serial) {
                    try {
                        EquipmentSerial::create([
                            'product_id' => $product->id, 'serial_number' => $serial, 'batch_number' => $line['batch_number'] ?? null,
                            'location_id' => $location->id, 'status' => 'in_stock', 'goods_receipt_item_id' => $grnItem->id,
                        ]);
                    } catch (QueryException) {
                        throw new BusinessRuleException("Serial number {$serial} already exists for {$product->sku}.");
                    }
                }

                $spoItem->received_quantity = Money::add((string) $spoItem->received_quantity, $qty);
                $spoItem->save();
                $product->purchase_price = $spoItem->unit_cost;
                $product->save();
            }

            $complete = $spo->items->every(fn ($it) => Money::cmp((string) $it->received_quantity, (string) $it->quantity) >= 0);
            $spo->status = $complete ? SupplierPurchaseOrderStatus::Received : SupplierPurchaseOrderStatus::PartiallyReceived;
            $spo->save();

            $this->audit->log('goods_received', 'inventory', $grn, "Goods received against {$spo->number}", ['lines' => $lines->count(), 'spo_status' => $spo->status->value]);

            return $grn;
        });
    }

    public function createSupplierInvoice(array $data): SupplierInvoice
    {
        return DB::transaction(function () use ($data) {
            $total = Money::add((string) $data['subtotal'], (string) ($data['tax_total'] ?? '0'));
            if (! empty($data['supplier_purchase_order_id'])) {
                $spo = SupplierPurchaseOrder::lockForUpdate()->findOrFail($data['supplier_purchase_order_id']);
                if ($spo->supplier_id !== $data['supplier_id']) {
                    throw new BusinessRuleException('The supplier PO belongs to a different supplier.');
                }
                $invoiced = Money::of((string) SupplierInvoice::where('supplier_purchase_order_id', $spo->id)->whereNot('status', 'cancelled')->sum('total'));
                if (Money::cmp(Money::add($invoiced, $total), (string) $spo->total) > 0) {
                    throw new BusinessRuleException('Supplier invoices would exceed the supplier PO value ('.$spo->total.').');
                }
            }
            try {
                $inv = SupplierInvoice::create(Arr::only($data, ['supplier_id', 'supplier_purchase_order_id', 'supplier_invoice_number', 'invoice_date', 'due_date', 'subtotal', 'notes']) + [
                    'number' => $this->numbers->next('supplier_invoice'),
                    'tax_total' => Money::of($data['tax_total'] ?? '0'),
                    'total' => $total,
                    'status' => 'unpaid',
                    'created_by' => Auth::id(),
                ]);
            } catch (QueryException $e) {
                if (str_contains($e->getMessage(), 'Duplicate')) {
                    throw new BusinessRuleException('This supplier invoice number has already been recorded.', ['supplier_invoice_number' => ['Duplicate supplier invoice.']]);
                }
                throw $e;
            }
            $this->audit->log('created', 'purchasing', $inv, "Supplier invoice {$inv->supplier_invoice_number} recorded");

            return $inv;
        });
    }

    public function recordSupplierPayment(SupplierInvoice $invoice, array $data): SupplierPayment
    {
        return DB::transaction(function () use ($invoice, $data) {
            $invoice = SupplierInvoice::query()->lockForUpdate()->findOrFail($invoice->id);
            if (in_array($invoice->status, ['paid', 'cancelled'], true)) {
                throw new BusinessRuleException('This supplier invoice is already settled.');
            }
            $amount = Money::of((string) $data['amount']);
            if (Money::cmp($amount, $invoice->outstanding()) > 0) {
                throw new BusinessRuleException('Payment exceeds the outstanding balance ('.$invoice->outstanding().').', ['amount' => ['Exceeds outstanding balance.']]);
            }
            try {
                $payment = SupplierPayment::create(Arr::only($data, ['payment_date', 'method', 'reference', 'notes']) + [
                    'number' => $this->numbers->next('supplier_payment'),
                    'supplier_id' => $invoice->supplier_id,
                    'supplier_invoice_id' => $invoice->id,
                    'amount' => $amount,
                    'created_by' => Auth::id(),
                ]);
            } catch (QueryException $e) {
                if (str_contains($e->getMessage(), 'Duplicate')) {
                    throw new BusinessRuleException('A payment with this reference has already been recorded for this supplier.', ['reference' => ['Duplicate payment reference.']]);
                }
                throw $e;
            }
            $invoice->paid_amount = Money::add((string) $invoice->paid_amount, $amount);
            $invoice->status = Money::isZero($invoice->outstanding()) ? 'paid' : 'partially_paid';
            $invoice->save();
            $this->audit->log('supplier_payment', 'purchasing', $payment, "Paid {$amount} against {$invoice->supplier_invoice_number}");

            return $payment;
        });
    }
}
