<?php

namespace Database\Seeders;

use App\Enums\PaymentMethod;
use App\Enums\PurchaseOrderStatus;
use App\Enums\SupplierPurchaseOrderStatus;
use App\Enums\TenderStatus;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\EquipmentSerial;
use App\Models\InventoryLocation;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\Service;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\SupplierInvoice;
use App\Models\SupplierPurchaseOrder;
use App\Models\Tender;
use App\Models\User;
use App\Services;
use App\Support\Money;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Builds ~11 months of realistic, internally consistent transactions by replaying the business
 * workflow through the real service layer in chronological order (the clock is moved to each
 * event's date). Every quotation, PO, stock movement, invoice and payment therefore obeys the
 * same rules as the live application, and only events dated up to "today" are executed –
 * later steps simply leave records in their in-progress states.
 */
class DemoTransactionSeeder extends Seeder
{
    private const TZ = 'Asia/Colombo';

    /** @var array<int, array{0: string, 1: int, 2: \Closure}> */
    private array $events = [];
    private int $seq = 0;
    /** @var array<string, User> */
    private array $u = [];
    private array $state = [];
    private CarbonImmutable $today;
    private CarbonImmutable $start;
    private array $warnings = [];

    public function run(): void
    {
        $this->u = FoundationSeeder::demoUsers();
        $this->today = CarbonImmutable::now(self::TZ)->startOfDay();
        $this->start = $this->today->subDays(340);
        mt_srand(20260101);

        $this->openingStock();
        $this->planQuotations();
        $this->planStandaloneTenders();
        $this->planDirectPurchaseOrders();
        $this->planReplenishment();

        usort($this->events, fn ($a, $b) => [$a[0], $a[1]] <=> [$b[0], $b[1]]);
        $now = CarbonImmutable::now(self::TZ);
        $ran = 0;
        foreach ($this->events as [$when, $_, $fn]) {
            $at = CarbonImmutable::parse($when, self::TZ);
            if ($at->greaterThan($now)) {
                continue;
            }
            Carbon::setTestNow($at->utc());
            CarbonImmutable::setTestNow($at->utc());
            try {
                $fn();
                $ran++;
            } catch (\Throwable $e) {
                $this->warnings[] = "[{$when}] ".$e->getMessage();
            }
        }
        Carbon::setTestNow();
        CarbonImmutable::setTestNow();

        Auth::guard('web')->setUser($this->u['admin']);
        app(Services\NotificationScanner::class)->run();

        $this->command?->info("Demo events executed: {$ran}");
        foreach ($this->warnings as $w) {
            $this->command?->warn($w);
        }
    }

    // ---------------------------------------------------------------- helpers

    private function on(CarbonImmutable $day, int $hour, \Closure $fn): void
    {
        $this->events[] = [$day->setTime($hour, mt_rand(0, 59))->format('Y-m-d H:i:s'), $this->seq++, $fn];
    }

    private function as(string $who): void
    {
        Auth::guard('web')->setUser($this->u[$who]);
    }

    private function d(CarbonImmutable $base, int $days): CarbonImmutable
    {
        return $base->addDays($days);
    }

    private function svc(string $class): object
    {
        return app($class);
    }

    // ---------------------------------------------------------------- opening stock

    private function openingStock(): void
    {
        $date = $this->start->subDays(5);
        $this->on($date, 9, function () {
            $this->as('operations');
            $loc = InventoryLocation::default();
            $inv = $this->svc(Services\InventoryService::class);
            DB::transaction(function () use ($loc, $inv) {
                foreach (Product::all() as $p) {
                    $qty = $p->is_serialized ? ((float) $p->purchase_price > 3000000 ? 3 : 6) : ($p->unit === 'Unit' || $p->unit === 'Set' ? 25 : 600);
                    $source = new StockMovement();
                    $source->id = (string) Str::ulid();
                    // Opening balance valued at list cost.
                    $p->average_cost = $p->purchase_price;
                    $p->save();
                    $inv->adjust($p, $loc, number_format($qty, 2, '.', ''), $source, 'Opening balance (demo migration)');
                    if ($p->is_serialized) {
                        for ($i = 1; $i <= $qty; $i++) {
                            EquipmentSerial::create([
                                'product_id' => $p->id, 'serial_number' => $p->model.'-OB'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                                'location_id' => $loc->id, 'status' => 'in_stock',
                            ]);
                        }
                    }
                }
            });
        });
    }

    // ---------------------------------------------------------------- catalogue themes

    private function themeItems(int $idx): array
    {
        $themes = [
            ['products' => ['PMN-1001', 'PMN-1006', 'PMN-1007', 'PMN-1004'], 'consumable' => 'CON-6001', 'service' => 'SRV-7001', 'training' => 'SRV-7008'],
            ['products' => ['DGN-2001', 'DGN-2008', 'DGN-2006', 'DGN-2007'], 'consumable' => 'CON-6002', 'service' => 'SRV-7010', 'training' => 'SRV-7008'],
            ['products' => ['LAB-3002', 'LAB-3003', 'LAB-3004', 'LAB-3007'], 'consumable' => 'CON-6005', 'service' => 'SRV-7003', 'training' => 'SRV-7009'],
            ['products' => ['SRG-4001', 'SRG-4005', 'SRG-4007', 'SRG-4002'], 'consumable' => 'CON-6007', 'service' => 'SRV-7004', 'training' => 'SRV-7008'],
            ['products' => ['FUR-5001', 'FUR-5002', 'FUR-5004', 'FUR-5006'], 'consumable' => null, 'service' => 'SRV-7005', 'training' => null],
            ['products' => ['PMN-1002', 'PMN-1005', 'PMN-1008'], 'consumable' => 'CON-6006', 'service' => 'SRV-7001', 'training' => 'SRV-7008'],
            ['products' => ['DGN-2002', 'LAB-3001', 'DGN-2005'], 'consumable' => 'CON-6008', 'service' => 'SRV-7002', 'training' => 'SRV-7009'],
        ];
        $t = $themes[$idx % count($themes)];
        $products = Product::whereIn('sku', $t['products'])->get()->keyBy('sku');
        $items = [];
        $pick = array_slice($t['products'], 0, 2 + ($idx % 2));
        foreach ($pick as $k => $sku) {
            $p = $products[$sku];
            $qty = (float) $p->selling_price > 2500000 ? 1 : (($idx + $k) % 3) + 2;
            $items[] = ['item_type' => 'product', 'product_id' => $p->id, 'quantity' => $qty, 'discount_percent' => $k === 0 && $idx % 4 === 0 ? 5 : 0];
        }
        if ($t['consumable'] && $idx % 3 !== 2) {
            $items[] = ['item_type' => 'product', 'product_id' => Product::where('sku', $t['consumable'])->value('id'), 'quantity' => 20 + ($idx % 5) * 10];
        }
        $items[] = ['item_type' => 'service', 'service_id' => Service::where('code', $t['service'])->value('id'), 'quantity' => 1];
        if ($t['training'] && $idx % 2 === 0) {
            $items[] = ['item_type' => 'service', 'service_id' => Service::where('code', $t['training'])->value('id'), 'quantity' => 1 + ($idx % 2)];
        }

        return $items;
    }

    // ---------------------------------------------------------------- quotations → orders → cash

    private function planQuotations(): void
    {
        // index => fate. Stages: pending, confirmed, processing, partial, install_pending, delivered, invoiced, part_paid, paid, completed
        $fates = [
            0 => ['won', 'completed', 'install' => true, 'purchase' => true, 'pay' => [[75, 0.5], [110, 1]]],
            1 => ['won', 'completed', 'purchase' => true, 'pay' => [[70, 0.4], [95, 1]]],
            2 => ['rejected'],
            3 => ['won', 'completed', 'split' => true, 'purchase' => true, 'pay' => [[68, 1], [100, 1]]],
            4 => ['won', 'paid', 'purchase' => true, 'pay' => [[60, 0.6], [88, 1]]],
            5 => ['expired'],
            6 => ['won', 'completed', 'install' => true, 'purchase' => true, 'pay' => [[72, 0.5], [104, 1]]],
            7 => ['won', 'paid', 'split' => true, 'purchase' => true, 'pay' => [[70, 1], [92, 1]]],
            8 => ['rejected'],
            9 => ['won', 'part_paid', 'revise' => 'return', 'purchase' => true, 'pay' => [[80, 0.3], [110, 0.4]]],
            10 => ['won', 'paid', 'purchase' => true, 'pay' => [[66, 0.5], [90, 1]]],
            11 => ['won', 'completed', 'install' => true, 'purchase' => true, 'pay' => [[60, 1]]],
            12 => ['cancelled'],
            13 => ['won', 'invoiced', 'pay' => [[75, 0.3]]],
            14 => ['won', 'part_paid', 'revise' => 'revision', 'pay' => [[70, 0.5]]],
            15 => ['rejected'],
            16 => ['won', 'paid', 'pay' => [[55, 0.5], [75, 1]]],
            17 => ['won', 'invoiced'],
            18 => ['won', 'partial', 'split' => true, 'pay' => [[60, 0.5]]],
            19 => ['won', 'install_pending', 'install' => true],
            20 => ['expired'],
            21 => ['won', 'processing'],
            22 => ['won', 'confirmed'],
            23 => ['won', 'pending'],
            24 => ['evaluation'],
            25 => ['rejected'],
            26 => ['evaluation'],
            27 => ['pending_approval'],
            28 => ['draft'],
            29 => ['submitted'],
        ];
        $withTender = [0, 2, 6, 11, 14, 15, 19, 22, 26, 29];
        $customers = Customer::orderBy('code')->get()->values();

        foreach ($fates as $i => $fate) {
            $qd = $this->d($this->start, $i * 11);
            $customer = $customers[($i * 7) % 15]; // government institutions first 15
            $sales = $i % 3 === 1 ? 'sales2' : 'sales';
            $key = "q{$i}";

            if (in_array($i, $withTender, true)) {
                $this->on($this->d($qd, -12), 10, function () use ($key, $customer, $sales, $qd, $i) {
                    $this->as($sales);
                    $titles = ['Supply of Patient Monitoring Equipment for ICU', 'Supply of Cardiac Diagnostic Equipment', 'Supply of Laboratory Analysers and Accessories',
                        'Supply, Installation & Commissioning of Theatre Equipment', 'Supply of Hospital Beds and Ward Furniture', 'Supply of Critical Care Equipment',
                        'Supply of Imaging and Laboratory Systems'];
                    $t = $this->svc(Services\TenderService::class)->create([
                        'reference_no' => strtoupper(substr(preg_replace('/[^A-Za-z]/', '', $customer->name), 0, 4)).'/PROC/'.$qd->format('Y').'/'.str_pad((string) (40 + $i * 3), 3, '0', STR_PAD_LEFT),
                        'customer_id' => $customer->id, 'title' => $titles[$i % 7],
                        'description' => 'National competitive bidding. Bids to be submitted in sealed envelopes with bid security. Fictional demo tender.',
                        'deadline' => $this->d($qd, 7)->setTime(14, 0)->utc(), 'opening_date' => $this->d($qd, 7)->setTime(14, 30)->utc(),
                        'submission_date' => $this->d($qd, 6)->toDateString(),
                        'estimated_value' => 1500000 * (($i % 5) + 2), 'bid_security_amount' => 50000,
                        'salesperson_id' => $this->u[$sales]->id,
                    ]);
                    $this->svc(Services\TenderService::class)->changeStatus($t, TenderStatus::Preparing, 'Bid documents purchased');
                    $this->state[$key]['tender'] = $t->id;
                });
            }

            // Create quotation
            $this->on($qd, 9, function () use ($key, $customer, $sales, $qd, $i, $fate) {
                $this->as($sales);
                $q = $this->svc(Services\QuotationService::class)->create([
                    'customer_id' => $customer->id,
                    'tender_id' => $this->state[$key]['tender'] ?? null,
                    'contact_id' => $customer->contacts()->where('is_primary', true)->value('id'),
                    'quotation_date' => $qd->toDateString(),
                    'submission_deadline' => isset($this->state[$key]['tender']) ? $this->d($qd, 7)->setTime(14, 0)->utc() : $this->d($qd, 10)->setTime(12, 0)->utc(),
                    'expiry_date' => $this->d($qd, in_array($fate[0], ['expired'], true) ? 30 : 90)->toDateString(),
                    'salesperson_id' => $this->u[$sales]->id,
                    'discount_percent' => $i % 6 === 3 ? 2.5 : 0,
                    'internal_notes' => $i % 4 === 0 ? 'Competitor pricing expected to be aggressive; margin kept above 25%.' : null,
                    'items' => $this->themeItems($i),
                ]);
                $this->state[$key]['q'] = $q->id;
            });

            if ($fate[0] === 'draft') {
                continue;
            }
            $this->on($qd, 11, function () use ($key, $sales) {
                $this->as($sales);
                $this->svc(Services\QuotationService::class)->requestApproval(Quotation::findOrFail($this->state[$key]['q']));
            });
            if ($fate[0] === 'pending_approval') {
                continue;
            }

            if (($fate['revise'] ?? null) === 'return') {
                $this->on($this->d($qd, 1), 10, function () use ($key) {
                    $this->as('manager');
                    $this->svc(Services\QuotationService::class)->returnToDraft(Quotation::findOrFail($this->state[$key]['q']), 'Please revise the discount – customer budget ceiling advised.');
                });
                $this->on($this->d($qd, 2), 9, function () use ($key, $sales) {
                    $this->as($sales);
                    $svc = $this->svc(Services\QuotationService::class);
                    $q = Quotation::findOrFail($this->state[$key]['q']);
                    $svc->update($q, ['discount_percent' => 4]);
                    $svc->requestApproval($q->fresh());
                });
            }

            $this->on($this->d($qd, ($fate['revise'] ?? null) === 'return' ? 3 : 1), 10, function () use ($key) {
                $this->as('manager');
                $this->svc(Services\QuotationService::class)->approveAndSubmit(Quotation::findOrFail($this->state[$key]['q']), 'Pricing approved.');
            });

            if (($fate['revise'] ?? null) === 'revision') {
                $this->on($this->d($qd, 5), 15, function () use ($key, $sales) {
                    $this->as($sales);
                    $svc = $this->svc(Services\QuotationService::class);
                    $q = $svc->createRevision(Quotation::findOrFail($this->state[$key]['q']), 'Customer requested revised quantities after technical evaluation');
                    $items = $q->load('items')->items->map(fn ($it) => [
                        'item_type' => $it->item_type, 'product_id' => $it->product_id, 'service_id' => $it->service_id,
                        'quantity' => $it->item_type === 'product' && (float) $it->unit_price > 100000 ? (float) $it->quantity + 1 : (float) $it->quantity,
                        'unit_price' => $it->unit_price, 'discount_percent' => $it->discount_percent,
                    ])->all();
                    $svc->update($q, ['items' => $items]);
                    $svc->requestApproval($q->fresh());
                });
                $this->on($this->d($qd, 6), 10, function () use ($key) {
                    $this->as('manager');
                    $this->svc(Services\QuotationService::class)->approveAndSubmit(Quotation::findOrFail($this->state[$key]['q']), 'Revision approved.');
                });
            }

            if (in_array($fate[0], ['submitted', 'expired'], true)) {
                continue;
            }
            $this->on($this->d($qd, 8), 11, function () use ($key, $sales) {
                $this->as($sales);
                $this->svc(Services\QuotationService::class)->markUnderEvaluation(Quotation::findOrFail($this->state[$key]['q']));
            });
            if ($fate[0] === 'evaluation') {
                continue;
            }

            if ($fate[0] === 'rejected') {
                $this->on($this->d($qd, 16), 14, function () use ($key, $sales) {
                    $this->as($sales);
                    $q = $this->svc(Services\QuotationService::class)->markRejected(Quotation::findOrFail($this->state[$key]['q']), 'Award made to a lower-priced bidder.');
                    if ($q->tender_id) {
                        $tender = Tender::findOrFail($q->tender_id);
                        if ($tender->status === TenderStatus::Submitted) {
                            $this->svc(Services\TenderService::class)->changeStatus($tender, TenderStatus::UnderEvaluation, 'Technical evaluation');
                        }
                        $this->svc(Services\TenderService::class)->changeStatus($tender->fresh(), TenderStatus::Lost, 'Lost on price; bid ranked second.');
                    }
                });
                continue;
            }
            if ($fate[0] === 'cancelled') {
                $this->on($this->d($qd, 12), 10, function () use ($key, $sales) {
                    $this->as($sales);
                    $this->svc(Services\QuotationService::class)->cancel(Quotation::findOrFail($this->state[$key]['q']), 'Institution withdrew the requirement due to budget reallocation.');
                });
                continue;
            }

            // ---- WON
            $this->on($this->d($qd, 15), 15, function () use ($key) {
                $this->as('manager');
                $this->svc(Services\QuotationService::class)->markApproved(Quotation::findOrFail($this->state[$key]['q']), 'Letter of award received.');
            });
            $this->on($this->d($qd, 18), 10, function () use ($key, $sales, $qd, $customer, $i) {
                $this->as($sales);
                $po = $this->svc(Services\QuotationService::class)->convertToPurchaseOrder(Quotation::findOrFail($this->state[$key]['q']), [
                    'customer_po_number' => strtoupper(substr(preg_replace('/[^A-Za-z]/', '', $customer->name), 0, 3)).'/PO/'.$qd->format('y').'/'.str_pad((string) (100 + $i * 7), 4, '0', STR_PAD_LEFT),
                    'po_date' => $this->d($qd, 17)->toDateString(),
                    'delivery_deadline' => $this->d($qd, 60)->toDateString(),
                ]);
                $this->state[$key]['po'] = $po->id;
            });
            $this->planFulfilment($key, $qd, $fate, $i);
        }
    }

    private function planFulfilment(string $key, CarbonImmutable $qd, array $fate, int $i): void
    {
        $order = ['pending', 'confirmed', 'processing', 'partial', 'install_pending', 'delivered', 'invoiced', 'part_paid', 'paid', 'completed'];
        $stage = array_search($fate[1], $order, true);
        $reach = fn (string $s) => $stage >= array_search($s, $order, true);
        if ($fate[1] === 'pending') {
            return;
        }
        $split = $fate['split'] ?? false;
        $install = $fate['install'] ?? false;

        $this->on($this->d($qd, 19), 9, function () use ($key) {
            $this->as('operations');
            $this->svc(Services\PurchaseOrderService::class)->changeStatus(PurchaseOrder::findOrFail($this->state[$key]['po']), PurchaseOrderStatus::Confirmed, 'PO verified against award letter');
        });

        if ($fate['purchase'] ?? false) {
            $this->planPurchasing($key, $qd, $i);
        }
        if ($fate[1] === 'confirmed') {
            return;
        }

        // Delivery 1 (all lines, or ~60% of each when split)
        $this->on($this->d($qd, 36), 10, function () use ($key, $split, $install, $qd) {
            $this->as('operations');
            $po = PurchaseOrder::with('items')->findOrFail($this->state[$key]['po']);
            $items = $po->items->map(fn ($it) => [
                'purchase_order_item_id' => $it->id,
                'quantity' => $split ? max(1, floor((float) $it->quantity * 0.6)) : (float) $it->quantity,
            ])->all();
            $d = $this->svc(Services\DeliveryService::class)->create($po, [
                'scheduled_date' => $this->d($qd, 38)->toDateString(), 'requires_installation' => $install,
                'recipient_name' => null, 'vehicle_no' => 'WP '.['LH', 'KB', 'PD'][mt_rand(0, 2)].'-'.mt_rand(1000, 9999), 'driver_name' => ['Nuwan', 'Chathura', 'Ajith'][mt_rand(0, 2)].' (Scientific Instruments Logistics)',
                'items' => $items,
            ]);
            $this->state[$key]['d1'] = $d->id;
        });
        if ($fate[1] === 'processing') {
            return;
        }
        $this->planDeliveryCompletion($key, 'd1', $this->d($qd, 38), $install, $reach('completed') || $reach('delivered') && ! $install, $fate[1] === 'install_pending');
        if ($fate[1] === 'install_pending') {
            return;
        }

        if ($split && $fate[1] !== 'partial') {
            $this->on($this->d($qd, 52), 10, function () use ($key, $qd) {
                $this->as('operations');
                $po = PurchaseOrder::with('items')->findOrFail($this->state[$key]['po']);
                $orders = $this->svc(Services\PurchaseOrderService::class);
                $items = $po->items->map(fn ($it) => ['purchase_order_item_id' => $it->id, 'quantity' => (float) $orders->remainingToDeliver($it)])
                    ->filter(fn ($l) => $l['quantity'] > 0)->values()->all();
                $d = $this->svc(Services\DeliveryService::class)->create($po, ['scheduled_date' => $this->d($qd, 54)->toDateString(), 'items' => $items]);
                $this->state[$key]['d2'] = $d->id;
            });
            $this->planDeliveryCompletion($key, 'd2', $this->d($qd, 54), false, true, false);
        }

        if ($reach('partial') && $fate[1] !== 'install_pending') {
            $this->on($this->d($qd, 42), 11, function () use ($key, $qd) {
                $this->invoiceDelivery($key, 'd1', $this->d($qd, 42));
            });
            if ($split && $fate[1] !== 'partial') {
                $this->on($this->d($qd, 57), 11, function () use ($key, $qd) {
                    $this->invoiceDelivery($key, 'd2', $this->d($qd, 57));
                });
            }
        }

        foreach ($fate['pay'] ?? [] as $n => [$day, $fraction]) {
            $this->on($this->d($qd, $day), 14, function () use ($key, $fraction, $n, $i) {
                $this->pay($key, (float) $fraction, $n, $i);
            });
        }

        if ($fate[1] === 'completed') {
            $lastPay = max(array_map(fn ($p) => $p[0], $fate['pay']));
            $this->on($this->d($qd, $lastPay + 2), 10, function () use ($key) {
                $this->as('manager');
                $this->svc(Services\PurchaseOrderService::class)->changeStatus(PurchaseOrder::findOrFail($this->state[$key]['po']), PurchaseOrderStatus::Completed, 'All deliveries completed and payments received');
            });
        }
    }

    private function planDeliveryCompletion(string $key, string $dk, CarbonImmutable $day, bool $install, bool $complete, bool $stopAtInstallPending): void
    {
        $this->on($day, 8, function () use ($key, $dk) {
            $this->as('operations');
            $d = Delivery::with('items.product')->findOrFail($this->state[$key][$dk]);
            $serials = [];
            foreach ($d->items as $item) {
                if ($item->product?->is_serialized) {
                    $serials[] = ['delivery_item_id' => $item->id, 'serial_numbers' => EquipmentSerial::where('product_id', $item->product_id)
                        ->where('location_id', $d->location_id)->where('status', 'in_stock')->orderBy('serial_number')->limit((int) $item->quantity)->pluck('serial_number')->all()];
                }
            }
            $this->svc(Services\DeliveryService::class)->dispatch($d, ['serials' => $serials]);
        });
        $this->on($this->d($day, 1), 11, function () use ($key, $dk) {
            $this->as('operations');
            $this->svc(Services\DeliveryService::class)->confirm(Delivery::findOrFail($this->state[$key][$dk]), [
                'recipient_name' => ['Mr. K. Wijeratne', 'Ms. P. Lakmali', 'Mr. S. Nadarajah', 'Ms. R. Fonseka'][mt_rand(0, 3)],
                'recipient_designation' => 'Stores Officer', 'notes' => 'Goods received in good condition.',
            ]);
        });
        if ($install) {
            $this->on($this->d($day, 2), 9, function () use ($key, $dk) {
                $this->as('operations');
                $this->state[$key][$dk.'_inst'] = $this->svc(Services\DeliveryService::class)->scheduleInstallation(Delivery::findOrFail($this->state[$key][$dk]), [
                    'scheduled_date' => now(self::TZ)->addDays(3)->toDateString(), 'technician' => 'Eng. Hiran Mendis', 'notes' => 'Site readiness confirmed by hospital engineering unit.',
                ])->id;
            });
            if ($stopAtInstallPending) {
                return;
            }
            $this->on($this->d($day, 5), 16, function () use ($key, $dk) {
                $this->as('operations');
                $d = Delivery::findOrFail($this->state[$key][$dk]);
                $this->svc(Services\DeliveryService::class)->completeInstallation($d, $d->installations()->firstOrFail(), [
                    'customer_signoff_name' => 'Dr. (Ms.) A. Gunasekara – Consultant In-charge', 'notes' => 'Installed, commissioned and user training delivered to 8 staff.',
                ]);
            });
        }
        if ($complete) {
            $this->on($this->d($day, $install ? 6 : 3), 10, function () use ($key, $dk) {
                $this->as('operations');
                $this->svc(Services\DeliveryService::class)->complete(Delivery::findOrFail($this->state[$key][$dk]));
            });
        }
    }

    private function invoiceDelivery(string $key, string $dk, CarbonImmutable $date): void
    {
        $this->as('finance');
        $svc = $this->svc(Services\InvoiceService::class);
        $inv = $svc->createFromPurchaseOrder(PurchaseOrder::findOrFail($this->state[$key]['po']), [
            'delivery_id' => $this->state[$key][$dk], 'invoice_date' => $date->toDateString(),
        ]);
        $svc->issue($inv);
        $this->state[$key]['invoices'][] = $inv->id;
    }

    private function pay(string $key, float $fraction, int $n, int $i): void
    {
        $this->as('finance');
        $invoices = Invoice::whereIn('id', $this->state[$key]['invoices'] ?? [])->whereIn('status', ['issued', 'partially_paid', 'overdue'])->orderBy('invoice_date')->get();
        if ($invoices->isEmpty()) {
            return;
        }
        $outstanding = Money::add('0', ...$invoices->map(fn ($x) => $x->outstanding())->all());
        $amount = $fraction >= 1 ? $outstanding : Money::round(bcmul($outstanding, (string) $fraction, 4));
        $remaining = $amount;
        $alloc = [];
        foreach ($invoices as $inv) {
            if (Money::cmp($remaining, '0') <= 0) {
                break;
            }
            $take = Money::min($inv->outstanding(), $remaining);
            $alloc[] = ['invoice_id' => $inv->id, 'amount' => $take];
            $remaining = Money::sub($remaining, $take);
        }
        $method = [PaymentMethod::BankTransfer, PaymentMethod::Cheque][($i + $n) % 2];
        $this->svc(Services\PaymentService::class)->record([
            'customer_id' => $invoices->first()->customer_id, 'payment_date' => now(self::TZ)->toDateString(), 'method' => $method->value,
            'amount' => $amount, 'bank_reference' => ($method === PaymentMethod::Cheque ? 'CHQ-' : 'TT-').now()->format('ymd').'-'.str_pad((string) ($i * 10 + $n), 4, '0', STR_PAD_LEFT),
            'cheque_no' => $method === PaymentMethod::Cheque ? (string) (450000 + $i * 17 + $n) : null,
            'bank_name' => $method === PaymentMethod::Cheque ? 'People\'s State Bank (demo)' : null,
            'notes' => $fraction >= 1 ? 'Final settlement' : 'Part payment per treasury release', 'allocations' => $alloc,
        ]);
    }

    private function planPurchasing(string $key, CarbonImmutable $qd, int $i): void
    {
        $this->on($this->d($qd, 20), 10, function () use ($key, $qd) {
            $this->as('purchasing');
            $po = PurchaseOrder::with('items')->findOrFail($this->state[$key]['po']);
            $lines = $po->items->where('item_type', 'product')->filter(fn ($it) => (float) $it->unit_price > 20000)->values();
            if ($lines->isEmpty()) {
                return;
            }
            $pr = $this->svc(Services\PurchasingService::class)->createPurchaseRequest([
                'purchase_order_id' => $po->id, 'required_date' => $this->d($qd, 34)->toDateString(), 'notes' => "Back-to-back purchase for {$po->number}",
                'items' => $lines->map(fn ($it) => ['product_id' => $it->product_id, 'quantity' => (float) $it->quantity])->all(),
            ]);
            $this->state[$key]['pr'] = $pr->id;
        });
        $this->on($this->d($qd, 22), 11, function () use ($key, $qd, $i) {
            if (! isset($this->state[$key]['pr'])) {
                return;
            }
            $this->as('purchasing');
            $pr = \App\Models\PurchaseRequest::with('items.product')->findOrFail($this->state[$key]['pr']);
            $brand = $pr->items->first()->product->brand;
            $primary = Supplier::where('name', 'like', $brand.'%')->first() ?? Supplier::where('code', 'SUP-009')->first();
            $alt = Supplier::where('code', 'SUP-009')->first()->id === $primary->id ? Supplier::where('code', 'SUP-010')->first() : Supplier::where('code', 'SUP-009')->first();
            foreach ([[$primary, '1.00', 30], [$alt, '1.06', 21]] as $n => [$sup, $factor, $lead]) {
                $sq = $this->svc(Services\PurchasingService::class)->createSupplierQuotation([
                    'supplier_id' => $sup->id, 'purchase_request_id' => $pr->id, 'supplier_reference' => 'Q-'.$qd->format('ymd').'-'.($i * 2 + $n),
                    'quotation_date' => now(self::TZ)->toDateString(), 'valid_until' => now(self::TZ)->addDays(30)->toDateString(), 'lead_time_days' => $lead,
                    'items' => $pr->items->map(fn ($it) => [
                        'product_id' => $it->product_id, 'quantity' => (float) $it->quantity,
                        'unit_price' => Money::round(bcmul((string) $it->product->purchase_price, $factor, 4)), 'tax_rate' => 0,
                    ])->all(),
                ]);
                $this->state[$key]['sq'][$n] = $sq->id;
            }
        });
        $this->on($this->d($qd, 23), 10, function () use ($key, $qd) {
            if (! isset($this->state[$key]['sq'])) {
                return;
            }
            $this->as('purchasing');
            $svc = $this->svc(Services\PurchasingService::class);
            $sq = \App\Models\SupplierQuotation::findOrFail($this->state[$key]['sq'][0]);
            $svc->decideSupplierQuotation(\App\Models\SupplierQuotation::findOrFail($this->state[$key]['sq'][1]), 'rejected');
            $spo = $svc->createSupplierPurchaseOrder([
                'supplier_id' => $sq->supplier_id, 'supplier_quotation_id' => $sq->id, 'purchase_order_id' => $this->state[$key]['po'],
                'order_date' => now(self::TZ)->toDateString(), 'expected_date' => $this->d($qd, 33)->toDateString(), 'notes' => 'Ship by air freight. Include certificates of conformity.',
            ]);
            $svc->changeSupplierPOStatus($spo, SupplierPurchaseOrderStatus::Issued);
            $this->state[$key]['spo'] = $spo->id;
        });
        $this->on($this->d($qd, 33), 15, function () use ($key, $qd, $i) {
            if (! isset($this->state[$key]['spo'])) {
                return;
            }
            $this->as('operations');
            $spo = SupplierPurchaseOrder::with('items.product')->findOrFail($this->state[$key]['spo']);
            $this->svc(Services\PurchasingService::class)->receiveGoods($spo, [
                'received_date' => now(self::TZ)->toDateString(), 'supplier_delivery_ref' => 'AWB-'.(77100000 + $i * 131),
                'items' => $spo->items->map(fn ($it) => [
                    'supplier_purchase_order_item_id' => $it->id, 'quantity' => (float) $it->quantity,
                    'batch_number' => $it->product->is_serialized ? null : 'B'.$qd->format('ym').'-'.$i,
                    'serial_numbers' => $it->product->is_serialized
                        ? array_map(fn ($n) => $it->product->model.'-'.$qd->format('y').str_pad((string) ($i * 100 + $n), 5, '0', STR_PAD_LEFT), range(1, (int) $it->quantity)) : [],
                ])->all(),
            ]);
        });
        $this->on($this->d($qd, 35), 11, function () use ($key, $qd, $i) {
            if (! isset($this->state[$key]['spo'])) {
                return;
            }
            $this->as('finance');
            $spo = SupplierPurchaseOrder::findOrFail($this->state[$key]['spo']);
            $si = $this->svc(Services\PurchasingService::class)->createSupplierInvoice([
                'supplier_id' => $spo->supplier_id, 'supplier_purchase_order_id' => $spo->id, 'supplier_invoice_number' => 'SI-'.$qd->format('y').'-'.(5000 + $i * 9),
                'invoice_date' => now(self::TZ)->toDateString(), 'due_date' => now(self::TZ)->addDays(45)->toDateString(),
                'subtotal' => (string) $spo->subtotal, 'tax_total' => (string) $spo->tax_total,
            ]);
            $this->state[$key]['si'] = $si->id;
        });
        $this->on($this->d($qd, 70), 11, function () use ($key, $i) {
            if (! isset($this->state[$key]['si'])) {
                return;
            }
            $this->as('finance');
            $si = SupplierInvoice::findOrFail($this->state[$key]['si']);
            $this->svc(Services\PurchasingService::class)->recordSupplierPayment($si, [
                'payment_date' => now(self::TZ)->toDateString(), 'method' => 'bank_transfer', 'amount' => $si->outstanding(), 'reference' => 'OUT-TT-'.(9100 + $i),
            ]);
        });
    }

    // ---------------------------------------------------------------- other records

    private function planStandaloneTenders(): void
    {
        $customers = Customer::orderBy('code')->get()->values();
        $defs = [
            [-120, 'Supply of Neonatal Care Equipment', 'lost', 4200000],
            [-75, 'Supply of Dialysis Unit Furniture', 'cancelled', 2800000],
            [-8, 'Supply of Digital Radiography System', 'preparing', 16500000],
            [-4, 'Annual Maintenance of Biomedical Equipment', 'identified', 6200000],
            [-2, 'Supply of Laboratory Information Analysers', 'identified', 9800000],
        ];
        foreach ($defs as $n => [$offset, $title, $status, $value]) {
            $created = $this->today->addDays($offset);
            $this->on($created, 13, function () use ($n, $title, $status, $value, $customers, $created) {
                $this->as('sales');
                $svc = $this->svc(Services\TenderService::class);
                $c = $customers[($n * 4 + 2) % 15];
                $t = $svc->create([
                    'reference_no' => 'RMSD/T/'.$created->format('Y').'/'.(210 + $n * 11), 'customer_id' => $c->id, 'title' => $title,
                    'description' => 'Fictional demo tender for pipeline illustration.',
                    'deadline' => $created->addDays($status === 'identified' || $status === 'preparing' ? 6 + $n * 4 : 21)->setTime(14, 0)->utc(),
                    'estimated_value' => $value, 'bid_security_amount' => round($value * 0.01, 2), 'salesperson_id' => $this->u['sales']->id,
                ]);
                if ($status === 'preparing') {
                    $svc->changeStatus($t, TenderStatus::Preparing, 'Specifications under review with principal');
                } elseif ($status === 'cancelled') {
                    $svc->changeStatus($t, TenderStatus::Cancelled, 'Tender cancelled by the procuring entity.');
                } elseif ($status === 'lost') {
                    $svc->changeStatus($t, TenderStatus::Preparing, 'Bid prepared');
                    $svc->changeStatus($t->fresh(), TenderStatus::Submitted, 'Submitted');
                    $svc->changeStatus($t->fresh(), TenderStatus::Lost, 'Non-responsive on a technical clause.');
                }
            });
        }
    }

    private function planDirectPurchaseOrders(): void
    {
        $plans = [
            ['offset' => -150, 'customer' => 15, 'pay' => [[40, 0.5], [70, 1]]],
            ['offset' => -12, 'customer' => 16, 'pay' => []],
            ['offset' => -200, 'customer' => 17, 'pay' => [[30, 1]]],
            ['offset' => -90, 'customer' => 18, 'pay' => [[35, 0.5], [60, 1]]],
        ];
        foreach ($plans as $n => $p) {
            $day = $this->today->addDays($p['offset']);
            $key = "direct{$n}";
            $this->on($day, 10, function () use ($key, $p, $day, $n) {
                $this->as('sales2');
                $c = Customer::orderBy('code')->get()->values()[$p['customer']];
                $skus = [['CON-6001', 'CON-6002', 'CON-6003', 'FUR-5006'], ['CON-6004', 'CON-6009', 'PMN-1004'], ['FUR-5003', 'FUR-5005', 'CON-6010'], ['DGN-2007', 'CON-6008', 'LAB-3008']][$n];
                $po = $this->svc(Services\PurchaseOrderService::class)->create([
                    'customer_po_number' => 'PVT-'.$day->format('ymd').'-'.(31 + $n), 'customer_id' => $c->id, 'po_date' => $day->toDateString(),
                    'delivery_deadline' => $day->addDays(14)->toDateString(), 'payment_terms_days' => 30, 'delivery_address' => $c->delivery_address,
                    'notes' => 'Direct order (no quotation) – urgent consumables.',
                    'items' => Product::whereIn('sku', $skus)->get()->map(fn ($pr) => ['item_type' => 'product', 'product_id' => $pr->id, 'quantity' => in_array($pr->unit, ['Unit', 'Set'], true) ? 4 : 60])->all(),
                ]);
                $this->state[$key]['po'] = $po->id;
                $this->as('operations');
                $this->svc(Services\PurchaseOrderService::class)->changeStatus($po, PurchaseOrderStatus::Confirmed);
            });
            $this->on($day->addDays(3), 9, function () use ($key) {
                $this->as('operations');
                $po = PurchaseOrder::with('items')->findOrFail($this->state[$key]['po']);
                $d = $this->svc(Services\DeliveryService::class)->create($po, ['items' => $po->items->map(fn ($it) => ['purchase_order_item_id' => $it->id, 'quantity' => (float) $it->quantity])->all()]);
                $this->state[$key]['d1'] = $d->id;
            });
            $this->planDeliveryCompletion($key, 'd1', $day->addDays(4), false, true, false);
            $this->on($day->addDays(6), 11, function () use ($key, $day) {
                $this->invoiceDelivery($key, 'd1', $day->addDays(6));
            });
            foreach ($p['pay'] as $k => [$d, $f]) {
                $this->on($day->addDays($d), 14, fn () => $this->pay($key, (float) $f, $k, 90 + $n));
            }
        }
    }

    /** Stock replenishment supplier POs in various states. */
    private function planReplenishment(): void
    {
        $defs = [
            [-30, 'SUP-009', ['CON-6002' => 400, 'CON-6004' => 1000, 'CON-6009' => 300], 'partial'],
            [-12, 'SUP-006', ['FUR-5002' => 10, 'FUR-5004' => 20], 'issued'],
            [-3, 'SUP-004', ['CON-6005' => 12, 'LAB-3008' => 6], 'draft'],
            [-160, 'SUP-010', ['LAB-3008' => 10, 'CON-6005' => 8], 'received'],
            [-100, 'SUP-012', ['LAB-3007' => 2], 'received'],
            [-20, 'SUP-008', ['CON-6004' => 800, 'CON-6006' => 60], 'cancelled'],
        ];
        foreach ($defs as $n => [$offset, $supplier, $lines, $status]) {
            $day = $this->today->addDays($offset);
            $this->on($day, 10, function () use ($supplier, $lines, $status, $day, $n) {
                $this->as('purchasing');
                $svc = $this->svc(Services\PurchasingService::class);
                $products = Product::whereIn('sku', array_keys($lines))->get();
                $spo = $svc->createSupplierPurchaseOrder([
                    'supplier_id' => Supplier::where('code', $supplier)->value('id'), 'order_date' => $day->toDateString(),
                    'expected_date' => $day->addDays(14)->toDateString(), 'notes' => 'Stock replenishment – below minimum level.',
                    'items' => $products->map(fn ($p) => ['product_id' => $p->id, 'quantity' => $lines[$p->sku], 'unit_cost' => (string) $p->purchase_price, 'tax_rate' => 0])->all(),
                ]);
                if ($status === 'cancelled') {
                    $svc->changeSupplierPOStatus($spo, SupplierPurchaseOrderStatus::Cancelled);
                } elseif ($status !== 'draft') {
                    $svc->changeSupplierPOStatus($spo, SupplierPurchaseOrderStatus::Issued);
                }
                $this->state["rep{$n}"] = $spo->id;
            });
            if (in_array($status, ['partial', 'received'], true)) {
                $this->on($day->addDays(9), 15, function () use ($n, $status) {
                    $this->as('operations');
                    $spo = SupplierPurchaseOrder::with('items.product')->findOrFail($this->state["rep{$n}"]);
                    $this->svc(Services\PurchasingService::class)->receiveGoods($spo, [
                        'supplier_delivery_ref' => 'DO-'.(55821 + $n),
                        'items' => $spo->items->map(function ($it) use ($status, $n) {
                            $qty = $status === 'partial' ? floor((float) $it->quantity / 2) : (float) $it->quantity;

                            return [
                                'supplier_purchase_order_item_id' => $it->id, 'quantity' => $qty,
                                'batch_number' => $it->product->is_serialized ? null : 'LOT-'.now()->format('ym').chr(65 + $n),
                                'serial_numbers' => $it->product->is_serialized
                                    ? array_map(fn ($k) => $it->product->model.'-R'.$n.str_pad((string) $k, 4, '0', STR_PAD_LEFT), range(1, (int) $qty)) : [],
                            ];
                        })->all(),
                    ]);
                    if ($status === 'received') {
                        $this->as('purchasing');
                        $this->svc(Services\PurchasingService::class)->changeSupplierPOStatus($spo->fresh(), SupplierPurchaseOrderStatus::Closed);
                    }
                });
            }
        }
    }
}
