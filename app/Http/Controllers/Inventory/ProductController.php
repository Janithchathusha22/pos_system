<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProductRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\StockLevel;
use App\Services\AuditLogger;
use App\Services\Inventory\StockService;
use App\Services\Pharmacy\UnitConversionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request, UnitConversionService $unitConverter): Response
    {
        $user = $request->user();
        $branchId = $user->branch_id;
        $isPharmacy = $user->tenant->hasFeature('pharmacy');

        $products = Product::query()
            ->with('category')
            ->search($request->string('search')->toString())
            ->when($request->integer('category'), fn ($q, $categoryId) => $q->where('category_id', $categoryId))
            ->when($request->string('schedule')->toString(), fn ($q, $sched) => $q->where('drug_schedule', $sched))
            ->withSum(['stockLevels as stock' => fn ($q) => $q->where('branch_id', $branchId)], 'quantity')
            ->when($isPharmacy, fn ($q) => $q
                ->withSum(['productBatches as valid_batch_stock' => fn ($b) => $b->where('branch_id', $branchId)->fefo()], 'qty_in_base_units')
                ->withSum(['productBatches as expired_batch_stock' => fn ($b) => $b->where('branch_id', $branchId)->expired()], 'qty_in_base_units'))
            ->orderBy('id', 'desc')
            ->paginate(25)
            ->withQueryString()
            ->through(function (Product $product) use ($isPharmacy, $unitConverter) {
                $sellableStock = $isPharmacy && $product->type === 'batch'
                    ? (float) ($product->valid_batch_stock ?? 0)
                    : (float) ($product->stock ?? 0);

                return [
                    'id' => $product->id,
                    'name' => $product->name,
                    'brand_name' => $product->brand_name,
                    'generic_name' => $product->generic_name,
                    'strength' => $product->strength,
                    'dosage_form' => $product->dosage_form,
                    'rack_location' => $product->rack_location,
                    'drug_schedule' => $product->drug_schedule ?? 'otc',
                    'sku' => $product->sku,
                    'barcode' => $product->barcode,
                    'type' => $product->type,
                    'base_unit' => $product->base_unit,
                    'base_unit_name' => $product->base_unit_name ?: $product->base_unit,
                    'units_per_card' => (int) ($product->units_per_card ?: 1),
                    'cards_per_box' => (int) ($product->cards_per_box ?: 1),
                    'sell_price' => (float) $product->sell_price,
                    'cost_price' => (float) $product->cost_price,
                    'stock' => $sellableStock,
                    'stock_formatted' => $isPharmacy ? $unitConverter->formatBreakdown($product, $sellableStock) : null,
                    'expired_stock' => $isPharmacy ? (float) ($product->expired_batch_stock ?? 0) : 0,
                    'reorder_level' => (float) $product->reorder_level,
                    'track_stock' => $product->track_stock,
                    'category' => $product->category?->name,
                    'is_active' => $product->is_active,
                ];
            });

        return Inertia::render('Inventory/Products/Index', [
            'products' => $products,
            'categories' => Category::orderBy('sort_order')->get(['id', 'name']),
            'filters' => $request->only('search', 'category', 'schedule'),
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('Inventory/Products/Form', $this->formData(null));
    }

    public function store(ProductRequest $request, StockService $stock): RedirectResponse
    {
        DB::transaction(function () use ($request, $stock) {
            $product = Product::create($request->productAttributes());
            $this->syncChildren($product, $request);

            $opening = (float) $request->input('opening_stock', 0);

            if ($opening > 0 && in_array($product->type, ['standard', 'weighed', 'recipe'], true) && $product->track_stock) {
                $stock->adjust($request->user()->branch_id, $product, null, $opening, 'ADJUST', ['note' => 'Opening stock']);
            }
        });

        return redirect()->route('inventory.products.index')->with('success', __('Product saved.'));
    }

    public function edit(Product $product): Response
    {
        return Inertia::render('Inventory/Products/Form', $this->formData($product->load('units', 'variants', 'recipeItems')));
    }

    public function update(ProductRequest $request, Product $product): RedirectResponse
    {
        $oldCost = (float) $product->cost_price;
        $oldSell = (float) $product->sell_price;

        DB::transaction(function () use ($request, $product) {
            $product->update($request->productAttributes());
            $this->syncChildren($product, $request);
        });

        $newCost = (float) $product->cost_price;
        $newSell = (float) $product->sell_price;

        if (abs($oldSell - $newSell) > 0.001 || abs($oldCost - $newCost) > 0.001) {
            AuditLogger::record(
                'product.price_changed',
                "{$product->translated('name')}: Sell {$oldSell} → {$newSell}, Cost {$oldCost} → {$newCost}",
                [
                    'sku' => $product->sku,
                    'old_sell' => $oldSell,
                    'new_sell' => $newSell,
                    'old_cost' => $oldCost,
                    'new_cost' => $newCost,
                ],
                'warn',
                'product',
                $product->id,
                $request->user(),
            );
        }

        return redirect()->route('inventory.products.index')->with('success', __('Product saved.'));
    }

    public function destroy(Product $product): RedirectResponse
    {
        $hasHistory = DB::table('sale_items')->where('product_id', $product->id)->exists();
        $name = $product->translated('name');
        $sku = $product->sku;
        $id = $product->id;

        $hasHistory ? $product->update(['is_active' => false]) : $product->delete();

        AuditLogger::record(
            'product.deleted',
            $hasHistory ? "Deactivated product {$name} ({$sku})" : "Deleted product {$name} ({$sku})",
            ['sku' => $sku, 'deactivated' => $hasHistory],
            'danger',
            'product',
            $id,
        );

        return back()->with('success', $hasHistory ? __('Product has sales history and was deactivated.') : __('Product deleted.'));
    }

    private function syncChildren(Product $product, ProductRequest $request): void
    {
        $product->units()->delete();
        foreach ($request->input('units', []) as $unit) {
            $product->units()->create($unit);
        }

        $keepVariantIds = [];
        foreach ($request->input('variants', []) as $variant) {
            $variant = [
                ...$variant,
                'cost_price' => $variant['cost_price'] ?? 0,
                'sell_price' => $variant['sell_price'] ?? 0,
            ];
            $record = isset($variant['id'])
                ? $product->variants()->whereKey($variant['id'])->first()
                : null;

            if ($record) {
                $record->update($variant);
            } else {
                $record = $product->variants()->create($variant);
            }

            $keepVariantIds[] = $record->id;
        }
        $product->variants()->whereNotIn('id', $keepVariantIds)
            ->whereNotIn('id', StockLevel::where('quantity', '!=', 0)->whereNotNull('product_variant_id')->select('product_variant_id'))
            ->delete();

        $product->recipeItems()->delete();
        foreach ($request->input('recipe', []) as $line) {
            $product->recipeItems()->create($line);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function formData(?Product $product): array
    {
        return [
            'product' => $product,
            'categories' => Category::orderBy('sort_order')->get(['id', 'name']),
            'ingredients' => Product::where('type', '!=', 'recipe')->orderBy('id')->get(['id', 'name', 'base_unit']),
            'productTypes' => config('industries.product_types'),
        ];
    }
}
