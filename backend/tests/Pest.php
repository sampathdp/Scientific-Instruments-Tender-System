<?php

use App\Models\InventoryLocation;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\InventoryService;
use Database\Seeders\FoundationSeeder;
use Database\Seeders\MasterDataSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/*
| Feature tests run against the MySQL/MariaDB test database (phpunit.xml: medicore_test).
| Each test starts from roles, permissions, demo users, tax rates, sequences, locations and
| the master data catalogue (customers, suppliers, products, services).
*/
pest()->extend(Tests\TestCase::class)
    ->use(RefreshDatabase::class)
    ->beforeEach(function () {
        $this->seed([FoundationSeeder::class, MasterDataSeeder::class]);
        FoundationSeeder::demoUsers();
    })
    ->in('Feature');

/** Authenticate as one of the seeded demo accounts by its email prefix (admin, sales, finance, ...). */
function actingAsDemo(string $who): User
{
    $user = User::query()->where('email', $who.'@medicore.demo')->firstOrFail();
    // Switching users mid-test: drop the previous session so AuthenticateSession does not reject the new user.
    test()->flushSession();
    app('auth')->forgetGuards();
    test()->actingAs($user, 'web');

    return $user;
}

/** Post an opening stock balance for a product at the default location. */
function stockUp(Product $product, string $quantity): void
{
    DB::transaction(function () use ($product, $quantity) {
        $product->average_cost = $product->purchase_price;
        $product->save();
        $source = new StockMovement();
        $source->id = (string) Str::ulid();
        app(InventoryService::class)->adjust($product, InventoryLocation::default(), $quantity, $source, 'Test opening balance');
    });
}

/** A non-serialised, VAT-able product, so tests can deliver without serial numbers. */
function plainProduct(): Product
{
    return Product::query()->where('is_serialized', false)->where('is_active', true)->orderBy('sku')->firstOrFail();
}
