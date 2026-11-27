<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProductRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\StockLevel;
use App\Services\Inventory\StockService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request): Response
    {
        $branchId = $request->user()->branch_id;

        $products = Product::query()
            ->with('category')
            ->search($request->string('search')->toString())
            ->when($request->integer('category'), fn ($q, $categoryId) => $q->where('category_id', $categoryId))
            ->withSum(['stockLevels as stock' => fn ($q) => $q->where('branch_id', $branchId)], 'quantity')
            ->orderBy('id', 'desc')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (Product $product) => [
                'id' => $product->id,
                'name' => $product->name,
                'sku' => $product->sku,
                'barcode' => $product->barcode,
                'type' => $product->type,
                'base_unit' => $product->base_unit,
                'sell_price' => (float) $product->sell_price,
                'cost_price' => (float) $product->cost_price,
                'stock' => (float) $product->stock,
                'reorder_level' => (float) $product->reorder_level,
                'track_stock' => $product->track_stock,
                'category' => $product->category?->name,
                'is_active' => $product->is_active,
            ]);

        return Inertia::render('Inventory/Products/Index', [
            'products' => $products,
            'categories' => Category::orderBy('sort_order')->get(['id', 'name']),
            'filters' => $request->only('search', 'category'),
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
        DB::transaction(function () use ($request, $product) {
            $product->update($request->productAttributes());
            $this->syncChildren($product, $request);
        });

        return redirect()->route('inventory.products.index')->with('success', __('Product saved.'));
    }

    public function destroy(Product $product): RedirectResponse
    {
        $hasHistory = DB::table('sale_items')->where('product_id', $product->id)->exists();

        $hasHistory ? $product->update(['is_active' => false]) : $product->delete();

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
