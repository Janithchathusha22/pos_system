<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\SerialNumber;
use App\Models\StockBatch;
use App\Models\StockMovement;
use App\Services\AuditLogger;
use App\Services\Inventory\StockService;
use App\Services\Pharmacy\UnitConversionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class StockController extends Controller
{
    public function index(Request $request, UnitConversionService $unitConverter): Response
    {
        $user = $request->user();
        $branchId = $user->branch_id;
        $isPharmacy = $user->tenant->hasFeature('pharmacy');
        $hasSerials = $user->tenant->hasFeature('serials') || $user->tenant->hasFeature('computer');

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

        $serials = null;
        $serialSummary = null;
        $serialProducts = [];
        $serialFilters = [
            'serial_search' => trim($request->string('serial_search')->toString()),
            'serial_status' => $request->string('serial_status')->toString() ?: 'all',
            'serial_product_id' => $request->string('serial_product_id')->toString(),
        ];

        if ($hasSerials) {
            $serialSearch = $serialFilters['serial_search'];
            $serialStatus = $serialFilters['serial_status'];
            $serialProductId = $serialFilters['serial_product_id'];

            $serials = SerialNumber::with([
                'product:id,name,sku,warranty_months,cost_price',
                'sale:id,invoice_no,customer_id,created_at',
                'sale.customer:id,name,phone',
            ])
                ->where('branch_id', $branchId)
                ->when($serialStatus && $serialStatus !== 'all', fn ($q) => $q->where('status', $serialStatus))
                ->when($serialProductId !== '', fn ($q) => $q->where('product_id', (int) $serialProductId))
                ->when($serialSearch !== '', function ($q) use ($serialSearch) {
                    $q->where(function ($inner) use ($serialSearch) {
                        $inner->where('serial', 'like', "%{$serialSearch}%")
                            ->orWhere('serial_2', 'like', "%{$serialSearch}%")
                            ->orWhereHas('product', fn ($pq) => $pq->where('sku', 'like', "%{$serialSearch}%")->orWhere('search_text', 'like', '%'.mb_strtolower($serialSearch).'%'))
                            ->orWhereHas('sale', fn ($sq) => $sq->where('invoice_no', 'like', "%{$serialSearch}%"));
                    });
                })
                ->orderByRaw("case when status = 'in_stock' then 0 else 1 end")
                ->latest('id')
                ->paginate(25)
                ->withQueryString()
                ->through(fn (SerialNumber $sn) => [
                    'id' => $sn->id,
                    'serial' => $sn->serial,
                    'serial_2' => $sn->serial_2,
                    'status' => $sn->status,
                    'cost_price' => (float) $sn->cost_price,
                    'product_id' => $sn->product_id,
                    'product_name' => $sn->product?->translated('name') ?? '—',
                    'sku' => $sn->product?->sku,
                    'warranty_months' => (int) ($sn->product?->warranty_months ?? 0),
                    'sale_id' => $sn->sale_id,
                    'invoice_no' => $sn->sale?->invoice_no,
                    'customer_name' => $sn->sale?->customer?->name,
                    'sold_at' => $sn->sold_at?->toDateString(),
                    'created_at' => $sn->created_at?->toDateString(),
                ]);

            $serialSummary = [
                'in_stock' => SerialNumber::where('branch_id', $branchId)->where('status', 'in_stock')->count(),
                'sold' => SerialNumber::where('branch_id', $branchId)->where('status', 'sold')->count(),
                'in_stock_value' => round((float) SerialNumber::where('branch_id', $branchId)->where('status', 'in_stock')->sum('cost_price'), 2),
            ];

            $serialProducts = Product::where('type', 'serial')
                ->where('is_active', true)
                ->orderBy('id')
                ->get(['id', 'name', 'sku', 'cost_price', 'warranty_months'])
                ->map(fn (Product $p) => [
                    'id' => $p->id,
                    'name' => $p->translated('name'),
                    'sku' => $p->sku,
                    'cost_price' => (float) $p->cost_price,
                    'warranty_months' => (int) ($p->warranty_months ?? 0),
                ]);
        }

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
            'serials' => $serials,
            'serialSummary' => $serialSummary,
            'serialProducts' => $serialProducts,
            'serialFilters' => $serialFilters,
            'products' => Product::where('track_stock', true)->whereNotIn('type', ['serial', 'batch'])->orderBy('id')->get(['id', 'name', 'base_unit']),
        ]);
    }

    public function bulkAddSerials(Request $request, StockService $stock): RedirectResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $user->tenant_id)->where('type', 'serial')],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'serials_text' => ['required', 'string', 'max:50000'],
            'note' => ['nullable', 'string', 'max:160'],
        ]);

        $rawTokens = preg_split('/[\r\n,;]+/', $data['serials_text']) ?: [];
        $cleanSerials = array_values(array_unique(array_filter(array_map('trim', $rawTokens))));

        if (count($cleanSerials) === 0) {
            throw ValidationException::withMessages(['serials_text' => __('Enter at least one valid serial number.')]);
        }

        $product = Product::findOrFail($data['product_id']);
        $costPrice = isset($data['cost_price']) && $data['cost_price'] !== '' ? (float) $data['cost_price'] : (float) $product->cost_price;

        DB::transaction(function () use ($user, $product, $cleanSerials, $costPrice, $data, $stock): void {
            $existing = SerialNumber::where('product_id', $product->id)
                ->whereIn('serial', $cleanSerials)
                ->pluck('serial')
                ->all();

            if (count($existing) > 0) {
                throw ValidationException::withMessages([
                    'serials_text' => __('Already exists in inventory: :serials', ['serials' => implode(', ', array_slice($existing, 0, 5))]),
                ]);
            }

            foreach ($cleanSerials as $serial) {
                SerialNumber::create([
                    'branch_id' => $user->branch_id,
                    'product_id' => $product->id,
                    'serial' => $serial,
                    'status' => 'in_stock',
                    'cost_price' => $costPrice,
                ]);
            }

            $stock->adjust($user->branch_id, $product, null, count($cleanSerials), 'IN', [
                'user_id' => $user->id,
                'note' => $data['note'] ?: 'Bulk serial intake ('.count($cleanSerials).' S/Ns)',
            ]);
        });

        AuditLogger::record(
            'stock.serials_added',
            "Bulk added ".count($cleanSerials)." serials to {$product->translated('name')}",
            ['count' => count($cleanSerials), 'cost_price' => $costPrice],
            'info',
            'product',
            $product->id,
            $user,
        );

        return back()->with('success', __(':count serial number(s) added to stock.', ['count' => count($cleanSerials)]));
    }

    public function adjust(Request $request, StockService $stock): RedirectResponse
    {
        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $request->user()->tenant_id)],
            'quantity' => ['required', 'numeric', 'not_in:0'],
            'note' => ['required', 'string', 'max:160'],
        ]);

        $product = Product::findOrFail($data['product_id']);
        $stock->adjust($request->user()->branch_id, $product, null, (float) $data['quantity'], 'ADJUST', ['note' => $data['note']]);

        AuditLogger::record(
            'stock.adjusted',
            "{$product->translated('name')}: ".((float) $data['quantity'] > 0 ? '+' : '')."{$data['quantity']} ({$data['note']})",
            ['product_id' => $product->id, 'delta' => (float) $data['quantity'], 'reason' => $data['note']],
            'warn',
            'product',
            $product->id,
            $request->user(),
        );

        return back()->with('success', __('Stock adjusted.'));
    }
}
