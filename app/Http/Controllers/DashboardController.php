<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockBatch;
use App\Models\StockLevel;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $branchId = $user->branch_id;
        $completed = fn () => Sale::where('branch_id', $branchId)->where('status', 'completed');

        $today = $completed()->whereDate('created_at', today());
        $todayIds = (clone $today)->select('id');

        $revenue = (float) (clone $today)->sum('total');
        $cost = (float) SaleItem::whereIn('sale_id', $todayIds)->selectRaw('sum(cost_price * quantity) as cost')->value('cost');

        $last7 = collect(range(6, 0))->map(function (int $daysAgo) use ($completed) {
            $day = Carbon::today()->subDays($daysAgo);

            return ['date' => $day->format('D'), 'total' => round((float) $completed()->whereDate('created_at', $day)->sum('total'), 2)];
        });

        $topProducts = SaleItem::whereIn('sale_id', $completed()->where('created_at', '>=', now()->subDays(30))->select('id'))
            ->selectRaw('product_id, sum(quantity) as qty, sum(line_total) as revenue')
            ->groupBy('product_id')
            ->orderByDesc('revenue')
            ->limit(5)
            ->get()
            ->map(fn ($row) => [
                'name' => Product::translate(Product::find($row->product_id)?->name),
                'qty' => round((float) $row->qty, 2),
                'revenue' => round((float) $row->revenue, 2),
            ]);

        $lowStock = StockLevel::query()
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->where('stock_levels.branch_id', $branchId)
            ->where('products.tenant_id', $user->tenant_id)
            ->where('products.track_stock', true)
            ->whereColumn('stock_levels.quantity', '<=', 'products.reorder_level')
            ->limit(8)
            ->get(['products.name', 'stock_levels.quantity', 'products.reorder_level', 'products.base_unit'])
            ->map(fn ($row) => [
                'name' => Product::translate(json_decode($row->getRawOriginal('name'), true)),
                'quantity' => (float) $row->quantity,
                'reorder_level' => (float) $row->reorder_level,
                'unit' => $row->base_unit,
            ]);

        $expiring = $user->tenant->hasFeature('batches')
            ? StockBatch::with('product')
                ->where('branch_id', $branchId)
                ->where('quantity', '>', 0)
                ->whereNotNull('expiry_date')
                ->whereDate('expiry_date', '<=', today()->addDays(90))
                ->orderBy('expiry_date')
                ->limit(10)
                ->get()
                ->map(fn (StockBatch $batch) => [
                    'name' => $batch->product?->translated('name'),
                    'batch_no' => $batch->batch_no,
                    'expiry_date' => $batch->expiry_date->toDateString(),
                    'days' => (int) today()->diffInDays($batch->expiry_date, false),
                    'quantity' => (float) $batch->quantity,
                ])
            : [];

        return Inertia::render('Dashboard', [
            'stats' => [
                'revenue' => round($revenue, 2),
                'sales_count' => (clone $today)->count(),
                'gross_profit' => round($revenue - (float) (clone $today)->sum('vat') - (float) (clone $today)->sum('sscl') - $cost, 2),
                'tax' => round((float) (clone $today)->sum('vat') + (float) (clone $today)->sum('sscl'), 2),
            ],
            'last7' => $last7,
            'topProducts' => $topProducts,
            'lowStock' => $lowStock,
            'expiring' => $expiring,
            'recentSales' => Sale::where('branch_id', $branchId)->latest()->limit(6)->get(['id', 'invoice_no', 'total', 'status', 'created_at']),
        ]);
    }
}
