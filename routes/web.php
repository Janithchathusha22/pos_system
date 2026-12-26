<?php

use App\Http\Controllers\Admin\BankAccountController;
use App\Http\Controllers\Admin\DeliveryPlatformController;
use App\Http\Controllers\Admin\InvoiceDesignController;
use App\Http\Controllers\Admin\InvoiceStudioAdminController;
use App\Http\Controllers\Admin\SuperAdminController;
use App\Http\Controllers\Admin\SuperAdminUserController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\PasswordResetController;
use App\Http\Controllers\Auth\RegisterShopController;
use App\Http\Controllers\Branches\BranchNetworkController;
use App\Http\Controllers\Clinic\ClinicBookingPortalController;
use App\Http\Controllers\Clinic\ClinicChannelingController;
use App\Http\Controllers\Clinic\ClinicConsultationController;
use App\Http\Controllers\Computer\PcBuilderController;
use App\Http\Controllers\Computer\RepairJobController;
use App\Http\Controllers\Computer\WarrantyController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\Delivery\OnlineOrderController;
use App\Http\Controllers\Finance\ChequeController;
use App\Http\Controllers\Finance\DuesController;
use App\Http\Controllers\Finance\ExpenseController;
use App\Http\Controllers\Gym\GymIotController;
use App\Http\Controllers\Gym\GymMemberController;
use App\Http\Controllers\Gym\GymPortalController;
use App\Http\Controllers\Gym\GymScheduleController;
use App\Http\Controllers\Inventory\BarcodeController;
use App\Http\Controllers\Inventory\CategoryController;
use App\Http\Controllers\Inventory\GrnController;
use App\Http\Controllers\Inventory\ProductController;
use App\Http\Controllers\Inventory\ReorderController;
use App\Http\Controllers\Inventory\StockController;
use App\Http\Controllers\Inventory\SupplierController;
use App\Http\Controllers\Inventory\SupplierReturnController;
use App\Http\Controllers\InvoiceStudio\InvoiceDesignStoreController;
use App\Http\Controllers\InvoiceStudio\InvoicePlanController;
use App\Http\Controllers\InvoiceStudio\InvoiceProfileController;
use App\Http\Controllers\InvoiceStudio\InvoiceStudioAuthController;
use App\Http\Controllers\InvoiceStudio\InvoiceStudioController;
use App\Http\Controllers\Manufacturing\ManufacturingController;
use App\Http\Controllers\Ops\KitchenController;
use App\Http\Controllers\Ops\ShippingController;
use App\Http\Controllers\Ops\TableController;
use App\Http\Controllers\Pharmacy\DoctorController;
use App\Http\Controllers\Pharmacy\PrescriptionController;
use App\Http\Controllers\Pos\CashierController;
use App\Http\Controllers\Pos\CustomerController;
use App\Http\Controllers\Pos\SaleController;
use App\Http\Controllers\Pos\ShiftController;
use App\Http\Controllers\Pos\TerminalController;
use App\Http\Controllers\PreferenceController;
use App\Http\Controllers\Reports\ReportController;
use App\Http\Controllers\Salon\SalonBookingPortalController;
use App\Http\Controllers\Salon\SalonController;
use App\Http\Controllers\Settings\AuditLogController;
use App\Http\Controllers\Settings\BackupController;
use App\Http\Controllers\Settings\BranchController;
use App\Http\Controllers\Settings\SampleDataController;
use App\Http\Controllers\Settings\ShopController;
use App\Http\Controllers\Settings\SmsController;
use App\Http\Controllers\Settings\UserController;
use App\Http\Controllers\TranslationController;
use App\Http\Controllers\Vehicle\VehicleRentalController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', fn () => Inertia::render('Landing'))->name('home');
Route::get('/api/translations/{locale}', TranslationController::class)->name('translations');
Route::post('/locale', [PreferenceController::class, 'locale'])->name('locale.update');

Route::middleware('guest')->group(function () {
    Route::get('/login', [LoginController::class, 'create'])->name('login');
    Route::get('/forgot-password', [PasswordResetController::class, 'showForgot'])->name('password.request');
    Route::post('/forgot-password', [PasswordResetController::class, 'sendLink'])->name('password.email')->middleware('throttle:6,1');
    Route::get('/reset-password/{token}', [PasswordResetController::class, 'showReset'])->name('password.reset');
    Route::post('/reset-password', [PasswordResetController::class, 'reset'])->name('password.update')->middleware('throttle:6,1');
});

// Available to guests and authenticated users switching directly between shop portals (/shop/{tenant}/login).
Route::get('/shop/{tenant}/login', [LoginController::class, 'create'])->name('shop.login');
Route::post('/login', [LoginController::class, 'store'])->middleware('throttle:10,1');

// Public Gym Member Self-Login Portal (/gym/{tenant}/portal).
Route::get('/gym/{tenant}/portal', [GymPortalController::class, 'show'])->name('gym.portal.show');
Route::post('/gym/{tenant}/portal/login', [GymPortalController::class, 'login'])->name('gym.portal.login')->middleware('throttle:15,1');
Route::post('/gym/{tenant}/portal/logout', [GymPortalController::class, 'logout'])->name('gym.portal.logout');

// Public Doctor Channeling & Salon Booking Portals.
Route::get('/clinic/{tenant}/book', [ClinicBookingPortalController::class, 'show'])->name('clinic.book.show');
Route::post('/clinic/{tenant}/book', [ClinicBookingPortalController::class, 'book'])->name('clinic.book.store')->middleware('throttle:15,1');
Route::get('/salon/{tenant}/book', [SalonBookingPortalController::class, 'show'])->name('salon.book.show');
Route::post('/salon/{tenant}/book', [SalonBookingPortalController::class, 'book'])->name('salon.book.store')->middleware('throttle:15,1');

// Available to both guests and authenticated owners (+ Create Shop button).
Route::get('/register', [RegisterShopController::class, 'create'])->name('register');
Route::post('/register', [RegisterShopController::class, 'store'])->middleware('throttle:10,1');

/* ---------------- Standalone Invoice Studio (Public Entry & Client Share) ---------------- */
Route::get('/invoices', [InvoiceStudioAuthController::class, 'showcase'])->name('invoices.showcase');
Route::get('/invoice-studio/register', [InvoiceStudioAuthController::class, 'showRegister'])->name('invoice-studio.register');
Route::post('/invoice-studio/register', [InvoiceStudioAuthController::class, 'register'])->middleware('throttle:10,1')->name('invoice-studio.register.store');
Route::get('/i/{token}', [InvoiceStudioController::class, 'publicView'])->name('invoices.public');

Route::match(['get', 'post'], '/logout', [LoginController::class, 'destroy'])->name('logout');

Route::middleware('auth')->group(function () {
    Route::get('/subscription/expired', fn (Request $request) => $request->user()->tenant?->isSubscriptionActive()
        ? redirect()->route('dashboard')
        : Inertia::render('Subscription/Expired'))->name('subscription.expired');

    /* ---------------- Super-Admin panel ---------------- */
    Route::prefix('admin')->name('admin.')->middleware('super_admin')->group(function () {
        Route::get('/shops', [SuperAdminController::class, 'index'])->name('shops.index');
        Route::post('/shops', [SuperAdminController::class, 'store'])->name('shops.store');
        Route::put('/shops/{tenant}', [SuperAdminController::class, 'updateSubscription'])->name('shops.update');
        Route::post('/shops/{tenant}/approve', [SuperAdminController::class, 'approve'])->name('shops.approve');
        Route::post('/shops/{tenant}/reject', [SuperAdminController::class, 'reject'])->name('shops.reject');
        Route::post('/shops/{tenant}/paid', [SuperAdminController::class, 'markPaid'])->name('shops.paid');
        Route::put('/shops/{tenant}/permissions', [SuperAdminController::class, 'updatePermissions'])->name('shops.permissions');
        Route::post('/shops/{tenant}/warning', [SuperAdminController::class, 'sendWarning'])->name('shops.warning');
        Route::put('/shops/{tenant}/sms-gateway', [SuperAdminController::class, 'updateShopGateway'])->name('shops.sms-gateway');
        Route::delete('/shops/{tenant}/sms-gateway', [SuperAdminController::class, 'removeShopGateway'])->name('shops.sms-gateway.destroy');
        Route::get('/admins', [SuperAdminUserController::class, 'index'])->name('admins.index');
        Route::post('/admins', [SuperAdminUserController::class, 'store'])->name('admins.store');
        Route::put('/admins/{admin}', [SuperAdminUserController::class, 'update'])->name('admins.update');
        Route::get('/sms', [SuperAdminController::class, 'sms'])->name('sms.index');
        Route::put('/sms', [SuperAdminController::class, 'updatePlatformGateway'])->name('sms.update');
        Route::post('/sms/test', [SuperAdminController::class, 'testPlatformGateway'])->name('sms.test')->middleware('throttle:10,1');

        Route::get('/delivery', [DeliveryPlatformController::class, 'index'])->name('delivery.index');
        Route::put('/delivery/uber', [DeliveryPlatformController::class, 'updateUber'])->name('delivery.uber.update');
        Route::post('/delivery/uber/test', [DeliveryPlatformController::class, 'testUber'])->name('delivery.uber.test')->middleware('throttle:10,1');
        Route::post('/delivery/connections', [DeliveryPlatformController::class, 'storeConnection'])->name('delivery.connections.store');
        Route::put('/delivery/connections/{connection}', [DeliveryPlatformController::class, 'updateConnection'])->name('delivery.connections.update');

        Route::get('/bank-account', [BankAccountController::class, 'edit'])->name('bank-account.edit');
        Route::put('/bank-account', [BankAccountController::class, 'update'])->name('bank-account.update');
        Route::post('/bank-account/publish', [BankAccountController::class, 'publish'])->name('bank-account.publish');

        Route::get('/invoice-designs', [InvoiceDesignController::class, 'index'])->name('invoice-designs.index');
        Route::get('/invoice-designs/create', [InvoiceDesignController::class, 'create'])->name('invoice-designs.create');
        Route::post('/invoice-designs', [InvoiceDesignController::class, 'store'])->name('invoice-designs.store');
        Route::get('/invoice-designs/{design}/edit', [InvoiceDesignController::class, 'edit'])->name('invoice-designs.edit');
        Route::post('/invoice-designs/{design}', [InvoiceDesignController::class, 'update'])->name('invoice-designs.update');
        Route::post('/design-orders/{order}/approve', [InvoiceDesignController::class, 'approveOrder'])->name('design-orders.approve');
        Route::post('/design-orders/{order}/reject', [InvoiceDesignController::class, 'rejectOrder'])->name('design-orders.reject');
        Route::get('/design-orders/{order}/slip', [InvoiceDesignController::class, 'slip'])->name('design-orders.slip');

        Route::get('/invoice-studio', [InvoiceStudioAdminController::class, 'index'])->name('invoice-studio.index');
        Route::post('/invoice-studio/orders/{order}/approve', [InvoiceStudioAdminController::class, 'approveOrder'])->name('invoice-studio.orders.approve');
        Route::post('/invoice-studio/orders/{order}/reject', [InvoiceStudioAdminController::class, 'rejectOrder'])->name('invoice-studio.orders.reject');
        Route::put('/invoice-studio/subscriptions/{subscription}', [InvoiceStudioAdminController::class, 'updateSubscription'])->name('invoice-studio.subscriptions.update');
    });

    /* ---------------- Invoice designs: shops and Invoice Studio users ---------------- */
    Route::prefix('invoice-designs')->name('invoice-designs.')->middleware(['subscription', 'modules'])->group(function () {
        Route::get('/', [InvoiceDesignStoreController::class, 'index'])->name('index');
        Route::post('/{design}/order', [InvoiceDesignStoreController::class, 'order'])->name('order')->middleware('throttle:20,1');
        Route::post('/{design}/use', [InvoiceDesignStoreController::class, 'use'])->name('use');
    });

    /* ---------------- Standalone Invoice Studio (Authenticated Workspace) ---------------- */
    Route::prefix('invoice-studio')->name('invoice-studio.')->group(function () {
        Route::get('/', [InvoiceStudioController::class, 'index'])->name('index');
        Route::get('/create', [InvoiceStudioController::class, 'create'])->name('invoices.create');
        Route::post('/invoices', [InvoiceStudioController::class, 'store'])->name('invoices.store');
        Route::get('/invoices/{invoice}', [InvoiceStudioController::class, 'show'])->name('invoices.show');
        Route::get('/invoices/{invoice}/edit', [InvoiceStudioController::class, 'edit'])->name('invoices.edit');
        Route::put('/invoices/{invoice}', [InvoiceStudioController::class, 'update'])->name('invoices.update');
        Route::post('/invoices/{invoice}/issue', [InvoiceStudioController::class, 'issueDraft'])->name('invoices.issue');
        Route::post('/invoices/{invoice}/payment', [InvoiceStudioController::class, 'recordPayment'])->name('invoices.payment');
        Route::delete('/invoices/{invoice}', [InvoiceStudioController::class, 'destroy'])->name('invoices.destroy');

        Route::get('/branding', [InvoiceProfileController::class, 'edit'])->name('branding.edit');
        Route::put('/branding', [InvoiceProfileController::class, 'update'])->name('branding.update');
        Route::post('/branding/image', [InvoiceProfileController::class, 'uploadImage'])->name('branding.image');
        Route::delete('/branding/image', [InvoiceProfileController::class, 'removeImage'])->name('branding.image.destroy');

        Route::get('/plans', [InvoicePlanController::class, 'index'])->name('plans.index');
        Route::post('/plans/order', [InvoicePlanController::class, 'storeOrder'])->name('plans.order');
    });
});

Route::middleware(['auth', 'shop', 'subscription', 'modules'])->group(function () {
    Route::post('/branch', [PreferenceController::class, 'branch'])->name('branch.switch');
    Route::get('/dashboard', DashboardController::class)->name('dashboard');

    /* ---------------- Connected Multi-Branch Hub ---------------- */
    Route::middleware('role:owner|manager')->group(function () {
        Route::get('/branches/network', [BranchNetworkController::class, 'index'])->name('branches.network');
        Route::put('/branches/{branch}', [BranchNetworkController::class, 'updateBranch'])->name('branches.update')->middleware('role:owner');
    });

    /* ---------------- Manufacturing & Assembly module ---------------- */
    Route::prefix('manufacturing')->name('manufacturing.')->middleware('role:owner|manager')->group(function () {
        Route::get('/', [ManufacturingController::class, 'index'])->name('index');
        Route::post('/bom', [ManufacturingController::class, 'saveBom'])->name('bom.save');
        Route::post('/build', [ManufacturingController::class, 'build'])->name('build');
    });

    /* ---------------- Uber Eats & PickMe Food orders ---------------- */
    Route::prefix('online-orders')->name('online-orders.')->group(function () {
        Route::get('/', [OnlineOrderController::class, 'index'])->name('index');
        Route::get('/count', [OnlineOrderController::class, 'count'])->name('count');
        Route::post('/', [OnlineOrderController::class, 'store'])->name('store');
        Route::post('/{order}/accept', [OnlineOrderController::class, 'accept'])->name('accept');
        Route::post('/{order}/reject', [OnlineOrderController::class, 'reject'])->name('reject');
        Route::post('/{order}/bill', [OnlineOrderController::class, 'bill'])->name('bill');
        Route::post('/{order}/status', [OnlineOrderController::class, 'advance'])->name('status');
    });

    /* ---------------- Shipping & Delivery Dispatch module ---------------- */
    Route::prefix('shipping')->name('shipping.')->group(function () {
        Route::get('/', [ShippingController::class, 'index'])->name('index');
        Route::post('/', [ShippingController::class, 'store'])->name('store');
        Route::patch('/{job}/status', [ShippingController::class, 'updateStatus'])->name('status');
        Route::post('/{job}/expense', [ShippingController::class, 'addExpense'])->name('expense')->middleware('role:owner|manager');
    });

    /* ---------------- POS Billing module ---------------- */
    Route::prefix('pos')->name('pos.')->group(function () {
        Route::get('/', [TerminalController::class, 'show'])->name('terminal');
        Route::get('/catalog', [TerminalController::class, 'catalog'])->name('catalog');
        Route::get('/last-sale', [TerminalController::class, 'lastSale'])->name('last-sale');
        Route::post('/drawer', [TerminalController::class, 'openDrawer'])->name('drawer');
        Route::post('/unlock', [TerminalController::class, 'unlock'])->name('unlock');
        Route::post('/customers/quick', [TerminalController::class, 'quickCustomer'])->name('customers.quick');
        Route::get('/cashiers', [CashierController::class, 'index'])->name('cashiers.index');
        Route::get('/medicines/{product}/substitutes', [TerminalController::class, 'substitutes'])->name('medicines.substitutes');
        Route::post('/prescriptions/upload', [PrescriptionController::class, 'uploadImage'])->name('prescriptions.upload');
        Route::post('/sales', [SaleController::class, 'store'])->name('sales.store');
        Route::post('/sales/sync', [SaleController::class, 'sync'])->name('sales.sync');
        Route::get('/sales', [SaleController::class, 'index'])->name('sales.index');
        Route::get('/sales/{sale}', [SaleController::class, 'show'])->name('sales.show');
        Route::post('/sales/{sale}/return', [SaleController::class, 'returnItems'])->name('sales.return');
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

    /* ---------------- Computer & Tech Shop module ---------------- */
    Route::prefix('computer')->name('computer.')->middleware('feature:computer')->group(function () {
        Route::get('/pc-builder', [PcBuilderController::class, 'index'])->name('pc-builder.index');
        Route::post('/pc-builder', [PcBuilderController::class, 'store'])->name('pc-builder.store');
        Route::patch('/pc-builder/{quote}', [PcBuilderController::class, 'updateStatus'])->name('pc-builder.status');

        Route::get('/repairs', [RepairJobController::class, 'index'])->name('repairs.index');
        Route::post('/repairs', [RepairJobController::class, 'store'])->name('repairs.store');
        Route::put('/repairs/{repair}', [RepairJobController::class, 'update'])->name('repairs.update');

        Route::get('/warranties', [WarrantyController::class, 'index'])->name('warranties.index');
        Route::post('/warranties', [WarrantyController::class, 'store'])->name('warranties.store');
        Route::put('/warranties/{claim}', [WarrantyController::class, 'update'])->name('warranties.update');
    });

    /* ---------------- Vehicle Fleet & Rental module ---------------- */
    Route::prefix('vehicle')->name('vehicle.')->middleware('feature:vehicle_rental')->group(function () {
        Route::get('/rentals', [VehicleRentalController::class, 'index'])->name('rentals.index');
        Route::post('/fleet', [VehicleRentalController::class, 'storeVehicle'])->name('fleet.store');
        Route::put('/fleet/{vehicle}', [VehicleRentalController::class, 'updateVehicle'])->name('fleet.update');
        Route::post('/rentals', [VehicleRentalController::class, 'storeRental'])->name('rentals.store');
        Route::post('/rentals/{rental}/return', [VehicleRentalController::class, 'returnRental'])->name('rentals.return');
        Route::post('/rentals/{rental}/cancel', [VehicleRentalController::class, 'cancelRental'])->name('rentals.cancel');
    });

    /* ---------------- Gym & Fitness Center module ---------------- */
    Route::prefix('gym')->name('gym.')->middleware('feature:gym')->group(function () {
        Route::get('/members', [GymMemberController::class, 'index'])->name('members.index');
        Route::post('/members', [GymMemberController::class, 'store'])->name('members.store');
        Route::put('/members/{member}', [GymMemberController::class, 'update'])->name('members.update');

        Route::get('/schedules', [GymScheduleController::class, 'index'])->name('schedules.index');
        Route::post('/schedules', [GymScheduleController::class, 'store'])->name('schedules.store');
        Route::delete('/schedules/{schedule}', [GymScheduleController::class, 'destroy'])->name('schedules.destroy');

        Route::get('/iot', [GymIotController::class, 'index'])->name('iot.index');
        Route::post('/iot/devices', [GymIotController::class, 'storeDevice'])->name('iot.devices.store');
        Route::delete('/iot/devices/{device}', [GymIotController::class, 'destroyDevice'])->name('iot.devices.destroy');
        Route::post('/iot/simulate', [GymIotController::class, 'simulateCheckin'])->name('iot.simulate');
    });

    /* ---------------- Medical Clinic & Doctor Channeling module ---------------- */
    Route::prefix('clinic')->name('clinic.')->middleware('feature:clinic')->group(function () {
        Route::get('/channeling', [ClinicChannelingController::class, 'index'])->name('channeling.index');
        Route::post('/doctors', [ClinicChannelingController::class, 'storeDoctor'])->name('doctors.store');
        Route::post('/sessions', [ClinicChannelingController::class, 'storeSession'])->name('sessions.store');
        Route::patch('/sessions/{session}/status', [ClinicChannelingController::class, 'updateSessionStatus'])->name('sessions.status');
        Route::post('/appointments', [ClinicChannelingController::class, 'storeAppointment'])->name('appointments.store');
        Route::patch('/appointments/{appointment}/status', [ClinicChannelingController::class, 'updateAppointmentStatus'])->name('appointments.status');
        Route::get('/consultations', [ClinicConsultationController::class, 'index'])->name('consultations.index');
        Route::post('/consultations', [ClinicConsultationController::class, 'store'])->name('consultations.store');
    });

    /* ---------------- Salon, Barber & Spa module ---------------- */
    Route::prefix('salon')->name('salon.')->middleware('feature:salon')->group(function () {
        Route::get('/appointments', [SalonController::class, 'index'])->name('appointments.index');
        Route::post('/appointments', [SalonController::class, 'storeAppointment'])->name('appointments.store');
        Route::patch('/appointments/{appointment}/status', [SalonController::class, 'updateAppointmentStatus'])->name('appointments.status');
        Route::post('/stylists', [SalonController::class, 'storeStylist'])->name('stylists.store');
        Route::put('/stylists/{stylist}', [SalonController::class, 'updateStylist'])->name('stylists.update');
        Route::delete('/stylists/{stylist}', [SalonController::class, 'destroyStylist'])->name('stylists.destroy');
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
        Route::post('/stock/serials', [StockController::class, 'bulkAddSerials'])->name('stock.serials.store');
        Route::get('/barcodes', [BarcodeController::class, 'index'])->name('barcodes.index');
        Route::get('/reorder', [ReorderController::class, 'index'])->name('reorder.index');
        Route::get('/returns', [SupplierReturnController::class, 'index'])->name('returns.index');
        Route::post('/returns', [SupplierReturnController::class, 'store'])->name('returns.store');
        Route::post('/transfers', [BranchNetworkController::class, 'storeTransfer'])->name('transfers.store');
        Route::post('/transfers/{transfer}/receive', [BranchNetworkController::class, 'receiveTransfer'])->name('transfers.receive');
        Route::post('/transfers/{transfer}/cancel', [BranchNetworkController::class, 'cancelTransfer'])->name('transfers.cancel');
    });

    /* ---------------- Finance & Cashbook module ---------------- */
    Route::prefix('finance')->name('finance.')->middleware('role:owner|manager')->group(function () {
        Route::get('/expenses', [ExpenseController::class, 'index'])->name('expenses.index');
        Route::post('/expenses', [ExpenseController::class, 'store'])->name('expenses.store');
        Route::delete('/expenses/{expense}', [ExpenseController::class, 'destroy'])->name('expenses.destroy');
        Route::get('/cheques', [ChequeController::class, 'index'])->name('cheques.index');
        Route::post('/cheques', [ChequeController::class, 'store'])->name('cheques.store');
        Route::patch('/cheques/{cheque}/status', [ChequeController::class, 'updateStatus'])->name('cheques.status');
        Route::get('/dues', [DuesController::class, 'index'])->name('dues.index');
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
        Route::get('/invoice-customizer', [ShopController::class, 'invoiceCustomizer'])->name('invoice-customizer.edit');
        Route::put('/invoice-customizer', [ShopController::class, 'updateInvoiceCustomizer'])->name('invoice-customizer.update')->middleware('role:owner');
        Route::get('/shop', [ShopController::class, 'edit'])->name('shop.edit');
        Route::put('/shop', [ShopController::class, 'update'])->name('shop.update')->middleware('role:owner');
        Route::post('/shop/logo', [ShopController::class, 'uploadLogo'])->name('shop.logo')->middleware('role:owner');
        Route::delete('/shop/logo', [ShopController::class, 'removeLogo'])->name('shop.logo.destroy')->middleware('role:owner');
        Route::post('/shop/invoice-image', [ShopController::class, 'uploadInvoiceImage'])->name('shop.invoice-image')->middleware('role:owner');
        Route::delete('/shop/invoice-image', [ShopController::class, 'removeInvoiceImage'])->name('shop.invoice-image.destroy')->middleware('role:owner');
        Route::get('/sms', [SmsController::class, 'edit'])->name('sms.edit')->middleware('role:owner');
        Route::put('/sms', [SmsController::class, 'update'])->name('sms.update')->middleware('role:owner');
        Route::post('/sms/send', [SmsController::class, 'send'])->name('sms.send')->middleware(['role:owner', 'throttle:20,1']);
        Route::post('/notices/{notice}/dismiss', [SmsController::class, 'dismissNotice'])->name('notices.dismiss');
        Route::get('/users', [UserController::class, 'index'])->name('users.index');
        Route::post('/users', [UserController::class, 'store'])->name('users.store');
        Route::put('/users/{user}', [UserController::class, 'update'])->name('users.update');
        Route::post('/branches', [BranchController::class, 'store'])->name('branches.store')->middleware('role:owner');
        Route::get('/audit-log', [AuditLogController::class, 'index'])->name('audit-log.index')->middleware('role:owner');
        Route::get('/backup', [BackupController::class, 'download'])->name('backup.download')->middleware('role:owner');
        Route::post('/backup/restore', [BackupController::class, 'restore'])->name('backup.restore')->middleware('role:owner');
        Route::post('/sample-data', [SampleDataController::class, 'store'])->name('sample-data.store')->middleware('role:owner');
    });
});
