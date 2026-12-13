<?php

use App\Http\Controllers\Api\V1;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API v1
|--------------------------------------------------------------------------
| Session (Sanctum SPA) authentication. Every protected route checks a permission
| on the server via `can:<permission>` - the frontend's menu visibility is cosmetic only.
*/

Route::prefix('v1')->name('v1.')->group(function () {
    Route::post('auth/login', [V1\AuthController::class, 'login'])->middleware('throttle:login')->name('auth.login');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::post('auth/logout', [V1\AuthController::class, 'logout'])->name('auth.logout');
        Route::get('auth/me', [V1\AuthController::class, 'me'])->name('auth.me');

        Route::get('lookups/enums', [V1\LookupController::class, 'enums']);
        Route::get('lookups/{type}', [V1\LookupController::class, 'options']);
        Route::get('search', V1\SearchController::class);

        Route::get('dashboard', V1\DashboardController::class)->middleware('can:dashboard.view');

        // Notifications (own only)
        Route::get('notifications', [V1\NotificationController::class, 'index']);
        Route::post('notifications/read-all', [V1\NotificationController::class, 'markAllRead']);
        Route::post('notifications/{notification}/read', [V1\NotificationController::class, 'markRead']);

        // Attachments (permission resolved per owning module inside the controller)
        Route::get('attachments/{type}/{id}', [V1\AttachmentController::class, 'index']);
        Route::post('attachments/{type}/{id}', [V1\AttachmentController::class, 'store'])->middleware('throttle:uploads');
        Route::get('attachments/{attachment}/download', [V1\AttachmentController::class, 'download']);
        Route::delete('attachments/{attachment}', [V1\AttachmentController::class, 'destroy']);

        // Customers
        Route::middleware('can:customers.view')->group(function () {
            Route::get('customers', [V1\CustomerController::class, 'index']);
            Route::get('customers/{customer}', [V1\CustomerController::class, 'show']);
        });
        Route::middleware('can:customers.manage')->group(function () {
            Route::post('customers', [V1\CustomerController::class, 'store']);
            Route::put('customers/{customer}', [V1\CustomerController::class, 'update']);
            Route::delete('customers/{customer}', [V1\CustomerController::class, 'destroy']);
            Route::post('customers/{customer}/contacts', [V1\CustomerController::class, 'storeContact']);
            Route::delete('customers/{customer}/contacts/{contact}', [V1\CustomerController::class, 'destroyContact']);
            Route::post('customers/{customer}/addresses', [V1\CustomerController::class, 'storeAddress']);
            Route::delete('customers/{customer}/addresses/{address}', [V1\CustomerController::class, 'destroyAddress']);
        });

        // Suppliers
        Route::middleware('can:suppliers.view')->group(function () {
            Route::get('suppliers', [V1\SupplierController::class, 'index']);
            Route::get('suppliers/{supplier}', [V1\SupplierController::class, 'show']);
        });
        Route::middleware('can:suppliers.manage')->group(function () {
            Route::post('suppliers', [V1\SupplierController::class, 'store']);
            Route::put('suppliers/{supplier}', [V1\SupplierController::class, 'update']);
            Route::delete('suppliers/{supplier}', [V1\SupplierController::class, 'destroy']);
        });

        // Products & services
        Route::middleware('can:products.view')->group(function () {
            Route::get('products', [V1\ProductController::class, 'index']);
            Route::get('products/{product}', [V1\ProductController::class, 'show']);
            Route::get('products/{product}/image', [V1\ProductController::class, 'image']);
            Route::get('services', [V1\ServiceController::class, 'index']);
            Route::get('services/{service}', [V1\ServiceController::class, 'show']);
            Route::get('categories', [V1\CategoryController::class, 'index']);
        });
        Route::middleware('can:products.manage')->group(function () {
            Route::post('products', [V1\ProductController::class, 'store']);
            Route::put('products/{product}', [V1\ProductController::class, 'update']);
            Route::delete('products/{product}', [V1\ProductController::class, 'destroy']);
            Route::post('products/{product}/image', [V1\ProductController::class, 'uploadImage'])->middleware('throttle:uploads');
            Route::post('services', [V1\ServiceController::class, 'store']);
            Route::put('services/{service}', [V1\ServiceController::class, 'update']);
            Route::delete('services/{service}', [V1\ServiceController::class, 'destroy']);
            Route::post('categories', [V1\CategoryController::class, 'store']);
        });

        // Tenders
        Route::middleware('can:tenders.view')->group(function () {
            Route::get('tenders', [V1\TenderController::class, 'index']);
            Route::get('tenders/pipeline', [V1\TenderController::class, 'pipeline']);
            Route::get('tenders/{tender}', [V1\TenderController::class, 'show']);
        });
        Route::middleware('can:tenders.manage')->group(function () {
            Route::post('tenders', [V1\TenderController::class, 'store']);
            Route::put('tenders/{tender}', [V1\TenderController::class, 'update']);
            Route::post('tenders/{tender}/status', [V1\TenderController::class, 'changeStatus']);
        });

        // Quotations
        Route::middleware('can:quotations.view')->group(function () {
            Route::get('quotations', [V1\QuotationController::class, 'index']);
            Route::get('quotations/{quotation}', [V1\QuotationController::class, 'show']);
            Route::get('quotations/{quotation}/revisions/{revision}', [V1\QuotationController::class, 'revision'])->whereNumber('revision');
            Route::get('quotations/{quotation}/pdf', [V1\QuotationController::class, 'pdf']);
        });
        Route::middleware('can:quotations.manage')->group(function () {
            Route::post('quotations', [V1\QuotationController::class, 'store']);
            Route::put('quotations/{quotation}', [V1\QuotationController::class, 'update']);
            Route::post('quotations/{quotation}/duplicate', [V1\QuotationController::class, 'duplicate']);
            Route::post('quotations/{quotation}/{action}', [V1\QuotationController::class, 'action'])
                ->whereIn('action', ['request-approval', 'mark-under-evaluation', 'mark-rejected', 'cancel', 'revise']);
        });
        Route::post('quotations/{quotation}/approval/{action}', [V1\QuotationController::class, 'approval'])
            ->whereIn('action', ['approve', 'return', 'mark-approved'])->middleware('can:quotations.approve');
        Route::post('quotations/{quotation}/convert', [V1\QuotationController::class, 'convert'])->middleware('can:purchase_orders.manage');

        // Customer purchase orders
        Route::middleware('can:purchase_orders.view')->group(function () {
            Route::get('purchase-orders', [V1\PurchaseOrderController::class, 'index']);
            Route::get('purchase-orders/{purchaseOrder}', [V1\PurchaseOrderController::class, 'show']);
            Route::get('purchase-orders/{purchaseOrder}/pdf', [V1\PurchaseOrderController::class, 'pdf']);
        });
        Route::middleware('can:purchase_orders.manage')->group(function () {
            Route::post('purchase-orders', [V1\PurchaseOrderController::class, 'store']);
            Route::put('purchase-orders/{purchaseOrder}', [V1\PurchaseOrderController::class, 'update']);
        });
        Route::middleware('can:purchase_orders.change_status')->group(function () {
            Route::post('purchase-orders/{purchaseOrder}/status', [V1\PurchaseOrderController::class, 'changeStatus']);
            Route::post('purchase-orders/{purchaseOrder}/adjustments', [V1\PurchaseOrderController::class, 'adjustment']);
        });
        Route::post('purchase-orders/{purchaseOrder}/allocations', [V1\PurchaseOrderController::class, 'allocate'])->middleware('can:inventory.manage');

        // Purchasing
        Route::prefix('purchasing')->name('purchasing.')->group(function () {
            Route::middleware('can:purchasing.view')->group(function () {
                Route::get('purchase-requests', [V1\PurchasingController::class, 'requests']);
                Route::get('purchase-requests/{purchaseRequest}', [V1\PurchasingController::class, 'showRequest']);
                Route::get('supplier-quotations', [V1\PurchasingController::class, 'supplierQuotations']);
                Route::get('supplier-quotations/{supplierQuotation}', [V1\PurchasingController::class, 'showSupplierQuotation']);
                Route::get('supplier-purchase-orders', [V1\PurchasingController::class, 'supplierOrders']);
                Route::get('supplier-purchase-orders/{supplierPurchaseOrder}', [V1\PurchasingController::class, 'showSupplierOrder']);
                Route::get('supplier-purchase-orders/{supplierPurchaseOrder}/pdf', [V1\PurchasingController::class, 'supplierOrderPdf']);
                Route::get('supplier-invoices', [V1\PurchasingController::class, 'supplierInvoices']);
                Route::get('supplier-invoices/{supplierInvoice}', [V1\PurchasingController::class, 'showSupplierInvoice']);
                Route::get('supplier-payments', [V1\PurchasingController::class, 'supplierPayments']);
            });
            Route::middleware('can:purchasing.manage')->group(function () {
                Route::post('purchase-requests', [V1\PurchasingController::class, 'storeRequest'])->name('purchase-requests.store');
                Route::post('supplier-quotations', [V1\PurchasingController::class, 'storeSupplierQuotation'])->name('supplier-quotations.store');
                Route::post('supplier-quotations/{supplierQuotation}/decision', [V1\PurchasingController::class, 'decideSupplierQuotation']);
                Route::post('supplier-purchase-orders', [V1\PurchasingController::class, 'storeSupplierOrder'])->name('supplier-purchase-orders.store');
                Route::post('supplier-purchase-orders/{supplierPurchaseOrder}/status', [V1\PurchasingController::class, 'supplierOrderStatus']);
            });
            Route::post('supplier-purchase-orders/{supplierPurchaseOrder}/receive', [V1\PurchasingController::class, 'receive'])
                ->middleware('can:inventory.receive')->name('supplier-purchase-orders.receive');
            Route::middleware('can:supplier_payments.manage')->group(function () {
                Route::post('supplier-invoices', [V1\PurchasingController::class, 'storeSupplierInvoice'])->name('supplier-invoices.store');
                Route::post('supplier-invoices/{supplierInvoice}/payments', [V1\PurchasingController::class, 'paySupplierInvoice'])->name('supplier-invoices.pay');
            });
        });

        // Inventory
        Route::middleware('can:inventory.view')->group(function () {
            Route::get('inventory/stock', [V1\InventoryController::class, 'stock']);
            Route::get('inventory/summary', [V1\InventoryController::class, 'summary']);
            Route::get('inventory/movements', [V1\InventoryController::class, 'movements']);
            Route::get('inventory/serials', [V1\InventoryController::class, 'serials']);
            Route::get('inventory/allocations', [V1\InventoryController::class, 'allocations']);
            Route::get('inventory/locations', [V1\InventoryController::class, 'locations']);
            Route::get('inventory/goods-receipts', [V1\PurchasingController::class, 'goodsReceipts']);
            Route::get('inventory/goods-receipts/{goodsReceipt}', [V1\PurchasingController::class, 'showGoodsReceipt']);
        });
        Route::middleware('can:inventory.manage')->group(function () {
            Route::post('inventory/adjustments', [V1\InventoryController::class, 'adjust']);
            Route::post('inventory/locations', [V1\InventoryController::class, 'storeLocation']);
        });

        // Deliveries
        Route::middleware('can:deliveries.view')->group(function () {
            Route::get('deliveries', [V1\DeliveryController::class, 'index']);
            Route::get('deliveries/{delivery}', [V1\DeliveryController::class, 'show']);
            Route::get('deliveries/{delivery}/pdf', [V1\DeliveryController::class, 'pdf']);
        });
        Route::middleware('can:deliveries.manage')->group(function () {
            Route::post('deliveries', [V1\DeliveryController::class, 'store']);
            Route::post('deliveries/{delivery}/installations', [V1\DeliveryController::class, 'scheduleInstallation']);
            Route::post('deliveries/{delivery}/installations/{installation}/complete', [V1\DeliveryController::class, 'completeInstallation']);
            Route::post('deliveries/{delivery}/{action}', [V1\DeliveryController::class, 'action'])
                ->whereIn('action', ['schedule', 'dispatch', 'confirm', 'complete', 'cancel']);
        });

        // Invoices
        Route::middleware('can:invoices.view')->group(function () {
            Route::get('invoices', [V1\InvoiceController::class, 'index']);
            Route::get('invoices/{invoice}', [V1\InvoiceController::class, 'show']);
            Route::get('invoices/{invoice}/pdf', [V1\InvoiceController::class, 'pdf']);
        });
        Route::post('invoices', [V1\InvoiceController::class, 'store'])->middleware('can:invoices.manage');
        Route::middleware('can:invoices.issue')->group(function () {
            Route::post('invoices/{invoice}/issue', [V1\InvoiceController::class, 'issue']);
            Route::post('invoices/{invoice}/cancel', [V1\InvoiceController::class, 'cancel']);
        });
        Route::post('invoices/{invoice}/credit-notes', [V1\InvoiceController::class, 'creditNote'])->middleware('can:credit_notes.manage');

        // Payments
        Route::middleware('can:payments.view')->group(function () {
            Route::get('payments', [V1\PaymentController::class, 'index']);
            Route::get('payments/{payment}', [V1\PaymentController::class, 'show']);
            Route::get('payments/{payment}/receipt', [V1\PaymentController::class, 'receipt']);
        });
        Route::post('payments', [V1\PaymentController::class, 'store'])->middleware('can:payments.manage');

        // Reports (per-report permission checked in controller)
        Route::middleware('can:reports.view')->group(function () {
            Route::get('reports', [V1\ReportController::class, 'index']);
            Route::get('reports/{key}', [V1\ReportController::class, 'show']);
            Route::get('reports/{key}/csv', [V1\ReportController::class, 'csv']);
            Route::get('reports/{key}/pdf', [V1\ReportController::class, 'pdf']);
        });

        // Users, roles & audit
        Route::middleware('can:users.view')->group(function () {
            Route::get('users', [V1\UserController::class, 'index']);
            Route::get('users/{user}', [V1\UserController::class, 'show']);
            Route::get('roles', [V1\RoleController::class, 'index']);
        });
        Route::middleware('can:users.manage')->group(function () {
            Route::post('users', [V1\UserController::class, 'store']);
            Route::put('users/{user}', [V1\UserController::class, 'update']);
            Route::put('roles/{role}/permissions', [V1\RoleController::class, 'updatePermissions']);
        });
        Route::get('activity-logs', [V1\ActivityLogController::class, 'index'])->middleware('can:activity_logs.view');

        // Settings
        Route::get('settings', [V1\SettingsController::class, 'show'])->middleware('can:settings.view');
        Route::middleware('can:settings.manage')->group(function () {
            Route::put('settings', [V1\SettingsController::class, 'update']);
            Route::post('settings/tax-rates', [V1\SettingsController::class, 'storeTaxRate']);
            Route::put('settings/tax-rates/{taxRate}', [V1\SettingsController::class, 'updateTaxRate']);
            Route::put('settings/sequences/{sequence}', [V1\SettingsController::class, 'updateSequence']);
        });
    });
});
