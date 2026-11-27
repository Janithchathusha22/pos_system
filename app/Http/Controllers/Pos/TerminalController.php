<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\RestaurantTable;
use App\Models\SerialNumber;
use App\Models\StockBatch;
use App\Models\StockLevel;
use App\Services\Pos\ShiftService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TerminalController extends Controller
{
    public function show(Request $request, ShiftService $shifts): Response
    {
        $table = $request->integer('table')
            ? RestaurantTable::find($request->integer('table'))
            : null;

        return Inertia::render('Pos/Terminal', [
            'shift' => $shifts->current($request->user())?->only(['id', 'opened_at', 'opening_float']),
            'table' => $table?->only(['id', 'name', 'zone', 'open_order']),
        ]);
    }

    /**
     * Full branch catalog for the offline-first terminal (cached in IndexedDB via Dexie).
     */
    public function catalog(Request $request): JsonResponse
    {
        $branchId = $request->user()->branch_id;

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

        $products = Product::with(['units', 'variants'])
            ->where('is_active', true)
            ->orderBy('id')
            ->get()
            ->map(fn (Product $product) => [
                'id' => $product->id,
                'category_id' => $product->category_id,
                'name' => $product->name,
                'sku' => $product->sku,
                'barcode' => $product->barcode,
                'type' => $product->type,
                'base_unit' => $product->base_unit,
                'sell_price' => (float) $product->sell_price,
                'wholesale_price' => $product->wholesale_price !== null ? (float) $product->wholesale_price : null,
                'is_taxable' => $product->is_taxable,
                'track_stock' => $product->track_stock,
                'send_to_kitchen' => $product->send_to_kitchen,
                'warranty_months' => $product->warranty_months,
                'stock' => $levels->get($product->id.':0', 0) + $product->variants->sum(fn ($v) => $levels->get($product->id.':'.$v->id, 0)),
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
                'next_batch' => $nextBatch->get($product->id),
            ]);

        return response()->json([
            'synced_at' => now()->toIso8601String(),
            'products' => $products,
            'categories' => Category::orderBy('sort_order')->get(['id', 'name', 'color']),
            'customers' => Customer::orderBy('name')->get(['id', 'name', 'phone', 'balance', 'credit_limit', 'loyalty_points']),
        ]);
    }
}
