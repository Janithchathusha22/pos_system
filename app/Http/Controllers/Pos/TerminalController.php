<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\PcBuildQuote;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\RepairJob;
use App\Models\RestaurantTable;
use App\Models\SerialNumber;
use App\Models\StockBatch;
use App\Models\StockLevel;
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

        return Inertia::render('Pos/Terminal', [
            'shift' => $shifts->current($request->user())?->only(['id', 'opened_at', 'opening_float']),
            'table' => $table?->only(['id', 'name', 'zone', 'open_order']),
            'quote' => $quote?->only(['id', 'quote_no', 'build_title', 'customer_id', 'customer_name', 'discount', 'assembly_fee', 'items']),
            'repair' => $repair?->only(['id', 'job_no', 'customer_id', 'customer_name', 'device_brand_model', 'final_cost', 'estimated_cost', 'advance_paid']),
            'serviceProductId' => ($quote || $repair)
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
            ->map(function (Product $product) use ($levels, $serials, $nextBatch, $pharmacyBatches, $isPharmacy, $unitConverter) {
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
}
