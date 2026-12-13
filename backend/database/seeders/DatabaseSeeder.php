<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    /**
     * Full demo environment: foundation data, master data and ~11 months of workflow history.
     * Run with: php artisan migrate:fresh --seed
     *
     * The demo accounts share a published password, so seeding is refused in production
     * unless DEMO_SEED_ALLOWED=true is set deliberately (e.g. for a hosted, isolated demo).
     */
    public function run(): void
    {
        if (app()->environment('production') && ! filter_var(env('DEMO_SEED_ALLOWED', false), FILTER_VALIDATE_BOOL)) {
            throw new RuntimeException('Refusing to seed demo users with a published password in production. Set DEMO_SEED_ALLOWED=true to override.');
        }

        $this->call([
            FoundationSeeder::class,
            MasterDataSeeder::class,
            DemoTransactionSeeder::class,
        ]);
    }
}
