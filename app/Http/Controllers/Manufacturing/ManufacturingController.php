<?php

namespace App\Http\Controllers\Manufacturing;

use App\Http\Controllers\Controller;
use App\Models\ManufacturingBuild;
use App\Models\Product;
use App\Models\StockLevel;
use App\Services\Manufacturing\ManufacturingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Manufacturing Module (matching PosAcc `Manufacturing` menu):
 *  - Assembly Items (BOM definitions)
 *  - Build Items (production runs)
 *  - Auto-Build (1-click max/target auto-assembly + POS auto-build toggle)
 *  - Build Item Report (history + cost breakdown + CSV export)
 */
class ManufacturingController extends Controller
{
    public function index(Request $request, ManufacturingService $service): Response|StreamedResponse
    {
        $user = $request->user();
        $branchId = $user->branch_id;
        $from = $request->string('from')->toString() ?: today()->subDays(30)->toDateString();
        $to = $request->string('to')->toString() ?: today()->toDateString();

        if ($request->string('export')->toString() === 'csv') {
            $rows = ManufacturingBuild::with(['product:id,name,sku,base_unit', 'branch:id,name', 'user:id,name'])
                ->whereDate('built_at', '>=', $from)
                ->whereDate('built_at', '<=', $to)
                ->latest('id')
                ->get();

            return response()->streamDownload(function () use ($rows): void {
                $out = fopen('php://output', 'w');
                fwrite($out, "\xEF\xBB\xBF");
                fputcsv($out, ['Build No', 'Date', 'Branch', 'Finished Item', 'Qty Built', 'Materials Cost', 'Overhead', 'Total Cost', 'Unit Cost', 'Mode', 'By']);
                foreach ($rows as $b) {
                    fputcsv($out, [
                        $b->build_no,
                        $b->built_at?->format('Y-m-d H:i'),
                        $b->branch?->name,
                        $b->product?->translated('name'),
                        $b->quantity_built,
                        $b->materials_cost,
                        $b->overhead_cost,
                        $b->total_cost,
                        $b->unit_cost,
                        $b->is_auto_build ? 'Auto-Build' : 'Manual Build',
                        $b->user?->name,
                    ]);
                }
                fclose($out);
            }, "manufacturing_build_report_{$from}_to_{$to}.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
        }

        $branchLevels = StockLevel::where('branch_id', $branchId)
            ->whereNull('product_variant_id')
            ->pluck('quantity', 'product_id');

        $allProducts = Product::with('recipeItems.ingredient:id,name,sku,base_unit,cost_price')
            ->where('is_active', true)
            ->orderBy('id')
            ->get(['id', 'name', 'brand_name', 'sku', 'type', 'base_unit', 'cost_price', 'assembly_overhead_cost', 'sell_price', 'reorder_level', 'auto_build', 'track_stock']);

        $catalog = $allProducts->map(fn (Product $p): array => [
            'id' => $p->id,
            'name' => $p->brand_name ?: $p->translated('name'),
            'sku' => $p->sku,
            'unit' => $p->base_unit,
            'cost_price' => (float) $p->cost_price,
            'sell_price' => (float) $p->sell_price,
            'stock' => round((float) ($branchLevels[$p->id] ?? 0), 3),
        ]);

        $assemblies = $allProducts
            ->filter(fn (Product $p) => $p->recipeItems->isNotEmpty())
            ->values()
            ->map(function (Product $p) use ($branchLevels, $branchId, $service): array {
                $matCost = $p->recipeItems->sum(fn ($ri) => (float) $ri->quantity * (float) ($ri->ingredient?->cost_price ?? 0));
                $overhead = (float) $p->assembly_overhead_cost;

                return [
                    'id' => $p->id,
                    'name' => $p->brand_name ?: $p->translated('name'),
                    'sku' => $p->sku,
                    'unit' => $p->base_unit,
                    'sell_price' => (float) $p->sell_price,
                    'stock' => round((float) ($branchLevels[$p->id] ?? 0), 3),
                    'reorder_level' => (float) $p->reorder_level,
                    'auto_build' => (bool) $p->auto_build,
                    'overhead_cost' => round($overhead, 2),
                    'materials_cost' => round($matCost, 2),
                    'est_unit_cost' => round($matCost + $overhead, 2),
                    'max_buildable' => $service->maxBuildableAtBranch($p, $branchId),
                    'ingredients' => $p->recipeItems->map(fn ($ri): array => [
                        'ingredient_id' => $ri->ingredient_id,
                        'name' => $ri->ingredient?->translated('name') ?? '—',
                        'unit' => $ri->ingredient?->base_unit ?? 'pcs',
                        'quantity' => (float) $ri->quantity,
                        'unit_cost' => (float) ($ri->ingredient?->cost_price ?? 0),
                        'stock' => round((float) ($branchLevels[$ri->ingredient_id] ?? 0), 3),
                    ])->values()->all(),
                ];
            });

        $builds = ManufacturingBuild::with([
            'product:id,name,brand_name,base_unit',
            'branch:id,name,code',
            'user:id,name',
            'items.ingredient:id,name,base_unit',
        ])
            ->whereDate('built_at', '>=', $from)
            ->whereDate('built_at', '<=', $to)
            ->latest('id')
            ->limit(100)
            ->get()
            ->map(fn (ManufacturingBuild $b): array => [
                'id' => $b->id,
                'build_no' => $b->build_no,
                'product_name' => $b->product?->brand_name ?: $b->product?->translated('name'),
                'unit' => $b->product?->base_unit,
                'branch_name' => $b->branch?->name,
                'quantity_built' => (float) $b->quantity_built,
                'materials_cost' => (float) $b->materials_cost,
                'overhead_cost' => (float) $b->overhead_cost,
                'total_cost' => (float) $b->total_cost,
                'unit_cost' => (float) $b->unit_cost,
                'is_auto_build' => (bool) $b->is_auto_build,
                'user_name' => $b->user?->name,
                'notes' => $b->notes,
                'built_at' => $b->built_at?->format('Y-m-d H:i'),
                'items' => $b->items->map(fn ($it): array => [
                    'name' => $it->ingredient?->translated('name'),
                    'unit' => $it->ingredient?->base_unit,
                    'quantity_used' => (float) $it->quantity_used,
                    'line_cost' => (float) $it->line_cost,
                ]),
            ]);

        return Inertia::render('Manufacturing/Index', [
            'catalog' => $catalog,
            'assemblies' => $assemblies,
            'builds' => $builds,
            'filters' => ['from' => $from, 'to' => $to],
            'stats' => [
                'assemblies_count' => $assemblies->count(),
                'auto_build_count' => $assemblies->where('auto_build', true)->count(),
                'period_builds' => $builds->count(),
                'period_value' => round((float) $builds->sum('total_cost'), 2),
            ],
        ]);
    }

    public function saveBom(Request $request, ManufacturingService $service): RedirectResponse
    {
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'overhead_cost' => ['nullable', 'numeric', 'min:0'],
            'auto_build' => ['nullable', 'boolean'],
            'ingredients' => ['required', 'array', 'min:1'],
            'ingredients.*.ingredient_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'ingredients.*.quantity' => ['required', 'numeric', 'gt:0'],
        ]);

        $product = Product::findOrFail($data['product_id']);
        $service->saveBom(
            $product,
            $data['ingredients'],
            (float) ($data['overhead_cost'] ?? 0),
            (bool) ($data['auto_build'] ?? false),
        );

        return back()->with('success', __('Assembly Bill of Materials saved for :product.', ['product' => $product->translated('name')]));
    }

    public function build(Request $request, ManufacturingService $service): RedirectResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $user->tenant_id)],
            'quantity' => ['required', 'numeric', 'gt:0'],
            'overhead_cost' => ['nullable', 'numeric', 'min:0'],
            'is_auto_build' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $product = Product::findOrFail($data['product_id']);
        $build = $service->build(
            $product,
            (float) $data['quantity'],
            $user->branch_id,
            $user,
            isset($data['overhead_cost']) && $data['overhead_cost'] !== '' ? (float) $data['overhead_cost'] : null,
            (bool) ($data['is_auto_build'] ?? false),
            $data['notes'] ?? null,
        );

        return back()->with('success', __('Production build :no completed! Added :qty :unit to stock.', [
            'no' => $build->build_no,
            'qty' => $build->quantity_built,
            'unit' => $product->base_unit,
        ]));
    }
}
