<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\StockBatch;
use App\Models\StockMovement;
use App\Services\Inventory\StockService;
use App\Services\Pharmacy\UnitConversionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class StockController extends Controller
{
    public function index(Request $request, UnitConversionService $unitConverter): Response
    {
        $user = $request->user();
        $branchId = $user->branch_id;
        $isPharmacy = $user->tenant->hasFeature('pharmacy');

        $pharmacyBatches = $isPharmacy
            ? ProductBatch::with('product:id,name,brand_name,generic_name,strength,rack_location,base_unit_name,units_per_card,cards_per_box')
                ->where('branch_id', $branchId)
                ->where('qty_in_base_units', '>', 0)
                ->orderByRaw('expiry_date is null')
                ->orderBy('expiry_date')
                ->limit(200)
                ->get()
                ->map(fn (ProductBatch $b) => [
                    'id' => $b->id,
                    'product_id' => $b->product_id,
                    'product_name' => $b->product?->brand_name ?: $b->product?->translated('name'),
                    'generic_name' => $b->product?->generic_name,
                    'strength' => $b->product?->strength,
                    'rack_location' => $b->product?->rack_location,
                    'batch_no' => $b->batch_no,
                    'expiry_date' => $b->expiry_date?->toDateString(),
                    'days' => $b->expiry_date ? (int) today()->diffInDays($b->expiry_date, false) : null,
                    'qty_in_base_units' => (float) $b->qty_in_base_units,
                    'stock_formatted' => $b->product ? $unitConverter->formatBreakdown($b->product, (float) $b->qty_in_base_units) : (string) $b->qty_in_base_units,
                    'mrp_per_box' => (float) $b->mrp_per_box,
                    'mrp_per_card' => (float) $b->mrp_per_card,
                    'mrp_per_unit' => (float) $b->mrp_per_unit,
                    'cost_value' => round((float) $b->qty_in_base_units * $b->costPerBaseUnit($b->product), 2),
                ])
            : [];

        return Inertia::render('Inventory/Stock', [
            'movements' => StockMovement::with('product:id,name,base_unit')
                ->where('branch_id', $branchId)
                ->latest('id')
                ->limit(50)
                ->get(),
            'batches' => StockBatch::with('product:id,name,base_unit')
                ->where('branch_id', $branchId)
                ->where('quantity', '>', 0)
                ->orderByRaw('expiry_date is null')
                ->orderBy('expiry_date')
                ->limit(100)
                ->get(),
            'pharmacyBatches' => $pharmacyBatches,
            'products' => Product::where('track_stock', true)->whereNotIn('type', ['serial', 'batch'])->orderBy('id')->get(['id', 'name', 'base_unit']),
        ]);
    }

    public function adjust(Request $request, StockService $stock): RedirectResponse
    {
        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $request->user()->tenant_id)],
            'quantity' => ['required', 'numeric', 'not_in:0'],
            'note' => ['required', 'string', 'max:160'],
        ]);

        $stock->adjust($request->user()->branch_id, Product::findOrFail($data['product_id']), null, (float) $data['quantity'], 'ADJUST', ['note' => $data['note']]);

        return back()->with('success', __('Stock adjusted.'));
    }
}
