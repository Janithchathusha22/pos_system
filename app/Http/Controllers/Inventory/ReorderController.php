<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Product;
use App\Models\StockLevel;
use App\Models\Supplier;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Reorder & Low-Stock Purchase Planner (matching PosAcc `Reorder` toolbar module):
 *  - Shows all products at or below reorder_level across active branch or all connected branches
 *  - Calculates suggested purchase qty & estimated procurement cost
 *  - Exports ready-to-send Supplier Reorder CSV
 */
class ReorderController extends Controller
{
    public function index(Request $request): Response|StreamedResponse
    {
        $user = $request->user();
        $scope = $request->string('scope')->toString() ?: 'branch'; // branch | network
        $branches = Branch::orderBy('id')->get(['id', 'name', 'code']);
        $branchIds = $scope === 'network' ? $branches->pluck('id')->all() : [$user->branch_id];

        $levels = StockLevel::whereIn('branch_id', $branchIds)
            ->selectRaw('product_id, COALESCE(SUM(quantity), 0) as qty')
            ->groupBy('product_id')
            ->pluck('qty', 'product_id');

        $products = Product::where('track_stock', true)
            ->where('is_active', true)
            ->orderBy('id')
            ->get(['id', 'name', 'brand_name', 'strength', 'sku', 'barcode', 'base_unit', 'cost_price', 'sell_price', 'reorder_level']);

        $items = $products
            ->map(function (Product $p) use ($levels, $branchIds): array {
                $stock = round((float) ($levels[$p->id] ?? 0), 3);
                $reorder = round((float) $p->reorder_level * count($branchIds), 3);
                $target = max($reorder * 2, $reorder + 10);
                $suggested = round(max(0, $target - $stock), 2);

                return [
                    'id' => $p->id,
                    'name' => trim(($p->brand_name ?: $p->translated('name')).' '.($p->strength ?? '')),
                    'sku' => $p->sku,
                    'barcode' => $p->barcode,
                    'unit' => $p->base_unit,
                    'stock' => $stock,
                    'reorder_level' => $reorder,
                    'suggested_qty' => $suggested,
                    'cost_price' => (float) $p->cost_price,
                    'sell_price' => (float) $p->sell_price,
                    'est_cost' => round($suggested * (float) $p->cost_price, 2),
                ];
            })
            ->filter(fn (array $row): bool => $row['stock'] <= $row['reorder_level'])
            ->sortBy('stock')
            ->values();

        if ($request->string('export')->toString() === 'csv') {
            return response()->streamDownload(function () use ($items): void {
                $out = fopen('php://output', 'w');
                fwrite($out, "\xEF\xBB\xBF");
                fputcsv($out, ['SKU', 'Barcode', 'Product', 'Unit', 'On Hand', 'Reorder Level', 'Suggested Order Qty', 'Unit Cost', 'Estimated Total Cost']);
                foreach ($items as $row) {
                    fputcsv($out, [
                        $row['sku'],
                        $row['barcode'],
                        $row['name'],
                        $row['unit'],
                        $row['stock'],
                        $row['reorder_level'],
                        $row['suggested_qty'],
                        number_format($row['cost_price'], 2, '.', ''),
                        number_format($row['est_cost'], 2, '.', ''),
                    ]);
                }
                fclose($out);
            }, 'reorder_purchase_plan_'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
        }

        return Inertia::render('Inventory/Reorder', [
            'items' => $items,
            'scope' => $scope,
            'branchesCount' => $branches->count(),
            'suppliersCount' => Supplier::count(),
            'stats' => [
                'low_count' => $items->count(),
                'out_of_stock' => $items->where('stock', '<=', 0)->count(),
                'total_est_cost' => round((float) $items->sum('est_cost'), 2),
            ],
        ]);
    }
}
