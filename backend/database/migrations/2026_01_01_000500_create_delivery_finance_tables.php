<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('deliveries', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('number', 30)->unique();
            $table->foreignUlid('purchase_order_id')->constrained()->restrictOnDelete();
            $table->foreignUlid('customer_id')->constrained()->restrictOnDelete();
            $table->foreignUlid('location_id')->constrained('inventory_locations')->restrictOnDelete();
            $table->date('scheduled_date')->nullable();
            $table->date('dispatched_date')->nullable();
            $table->date('delivered_date')->nullable();
            $table->text('delivery_address')->nullable();
            $table->string('recipient_name')->nullable();
            $table->string('recipient_designation')->nullable();
            $table->string('recipient_phone', 40)->nullable();
            $table->string('vehicle_no', 30)->nullable();
            $table->string('driver_name')->nullable();
            $table->boolean('requires_installation')->default(false);
            $table->string('status', 30)->default('pending');
            $table->boolean('stock_issued')->default(false);
            $table->text('notes')->nullable();
            $table->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['status', 'scheduled_date']);
            $table->index(['purchase_order_id', 'status']);
        });

        Schema::create('delivery_items', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('delivery_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('purchase_order_item_id')->constrained()->restrictOnDelete();
            $table->string('item_type', 10);
            $table->foreignUlid('product_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignUlid('service_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('description', 500);
            $table->decimal('quantity', 12, 2); // dispatched quantity
            $table->decimal('delivered_quantity', 12, 2)->nullable(); // accepted by recipient
            $table->decimal('unit_cost', 15, 2)->default(0);
            $table->string('batch_number', 60)->nullable();
            $table->timestamps();
        });

        Schema::create('delivery_adjustments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('purchase_order_item_id')->constrained()->cascadeOnDelete();
            $table->decimal('additional_quantity', 12, 2);
            $table->string('reason', 500);
            $table->foreignUlid('approved_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });

        Schema::create('installations', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('delivery_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('delivery_item_id')->nullable()->constrained()->nullOnDelete();
            $table->date('scheduled_date')->nullable();
            $table->date('completed_date')->nullable();
            $table->string('technician')->nullable();
            $table->string('status', 20)->default('pending'); // pending | completed
            $table->string('customer_signoff_name')->nullable();
            $table->text('notes')->nullable();
            $table->foreignUlid('completed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('invoices', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('number', 30)->unique();
            $table->foreignUlid('customer_id')->constrained()->restrictOnDelete();
            $table->foreignUlid('purchase_order_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignUlid('delivery_id')->nullable()->constrained()->nullOnDelete();
            $table->date('invoice_date');
            $table->date('due_date');
            $table->unsignedSmallInteger('payment_terms_days')->default(30);
            $table->decimal('discount_percent', 5, 2)->default(0);
            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('discount_total', 15, 2)->default(0);
            $table->decimal('tax_total', 15, 2)->default(0);
            $table->decimal('total', 15, 2)->default(0);
            $table->decimal('cost_total', 15, 2)->default(0);
            $table->decimal('paid_amount', 15, 2)->default(0);
            $table->decimal('credited_amount', 15, 2)->default(0);
            $table->string('status', 30)->default('draft');
            $table->text('notes')->nullable();
            $table->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUlid('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('issued_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->string('cancel_reason', 500)->nullable();
            $table->timestamps();
            $table->index(['status', 'due_date']);
            $table->index(['customer_id', 'invoice_date']);
            $table->index('invoice_date');
        });

        Schema::create('invoice_items', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('invoice_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('purchase_order_item_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('item_type', 10);
            $table->foreignUlid('product_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignUlid('service_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('item_code', 50);
            $table->string('description', 500);
            $table->decimal('quantity', 12, 2);
            $table->string('unit', 30);
            $table->decimal('unit_price', 15, 2);
            $table->decimal('discount_percent', 5, 2)->default(0);
            $table->decimal('tax_rate', 6, 3)->default(0);
            $table->decimal('line_subtotal', 15, 2);
            $table->decimal('discount_amount', 15, 2)->default(0);
            $table->decimal('tax_amount', 15, 2)->default(0);
            $table->decimal('line_total', 15, 2);
            $table->decimal('unit_cost', 15, 2)->default(0);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('credit_notes', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('number', 30)->unique();
            $table->foreignUlid('invoice_id')->constrained()->restrictOnDelete();
            $table->foreignUlid('customer_id')->constrained()->restrictOnDelete();
            $table->date('credit_date');
            $table->string('reason', 500);
            $table->decimal('subtotal', 15, 2);
            $table->decimal('tax_total', 15, 2)->default(0);
            $table->decimal('total', 15, 2);
            $table->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('number', 30)->unique();
            $table->foreignUlid('customer_id')->constrained()->restrictOnDelete();
            $table->date('payment_date');
            $table->string('method', 30);
            $table->decimal('amount', 15, 2);
            $table->decimal('allocated_amount', 15, 2)->default(0);
            $table->string('bank_reference', 100)->nullable();
            $table->string('cheque_no', 50)->nullable();
            $table->string('bank_name', 100)->nullable();
            $table->text('notes')->nullable();
            $table->string('status', 20)->default('posted'); // posted | void
            $table->foreignUlid('received_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            // Prevents the same bank/cheque reference being recorded twice for a customer.
            $table->unique(['customer_id', 'method', 'bank_reference'], 'payments_duplicate_guard');
            $table->index(['customer_id', 'payment_date']);
            $table->index('payment_date');
        });

        Schema::create('payment_allocations', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('payment_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('invoice_id')->constrained()->restrictOnDelete();
            $table->decimal('amount', 15, 2);
            $table->timestamps();
            $table->unique(['payment_id', 'invoice_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_allocations');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('credit_notes');
        Schema::dropIfExists('invoice_items');
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('installations');
        Schema::dropIfExists('delivery_adjustments');
        Schema::dropIfExists('delivery_items');
        Schema::dropIfExists('deliveries');
    }
};
