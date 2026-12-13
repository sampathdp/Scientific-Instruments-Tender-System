<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\CompanySetting;
use App\Models\InventoryLocation;
use App\Models\Product;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * The only code path that changes stock quantities.
 * Every change writes an immutable stock_movements ledger row; the stock_levels row is
 * locked FOR UPDATE while it changes. A unique (source_type, source_id, product_id) index
 * makes posting the same source line twice impossible.
 * Must be called inside a DB transaction.
 */
class InventoryService
{
    public function receive(Product $product, InventoryLocation $location, string $quantity, string $unitCost, Model $source, ?string $reference = null, ?string $batch = null, ?string $notes = null): StockMovement
    {
        $this->assertPositive($quantity);
        $level = $this->lockLevel($product, $location);
        $productTotal = $this->totalOnHand($product);

        // Weighted average cost across all locations.
        $currentValue = Money::mul($productTotal, (string) $product->average_cost);
        $incomingValue = Money::mul($quantity, $unitCost);
        $newQty = Money::add($productTotal, $quantity);
        if (Money::cmp($newQty, '0') > 0) {
            $product->average_cost = Money::round(bcdiv(bcadd($currentValue, $incomingValue, 4), $newQty, 6));
            $product->save();
        }

        return $this->move($level, $product, $location, 'receipt', $quantity, $unitCost, $source, $reference, $batch, $notes);
    }

    public function issue(Product $product, InventoryLocation $location, string $quantity, Model $source, ?string $reference = null, ?string $notes = null, string $type = 'issue'): StockMovement
    {
        $this->assertPositive($quantity);
        $level = $this->lockLevel($product, $location);
        $available = Money::sub((string) $level->quantity, $quantity);
        if (Money::cmp($available, '0') < 0 && ! CompanySetting::current()->allow_negative_stock) {
            throw new BusinessRuleException(sprintf(
                'Insufficient stock for %s at %s: available %s, required %s.',
                $product->sku, $location->name, $level->quantity, $quantity
            ));
        }

        return $this->move($level, $product, $location, $type, bcmul($quantity, '-1', 2), $product->effectiveCost(), $source, $reference, null, $notes);
    }

    /** Returns previously issued stock (e.g. items refused on delivery). Does not change average cost. */
    public function restock(Product $product, InventoryLocation $location, string $quantity, Model $source, ?string $reference = null, ?string $notes = null): StockMovement
    {
        $this->assertPositive($quantity);
        $level = $this->lockLevel($product, $location);

        return $this->move($level, $product, $location, 'return', $quantity, $product->effectiveCost(), $source, $reference, null, $notes);
    }

    /** Signed adjustment (stock count correction). */
    public function adjust(Product $product, InventoryLocation $location, string $signedQuantity, Model $source, string $reason): StockMovement
    {
        if (Money::cmp($signedQuantity, '0') < 0) {
            return $this->issue($product, $location, ltrim($signedQuantity, '-'), $source, null, $reason, 'adjustment_out');
        }
        $this->assertPositive($signedQuantity);
        $level = $this->lockLevel($product, $location);

        return $this->move($level, $product, $location, 'adjustment_in', $signedQuantity, $product->effectiveCost(), $source, null, null, $reason);
    }

    public function changeAllocated(Product $product, InventoryLocation $location, string $delta): void
    {
        $level = $this->lockLevel($product, $location);
        $new = Money::add((string) $level->allocated_quantity, $delta);
        $level->allocated_quantity = Money::max($new, '0');
        $level->save();
    }

    public function available(Product $product, InventoryLocation $location): string
    {
        $level = StockLevel::query()->where('product_id', $product->id)->where('location_id', $location->id)->first();

        return $level ? Money::sub((string) $level->quantity, (string) $level->allocated_quantity) : '0.00';
    }

    private function move(StockLevel $level, Product $product, InventoryLocation $location, string $type, string $signedQty, string $unitCost, Model $source, ?string $reference, ?string $batch, ?string $notes): StockMovement
    {
        $level->quantity = Money::add((string) $level->quantity, $signedQty);
        $level->save();

        try {
            return StockMovement::create([
                'product_id' => $product->id,
                'location_id' => $location->id,
                'type' => $type,
                'quantity' => $signedQty,
                'unit_cost' => $unitCost,
                'balance_after' => $level->quantity,
                'source_type' => $source->getMorphClass(),
                'source_id' => $source->getKey(),
                'reference' => $reference,
                'batch_number' => $batch,
                'notes' => $notes,
                'created_by' => Auth::id(),
                'moved_at' => now(),
            ]);
        } catch (QueryException $e) {
            if (str_contains($e->getMessage(), 'Duplicate')) {
                throw new BusinessRuleException('This stock transaction has already been posted.');
            }
            throw $e;
        }
    }

    private function lockLevel(Product $product, InventoryLocation $location): StockLevel
    {
        StockLevel::query()->insertOrIgnore([
            'product_id' => $product->id, 'location_id' => $location->id,
            'quantity' => 0, 'allocated_quantity' => 0, 'created_at' => now(), 'updated_at' => now(),
        ]);

        return StockLevel::query()
            ->where('product_id', $product->id)->where('location_id', $location->id)
            ->lockForUpdate()->firstOrFail();
    }

    private function totalOnHand(Product $product): string
    {
        return Money::of((string) StockLevel::query()->where('product_id', $product->id)->sum('quantity'));
    }

    private function assertPositive(string $qty): void
    {
        if (Money::cmp($qty, '0') <= 0) {
            throw new BusinessRuleException('Quantity must be greater than zero.');
        }
    }

    public function ensureInTransaction(): void
    {
        if (DB::transactionLevel() === 0) {
            throw new \LogicException('Inventory changes must run inside a database transaction.');
        }
    }
}
