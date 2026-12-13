<?php

namespace App\Providers;

use App\Models;
use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(\App\Services\DocumentNumberService::class);
        $this->app->singleton(\App\Services\ActivityLogger::class);
        $this->app->singleton(\App\Services\NotificationService::class);
    }

    public function boot(): void
    {
        Model::preventLazyLoading(! $this->app->isProduction());
        Model::preventSilentlyDiscardingAttributes(! $this->app->isProduction());

        // Short, stable type names in polymorphic columns (attachments, activity logs, stock movement sources).
        Relation::enforceMorphMap([
            'user' => Models\User::class,
            'customer' => Models\Customer::class,
            'supplier' => Models\Supplier::class,
            'product' => Models\Product::class,
            'service' => Models\Service::class,
            'tender' => Models\Tender::class,
            'quotation' => Models\Quotation::class,
            'purchase_order' => Models\PurchaseOrder::class,
            'purchase_request' => Models\PurchaseRequest::class,
            'supplier_quotation' => Models\SupplierQuotation::class,
            'supplier_purchase_order' => Models\SupplierPurchaseOrder::class,
            'goods_receipt' => Models\GoodsReceipt::class,
            'goods_receipt_item' => Models\GoodsReceiptItem::class,
            'supplier_invoice' => Models\SupplierInvoice::class,
            'supplier_payment' => Models\SupplierPayment::class,
            'delivery' => Models\Delivery::class,
            'delivery_item' => Models\DeliveryItem::class,
            'invoice' => Models\Invoice::class,
            'credit_note' => Models\CreditNote::class,
            'payment' => Models\Payment::class,
            'stock_movement' => Models\StockMovement::class,
            'role' => Models\Role::class,
            'tax_rate' => Models\TaxRate::class,
            'company_setting' => Models\CompanySetting::class,
            'installation' => Models\Installation::class,
        ]);

        // Permission strings double as Gate abilities: `can:quotations.approve`.
        Gate::before(function (User $user, string $ability) {
            if (! $user->is_active) {
                return false;
            }
            if (str_contains($ability, '.')) {
                return $user->hasPermission($ability) ?: null;
            }

            return null;
        });

        Password::defaults(fn () => Password::min(8)->letters()->numbers());

        RateLimiter::for('login', fn (Request $request) => [
            Limit::perMinute(5)->by(strtolower((string) $request->input('email')).'|'.$request->ip()),
            Limit::perMinute(20)->by($request->ip()),
        ]);
        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(240)->by($request->user()?->id ?: $request->ip()));
        RateLimiter::for('uploads', fn (Request $request) => Limit::perMinute(30)->by($request->user()?->id ?: $request->ip()));
    }
}
