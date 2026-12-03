<?php

use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\RegisterShopController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\Inventory\CategoryController;
use App\Http\Controllers\Inventory\GrnController;
use App\Http\Controllers\Inventory\ProductController;
use App\Http\Controllers\Inventory\StockController;
use App\Http\Controllers\Inventory\SupplierController;
use App\Http\Controllers\Inventory\SupplierReturnController;
use App\Http\Controllers\Ops\KitchenController;
use App\Http\Controllers\Ops\TableController;
use App\Http\Controllers\Pharmacy\DoctorController;
use App\Http\Controllers\Pharmacy\PrescriptionController;
use App\Http\Controllers\Pos\CustomerController;
use App\Http\Controllers\Pos\SaleController;
use App\Http\Controllers\Pos\ShiftController;
use App\Http\Controllers\Pos\TerminalController;
use App\Http\Controllers\PreferenceController;
use App\Http\Controllers\Reports\ReportController;
use App\Http\Controllers\Settings\BranchController;
use App\Http\Controllers\Settings\ShopController;
use App\Http\Controllers\Settings\UserController;
use App\Http\Controllers\TranslationController;
use Illuminate\Support\Facades\Route;

Route::redirect('/', '/dashboard');
Route::get('/api/translations/{locale}', TranslationController::class)->name('translations');
Route::post('/locale', [PreferenceController::class, 'locale'])->name('locale.update');

Route::middleware('guest')->group(function () {
    Route::get('/login', [LoginController::class, 'create'])->name('login');
    Route::post('/login', [LoginController::class, 'store'])->middleware('throttle:10,1');
    Route::get('/register', [RegisterShopController::class, 'create'])->name('register');
    Route::post('/register', [RegisterShopController::class, 'store']);
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [LoginController::class, 'destroy'])->name('logout');
    Route::post('/branch', [PreferenceController::class, 'branch'])->name('branch.switch');
    Route::get('/dashboard', DashboardController::class)->name('dashboard');

    /* ---------------- POS Billing module ---------------- */
    Route::prefix('pos')->name('pos.')->group(function () {
        Route::get('/', [TerminalController::class, 'show'])->name('terminal');
        Route::get('/catalog', [TerminalController::class, 'catalog'])->name('catalog');
        Route::get('/medicines/{product}/substitutes', [TerminalController::class, 'substitutes'])->name('medicines.substitutes');
        Route::post('/prescriptions/upload', [PrescriptionController::class, 'uploadImage'])->name('prescriptions.upload');
        Route::post('/sales', [SaleController::class, 'store'])->name('sales.store');
        Route::post('/sales/sync', [SaleController::class, 'sync'])->name('sales.sync');
        Route::get('/sales', [SaleController::class, 'index'])->name('sales.index');
        Route::get('/sales/{sale}', [SaleController::class, 'show'])->name('sales.show');
        Route::post('/sales/{sale}/void', [SaleController::class, 'void'])->name('sales.void');

        Route::get('/shift', [ShiftController::class, 'show'])->name('shift.show');
        Route::post('/shift', [ShiftController::class, 'open'])->name('shift.open');
        Route::post('/shift/cash', [ShiftController::class, 'cash'])->name('shift.cash');
        Route::post('/shift/close', [ShiftController::class, 'close'])->name('shift.close');
        Route::get('/shifts/{shift}', [ShiftController::class, 'report'])->name('shift.report');

        Route::get('/customers', [CustomerController::class, 'index'])->name('customers.index');
        Route::post('/customers', [CustomerController::class, 'store'])->name('customers.store');
        Route::put('/customers/{customer}', [CustomerController::class, 'update'])->name('customers.update');
        Route::get('/customers/{customer}', [CustomerController::class, 'show'])->name('customers.show');
        Route::post('/customers/{customer}/repay', [CustomerController::class, 'repay'])->name('customers.repay');
    });

    /* ---------------- Clinical Pharmacy module ---------------- */
    Route::prefix('pharmacy')->name('pharmacy.')->middleware('feature:pharmacy')->group(function () {
        Route::get('/doctors', [DoctorController::class, 'index'])->name('doctors.index');
        Route::post('/doctors', [DoctorController::class, 'store'])->name('doctors.store');
        Route::put('/doctors/{doctor}', [DoctorController::class, 'update'])->name('doctors.update');
        Route::delete('/doctors/{doctor}', [DoctorController::class, 'destroy'])->name('doctors.destroy');

        Route::get('/prescriptions', [PrescriptionController::class, 'index'])->name('prescriptions.index');
        Route::post('/prescriptions', [PrescriptionController::class, 'store'])->name('prescriptions.store');
    });

    /* ---------------- Catalog & Inventory module ---------------- */
    Route::prefix('inventory')->name('inventory.')->middleware('role:owner|manager')->group(function () {
        Route::resource('products', ProductController::class)->except('show');
        Route::post('/categories', [CategoryController::class, 'store'])->name('categories.store');
        Route::delete('/categories/{category}', [CategoryController::class, 'destroy'])->name('categories.destroy');
        Route::get('/suppliers', [SupplierController::class, 'index'])->name('suppliers.index');
        Route::post('/suppliers', [SupplierController::class, 'store'])->name('suppliers.store');
        Route::put('/suppliers/{supplier}', [SupplierController::class, 'update'])->name('suppliers.update');
        Route::post('/suppliers/{supplier}/pay', [SupplierController::class, 'pay'])->name('suppliers.pay');
        Route::get('/grns', [GrnController::class, 'index'])->name('grns.index');
        Route::get('/grns/create', [GrnController::class, 'create'])->name('grns.create');
        Route::post('/grns', [GrnController::class, 'store'])->name('grns.store');
        Route::get('/stock', [StockController::class, 'index'])->name('stock.index');
        Route::post('/stock/adjust', [StockController::class, 'adjust'])->name('stock.adjust');
        Route::get('/returns', [SupplierReturnController::class, 'index'])->name('returns.index');
        Route::post('/returns', [SupplierReturnController::class, 'store'])->name('returns.store');
    });

    /* ---------------- Reports module ---------------- */
    Route::prefix('reports')->name('reports.')->group(function () {
        Route::get('/daily-sales', [ReportController::class, 'dailySales'])->name('daily-sales');
        Route::get('/controlled-drugs', [ReportController::class, 'controlledDrugs'])->name('controlled-drugs')->middleware('feature:pharmacy');
        Route::get('/batch-expiry', [ReportController::class, 'batchExpiry'])->name('batch-expiry');
        Route::get('/profit-margin', [ReportController::class, 'profitMargin'])->name('profit-margin')->middleware('role:owner|manager');
        Route::get('/supplier-payables', [ReportController::class, 'supplierPayables'])->name('supplier-payables')->middleware('role:owner|manager');
    });

    /* ---------------- Hospitality & Ops module ---------------- */
    Route::prefix('ops')->name('ops.')->group(function () {
        Route::middleware('feature:tables')->group(function () {
            Route::get('/tables', [TableController::class, 'index'])->name('tables.index');
            Route::post('/tables', [TableController::class, 'store'])->name('tables.store')->middleware('role:owner|manager');
            Route::delete('/tables/{table}', [TableController::class, 'destroy'])->name('tables.destroy')->middleware('role:owner|manager');
            Route::put('/tables/{table}/order', [TableController::class, 'saveOrder'])->name('tables.order');
            Route::post('/tables/{table}/kot', [TableController::class, 'fireKot'])->name('tables.kot');
        });

        Route::middleware('feature:kitchen')->group(function () {
            Route::get('/kitchen', [KitchenController::class, 'index'])->name('kitchen.index');
            Route::get('/kitchen/feed', [KitchenController::class, 'feed'])->name('kitchen.feed');
            Route::patch('/kitchen/{order}', [KitchenController::class, 'update'])->name('kitchen.update');
        });
    });

    /* ---------------- Tenant settings ---------------- */
    Route::prefix('settings')->name('settings.')->middleware('role:owner|manager')->group(function () {
        Route::get('/shop', [ShopController::class, 'edit'])->name('shop.edit');
        Route::put('/shop', [ShopController::class, 'update'])->name('shop.update')->middleware('role:owner');
        Route::get('/users', [UserController::class, 'index'])->name('users.index');
        Route::post('/users', [UserController::class, 'store'])->name('users.store');
        Route::put('/users/{user}', [UserController::class, 'update'])->name('users.update');
        Route::post('/branches', [BranchController::class, 'store'])->name('branches.store')->middleware('role:owner');
    });
});
