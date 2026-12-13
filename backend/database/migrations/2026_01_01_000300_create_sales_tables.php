<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Shared column set for priced, taxed sales line items.
     * All monetary values are DECIMAL and always recalculated on the server.
     */
    private function salesLineColumns(Blueprint $table): void
    {
        $table->string('item_type', 10); // product | service
        $table->foreignUlid('product_id')->nullable()->constrained()->restrictOnDelete();
        $table->foreignUlid('service_id')->nullable()->constrained()->restrictOnDelete();
        $table->string('item_code', 50);
        $table->string('description', 500);
        $table->decimal('quantity', 12, 2);
        $table->string('unit', 30);
        $table->decimal('unit_price', 15, 2);
        $table->decimal('discount_percent', 5, 2)->default(0);
        $table->foreignUlid('tax_rate_id')->nullable()->constrained('tax_rates')->nullOnDelete();
        $table->decimal('tax_rate', 6, 3)->default(0);
        $table->decimal('line_subtotal', 15, 2);
        $table->decimal('discount_amount', 15, 2)->default(0);
        $table->decimal('tax_amount', 15, 2)->default(0);
        $table->decimal('line_total', 15, 2);
        $table->decimal('unit_cost', 15, 2)->default(0);
        $table->unsignedSmallInteger('sort_order')->default(0);
    }

    private function totalsColumns(Blueprint $table): void
    {
        $table->decimal('discount_percent', 5, 2)->default(0);
        $table->decimal('subtotal', 15, 2)->default(0);
        $table->decimal('discount_total', 15, 2)->default(0);
        $table->decimal('tax_total', 15, 2)->default(0);
        $table->decimal('total', 15, 2)->default(0);
    }

    public function up(): void
    {
        Schema::create('tenders', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('number', 30)->unique();
            $table->string('reference_no', 100);
            $table->foreignUlid('customer_id')->constrained()->restrictOnDelete();
            $table->string('title');
            $table->text('description')->nullable();
            $table->date('submission_date')->nullable();
            $table->dateTime('opening_date')->nullable();
            $table->dateTime('deadline');
            $table->decimal('estimated_value', 15, 2)->default(0);
            $table->decimal('bid_security_amount', 15, 2)->default(0);
            $table->foreignUlid('salesperson_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 30)->default('identified');
            $table->decimal('awarded_value', 15, 2)->nullable();
            $table->timestamp('status_changed_at')->nullable();
            $table->text('outcome_notes')->nullable();
            $table->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['status', 'deadline']);
            $table->index(['customer_id', 'status']);
            $table->unique(['customer_id', 'reference_no']);
        });

        Schema::create('quotations', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('number', 30)->unique();
            $table->unsignedSmallInteger('revision')->default(0);
            $table->foreignUlid('customer_id')->constrained()->restrictOnDelete();
            $table->foreignUlid('tender_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUlid('contact_id')->nullable()->constrained('customer_contacts')->nullOnDelete();
            $table->date('quotation_date');
            $table->dateTime('submission_deadline')->nullable();
            $table->date('expiry_date');
            $table->foreignUlid('salesperson_id')->nullable()->constrained('users')->nullOnDelete();
            $table->char('currency', 3)->default('LKR');
            $this->totalsColumns($table);
            $table->decimal('cost_total', 15, 2)->default(0);
            $table->text('terms')->nullable();
            $table->text('internal_notes')->nullable();
            $table->string('status', 30)->default('draft');
            $table->foreignUlid('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->string('status_reason', 500)->nullable();
            $table->foreignUlid('duplicated_from_id')->nullable()->constrained('quotations')->nullOnDelete();
            $table->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['status', 'quotation_date']);
            $table->index(['customer_id', 'quotation_date']);
            $table->index(['salesperson_id', 'quotation_date']);
            $table->index('expiry_date');
        });

        Schema::create('quotation_items', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('quotation_id')->constrained()->cascadeOnDelete();
            $this->salesLineColumns($table);
            $table->timestamps();
        });

        Schema::create('quotation_revisions', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('quotation_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('revision');
            $table->string('status_at_snapshot', 30);
            $table->decimal('total', 15, 2);
            $table->json('snapshot');
            $table->string('reason', 500)->nullable();
            $table->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
            $table->unique(['quotation_id', 'revision']);
        });

        Schema::create('purchase_orders', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('number', 30)->unique();
            $table->string('customer_po_number', 100);
            $table->foreignUlid('customer_id')->constrained()->restrictOnDelete();
            $table->foreignUlid('quotation_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->foreignUlid('tender_id')->nullable()->constrained()->nullOnDelete();
            $table->date('po_date');
            $table->date('delivery_deadline')->nullable();
            $table->unsignedSmallInteger('payment_terms_days')->default(30);
            $table->text('delivery_address')->nullable();
            $this->totalsColumns($table);
            $table->decimal('cost_total', 15, 2)->default(0);
            $table->string('status', 30)->default('pending');
            $table->text('notes')->nullable();
            $table->foreignUlid('salesperson_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['status', 'po_date']);
            $table->index(['customer_id', 'po_date']);
            $table->index('delivery_deadline');
            $table->unique(['customer_id', 'customer_po_number']);
        });

        Schema::create('purchase_order_items', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('purchase_order_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('quotation_item_id')->nullable()->constrained()->nullOnDelete();
            $this->salesLineColumns($table);
            $table->decimal('delivered_quantity', 12, 2)->default(0);
            $table->decimal('invoiced_quantity', 12, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('purchase_order_status_history', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('purchase_order_id')->constrained()->cascadeOnDelete();
            $table->string('from_status', 30)->nullable();
            $table->string('to_status', 30);
            $table->string('note', 500)->nullable();
            $table->foreignUlid('changed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_order_status_history');
        Schema::dropIfExists('purchase_order_items');
        Schema::dropIfExists('purchase_orders');
        Schema::dropIfExists('quotation_revisions');
        Schema::dropIfExists('quotation_items');
        Schema::dropIfExists('quotations');
        Schema::dropIfExists('tenders');
    }
};
