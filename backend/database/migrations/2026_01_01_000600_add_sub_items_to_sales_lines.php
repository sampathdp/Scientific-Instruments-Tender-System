<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Sub-items: a line may have child lines (one level). The parent's pricing_mode decides how it is priced:
 *  - own:       parent carries the price, children are "included" (price 0)
 *  - itemized:  children carry the prices, parent is a heading (price 0)
 * Also widens description so product descriptions can be multi-line.
 */
return new class extends Migration
{
    private array $tables = ['quotation_items', 'purchase_order_items'];

    public function up(): void
    {
        foreach ($this->tables as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->ulid('parent_id')->nullable()->after('id')->index();
                $table->string('pricing_mode', 10)->default('own');
                $table->text('description')->change();
            });
        }
        Schema::table('invoice_items', function (Blueprint $table) {
            $table->text('description')->change();
        });
    }

    public function down(): void
    {
        foreach ($this->tables as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropIndex(['parent_id']);
                $table->dropColumn(['parent_id', 'pricing_mode']);
            });
        }
    }
};
