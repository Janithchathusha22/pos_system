<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Category;
use App\Models\ClinicAppointment;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\GymMember;
use App\Models\PcBuildQuote;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\RepairJob;
use App\Models\RestaurantTable;
use App\Models\Sale;
use App\Models\SalonAppointment;
use App\Models\SerialNumber;
use App\Models\StockBatch;
use App\Models\StockLevel;
use App\Models\User;
use App\Models\VehicleRental;
use App\Services\AuditLogger;
use App\Services\Pharmacy\SubstituteFinderService;
use App\Services\Pharmacy\UnitConversionService;
use App\Services\Pos\ShiftService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class TerminalController extends Controller
{
    public function show(Request $request, ShiftService $shifts): Response
    {
        $table = $request->integer('table')
            ? RestaurantTable::find($request->integer('table'))
            : null;

        $quote = ($request->integer('quote') && Schema::hasTable('pc_build_quotes'))
            ? PcBuildQuote::find($request->integer('quote'))
            : null;

        $repair = ($request->integer('repair') && Schema::hasTable('repair_jobs'))
            ? RepairJob::find($request->integer('repair'))
            : null;

        $rental = ($request->integer('rental') && Schema::hasTable('vehicle_rentals'))
            ? VehicleRental::with('vehicle:id,registration_no,make_model')->find($request->integer('rental'))
            : null;

        $gymMember = ($request->integer('gym_member') && Schema::hasTable('gym_members'))
            ? GymMember::find($request->integer('gym_member'))
            : null;

        $clinicAppointment = ($request->integer('clinic_appointment') && Schema::hasTable('clinic_appointments'))
            ? ClinicAppointment::with('doctor:id,name,specialization')->find($request->integer('clinic_appointment'))
            : null;

        $salonAppointment = ($request->integer('salon_appointment') && Schema::hasTable('salon_appointments'))
            ? SalonAppointment::with('stylist:id,name')->find($request->integer('salon_appointment'))
            : null;

        return Inertia::render('Pos/Terminal', [
            'shift' => $shifts->current($request->user())?->only(['id', 'opened_at', 'opening_float']),
            'table' => $table?->only(['id', 'name', 'zone', 'open_order']),
            'quote' => $quote?->only(['id', 'quote_no', 'build_title', 'customer_id', 'customer_name', 'discount', 'assembly_fee', 'items']),
            'repair' => $repair?->only(['id', 'job_no', 'customer_id', 'customer_name', 'device_brand_model', 'final_cost', 'estimated_cost', 'advance_paid']),
            'rental' => $rental ? [
                ...$rental->only(['id', 'rental_no', 'customer_id', 'customer_name', 'rental_days', 'total_amount', 'advance_paid']),
                'vehicle_label' => trim(($rental->vehicle?->registration_no ?? '').' '.($rental->vehicle?->make_model ?? '')),
            ] : null,
            'gymMember' => $gymMember?->only(['id', 'member_code', 'full_name', 'plan_name', 'plan_fee', 'plan_days', 'customer_id']),
            'clinicAppointment' => $clinicAppointment ? [
                ...$clinicAppointment->only(['id', 'appointment_no', 'patient_code', 'patient_name', 'token_no', 'total_fee', 'customer_id']),
                'doctor_name' => $clinicAppointment->doctor?->name,
            ] : null,
            'salonAppointment' => $salonAppointment ? [
                ...$salonAppointment->only(['id', 'booking_no', 'client_name', 'service_name', 'price', 'customer_id']),
                'stylist_name' => $salonAppointment->stylist?->name,
            ] : null,
            'serviceProductId' => ($quote || $repair || $rental || $gymMember || $clinicAppointment || $salonAppointment)
                ? Product::where('type', 'service')->where('is_active', true)->value('id')
                : null,
        ]);
    }

    /**
     * Full branch catalog for the offline-first terminal (cached in IndexedDB via Dexie).
     */
    public function catalog(Request $request, UnitConversionService $unitConverter): JsonResponse
    {
        $user = $request->user();
        $branchId = $user->branch_id;
        $isPharmacy = $user->tenant->hasFeature('pharmacy');

        $levels = StockLevel::where('branch_id', $branchId)->get()
            ->groupBy(fn ($level) => $level->product_id.':'.($level->product_variant_id ?? 0))
            ->map(fn ($group) => (float) $group->sum('quantity'));

        $otherBranches = Branch::where('id', '!=', $branchId)->get(['id', 'name', 'code'])->keyBy('id');
        $otherLevels = $otherBranches->isNotEmpty()
            ? StockLevel::whereIn('branch_id', $otherBranches->keys())
                ->where('quantity', '>', 0)
                ->get(['branch_id', 'product_id', 'quantity'])
                ->groupBy('product_id')
            : collect();

        $serials = SerialNumber::where('branch_id', $branchId)->where('status', 'in_stock')
            ->get(['product_id', 'serial'])
            ->groupBy('product_id')
            ->map(fn ($group) => $group->pluck('serial'));

        $nextBatch = StockBatch::where('branch_id', $branchId)->fefo()->get(['product_id', 'batch_no', 'expiry_date'])
            ->groupBy('product_id')
            ->map(fn ($group) => $group->first()->only(['batch_no', 'expiry_date']));

        $pharmacyBatches = $isPharmacy
            ? ProductBatch::where('branch_id', $branchId)
                ->where('qty_in_base_units', '>', 0)
                ->orderByRaw('expiry_date is null')
                ->orderBy('expiry_date')
                ->orderBy('id')
                ->get()
                ->groupBy('product_id')
            : collect();

        $products = Product::with(['units', 'variants'])
            ->where('is_active', true)
            ->orderBy('id')
            ->get()
            ->map(function (Product $product) use ($levels, $otherLevels, $otherBranches, $serials, $nextBatch, $pharmacyBatches, $isPharmacy, $unitConverter) {
                $batches = ($pharmacyBatches->get($product->id) ?? collect())->map(fn (ProductBatch $b) => [
                    'id' => $b->id,
                    'batch_no' => $b->batch_no,
                    'expiry_date' => $b->expiry_date?->toDateString(),
                    'is_expired' => $b->isExpired(),
                    'days_to_expiry' => $b->expiry_date ? (int) today()->diffInDays($b->expiry_date, false) : null,
                    'qty_in_base_units' => (float) $b->qty_in_base_units,
                    'mrp_per_box' => (float) $b->mrp_per_box,
                    'mrp_per_card' => (float) $b->mrp_per_card,
                    'mrp_per_unit' => (float) $b->mrp_per_unit,
                ])->values();

                $validBatches = $batches->where('is_expired', false)->values();
                $validBaseStock = $isPharmacy && $product->type === 'batch'
                    ? (float) $validBatches->sum('qty_in_base_units')
                    : $levels->get($product->id.':0', 0) + $product->variants->sum(fn ($v) => $levels->get($product->id.':'.$v->id, 0));

                $fefoBatch = $validBatches->first();

                return [
                    'id' => $product->id,
                    'category_id' => $product->category_id,
                    'name' => $product->name,
                    'brand_name' => $product->brand_name,
                    'generic_name' => $product->generic_name,
                    'strength' => $product->strength,
                    'dosage_form' => $product->dosage_form,
                    'rack_location' => $product->rack_location,
                    'drug_schedule' => $product->drug_schedule ?? 'otc',
                    'requires_prescription' => (bool) $product->requires_prescription,
                    'base_unit_name' => $product->base_unit_name ?: $product->base_unit,
                    'units_per_card' => (int) ($product->units_per_card ?: 1),
                    'cards_per_box' => (int) ($product->cards_per_box ?: 1),
                    'allow_loose_selling' => (bool) $product->allow_loose_selling,
                    'sku' => $product->sku,
                    'barcode' => $product->barcode,
                    'type' => $product->type,
                    'base_unit' => $product->base_unit,
                    'sell_price' => $fefoBatch && $fefoBatch['mrp_per_unit'] > 0 ? $fefoBatch['mrp_per_unit'] : (float) $product->sell_price,
                    'wholesale_price' => $product->wholesale_price !== null ? (float) $product->wholesale_price : null,
                    'is_taxable' => $product->is_taxable,
                    'track_stock' => $product->track_stock,
                    'send_to_kitchen' => $product->send_to_kitchen,
                    'warranty_months' => $product->warranty_months,
                    'meta' => $product->meta ?? [],
                    'stock' => $validBaseStock,
                    'other_branches_stock' => ($otherLevels->get($product->id) ?? collect())
                        ->groupBy('branch_id')
                        ->map(fn ($rows, $bId) => [
                            'branch' => $otherBranches->get($bId)?->name ?? 'Branch',
                            'code' => $otherBranches->get($bId)?->code ?? '',
                            'qty' => round((float) $rows->sum('quantity'), 2),
                        ])
                        ->values()
                        ->all(),
                    'stock_formatted' => $isPharmacy ? $unitConverter->formatBreakdown($product, $validBaseStock) : null,
                    'has_expired_only' => $isPharmacy && $validBatches->isEmpty() && $batches->isNotEmpty(),
                    'product_batches' => $batches,
                    'units' => $product->units->map(fn ($unit) => [
                        'id' => $unit->id, 'name' => $unit->name, 'factor' => (float) $unit->factor,
                        'barcode' => $unit->barcode, 'sell_price' => (float) $unit->sell_price,
                    ]),
                    'variants' => $product->variants->map(fn ($variant) => [
                        'id' => $variant->id, 'options' => $variant->options, 'label' => $variant->label(),
                        'barcode' => $variant->barcode, 'sku' => $variant->sku,
                        'sell_price' => (float) $variant->sell_price > 0 ? (float) $variant->sell_price : (float) $product->sell_price,
                        'stock' => $levels->get($product->id.':'.$variant->id, 0),
                    ]),
                    'serials' => $serials->get($product->id, []),
                    'next_batch' => $fefoBatch
                        ? ['batch_no' => $fefoBatch['batch_no'], 'expiry_date' => $fefoBatch['expiry_date']]
                        : $nextBatch->get($product->id),
                ];
            });

        return response()->json([
            'synced_at' => now()->toIso8601String(),
            'products' => $products,
            'categories' => Category::orderBy('sort_order')->get(['id', 'name', 'color']),
            'customers' => Customer::orderBy('name')->get([
                'id', 'name', 'phone', 'age', 'gender', 'nic_no', 'allergies',
                'chronic_conditions', 'next_refill_date', 'balance', 'credit_limit', 'loyalty_points',
            ]),
            'doctors' => $isPharmacy
                ? Doctor::where('is_active', true)->orderBy('name')->get(['id', 'name', 'slmc_reg_no', 'specialization', 'phone'])
                : [],
            'sales_reps' => User::where('tenant_id', $user->tenant_id)->where('is_active', true)->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function substitutes(Request $request, Product $product, SubstituteFinderService $finder): JsonResponse
    {
        return response()->json([
            'product_id' => $product->id,
            'generic_name' => $product->generic_name,
            'strength' => $product->strength,
            'substitutes' => $finder->findFor($product, $request->user()->branch_id),
        ]);
    }

    /**
     * Fetch the latest completed sale receipt in this branch for Alt+P Reprint Last Bill.
     */
    public function lastSale(Request $request): JsonResponse
    {
        $sale = Sale::query()
            ->where('branch_id', $request->user()->branch_id)
            ->where('status', 'completed')
            ->latest('id')
            ->first();

        if (! $sale) {
            return response()->json(['message' => __('No completed sales found to reprint.')], 404);
        }

        return response()->json(['receipt' => SaleController::receipt($sale)]);
    }

    /**
     * Record a No-Sale cash drawer kick (Alt+D) in the Owner Audit Trail.
     */
    public function openDrawer(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user->isManager() && ! $user->hasRole('cashier')) {
            return response()->json(['message' => __('You are not permitted to open the cash drawer.')], 403);
        }

        AuditLogger::record(
            'drawer.opened_no_sale',
            sprintf('No-sale cash drawer opened via Alt+D by %s', $user->name),
            ['branch_id' => $user->branch_id, 'role' => $user->roles->first()?->name],
            'warning',
            User::class,
            $user->id,
            $user,
        );

        return response()->json([
            'opened_at' => now()->toIso8601String(),
            'user' => $user->name,
        ]);
    }

    /**
     * Verify counter lock screen PIN (Alt+L) without losing the active POS cart.
     */
    public function unlock(Request $request): JsonResponse
    {
        $data = $request->validate([
            'pin' => ['required', 'string', 'min:4', 'max:10'],
        ]);

        $user = $request->user();
        $pin = trim($data['pin']);

        $matchedUser = $user->pinMatches($pin) ? $user : null;

        if (! $matchedUser) {
            $matchedUser = User::query()
                ->where('tenant_id', $user->tenant_id)
                ->where('is_active', true)
                ->get()
                ->first(fn (User $candidate) => $candidate->pinMatches($pin) && ($candidate->id === $user->id || $candidate->isManager()));
        }

        if (! $matchedUser) {
            return response()->json(['message' => __('Invalid PIN. Enter your counter PIN or a Manager PIN.')], 422);
        }

        return response()->json([
            'unlocked_by' => $matchedUser->name,
            'unlocked_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * Quick-add a Customer directly from the POS Terminal (F3 / Alt+N) without losing cart state.
     */
    public function quickCustomer(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'credit_limit' => ['nullable', 'numeric', 'min:0'],
        ]);

        $customer = Customer::create([
            'name' => $data['name'],
            'phone' => $data['phone'] ?? null,
            'credit_limit' => $data['credit_limit'] ?? 0,
        ]);

        return response()->json([
            'customer' => $customer->only([
                'id', 'name', 'phone', 'age', 'gender', 'nic_no', 'allergies',
                'chronic_conditions', 'next_refill_date', 'balance', 'credit_limit', 'loyalty_points',
            ]),
        ], 201);
    }
}
