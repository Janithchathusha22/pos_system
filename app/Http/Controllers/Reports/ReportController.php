<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Models\ControlledDrugLog;
use App\Models\Grn;
use App\Models\Payment;
use App\Models\ProductBatch;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Supplier;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;

class ReportController extends Controller
{
    public function dailySales(Request $request): Response
    {
        $branchId = $request->user()->branch_id;
        $from = $request->string('from')->toString() ?: today()->subDays(6)->toDateString();
        $to = $request->string('to')->toString() ?: today()->toDateString();

        $salesQuery = Sale::query()
            ->where('branch_id', $branchId)
            ->where('status', 'completed')
            ->whereDate('created_at', '>=', $from)
            ->whereDate('created_at', '<=', $to);

        $saleIds = (clone $salesQuery)->select('id');

        $byPayment = Payment::whereIn('sale_id', $saleIds)
            ->selectRaw('method, sum(amount) as total, count(*) as count')
            ->groupBy('method')
            ->get();

        $daily = (clone $salesQuery)
            ->selectRaw('date(created_at) as day, count(*) as sales_count, sum(total) as revenue, sum(discount) as discount')
            ->groupBy('day')
            ->orderByDesc('day')
            ->get();

        return Inertia::render('Reports/DailySales', [
            'filters' => ['from' => $from, 'to' => $to],
            'summary' => [
                'revenue' => round((float) (clone $salesQuery)->sum('total'), 2),
                'count' => (clone $salesQuery)->count(),
                'discount' => round((float) (clone $salesQuery)->sum('discount'), 2),
                'avg_bill' => (clone $salesQuery)->count() > 0
                    ? round((float) (clone $salesQuery)->sum('total') / (clone $salesQuery)->count(), 2)
                    : 0,
            ],
            'byPayment' => $byPayment,
            'daily' => $daily,
        ]);
    }

    public function controlledDrugs(Request $request): Response
    {
        $branchId = $request->user()->branch_id;
        $from = $request->string('from')->toString() ?: today()->subDays(30)->toDateString();
        $to = $request->string('to')->toString() ?: today()->toDateString();

        $logs = ControlledDrugLog::query()
            ->with(['product:id,name,brand_name,generic_name,strength', 'sale:id,invoice_no,status,void_reason,voided_at', 'dispenser:id,name'])
            ->where('branch_id', $branchId)
            ->whereDate('dispensed_at', '>=', $from)
            ->whereDate('dispensed_at', '<=', $to)
            ->latest('dispensed_at')
            ->paginate(40)
            ->withQueryString();

        return Inertia::render('Reports/ControlledDrugs', [
            'filters' => ['from' => $from, 'to' => $to],
            'logs' => $logs,
        ]);
    }

    public function batchExpiry(Request $request): Response
    {
        $branchId = $request->user()->branch_id;
        $bucket = $request->string('bucket')->toString() ?: 'all';

        $batches = ProductBatch::query()
            ->with('product:id,name,brand_name,generic_name,strength,rack_location,base_unit_name,units_per_card,cards_per_box')
            ->where('branch_id', $branchId)
            ->where('qty_in_base_units', '>', 0)
            ->when($bucket === 'expired', fn ($q) => $q->expired())
            ->when($bucket === '30', fn ($q) => $q->expiringWithin(30, 0))
            ->when($bucket === '90', fn ($q) => $q->expiringWithin(90, 30))
            ->orderBy('expiry_date')
            ->get()
            ->map(function (ProductBatch $b) {
                $days = $b->expiry_date ? (int) today()->diffInDays($b->expiry_date, false) : null;
                $costVal = round((float) $b->qty_in_base_units * $b->costPerBaseUnit($b->product), 2);
                $mrpVal = round((float) $b->qty_in_base_units * (float) $b->mrp_per_unit, 2);

                return [
                    'id' => $b->id,
                    'product_name' => $b->product?->brand_name ?: $b->product?->translated('name'),
                    'generic_name' => $b->product?->generic_name,
                    'strength' => $b->product?->strength,
                    'rack_location' => $b->product?->rack_location,
                    'batch_no' => $b->batch_no,
                    'expiry_date' => $b->expiry_date?->toDateString(),
                    'days' => $days,
                    'qty_in_base_units' => (float) $b->qty_in_base_units,
                    'base_unit_name' => $b->product?->base_unit_name ?: 'unit',
                    'cost_value' => $costVal,
                    'mrp_value' => $mrpVal,
                ];
            });

        return Inertia::render('Reports/BatchExpiry', [
            'bucket' => $bucket,
            'batches' => $batches,
            'totals' => [
                'expired_cost' => round($batches->where('days', '<=', 0)->sum('cost_value'), 2),
                'within_30_cost' => round($batches->filter(fn ($b) => $b['days'] !== null && $b['days'] > 0 && $b['days'] <= 30)->sum('cost_value'), 2),
                'within_90_cost' => round($batches->filter(fn ($b) => $b['days'] !== null && $b['days'] > 30 && $b['days'] <= 90)->sum('cost_value'), 2),
            ],
        ]);
    }

    public function profitMargin(Request $request): Response
    {
        $branchId = $request->user()->branch_id;
        $from = $request->string('from')->toString() ?: Carbon::today()->startOfMonth()->toDateString();
        $to = $request->string('to')->toString() ?: today()->toDateString();

        $saleIds = Sale::where('branch_id', $branchId)
            ->where('status', 'completed')
            ->whereDate('created_at', '>=', $from)
            ->whereDate('created_at', '<=', $to)
            ->select('id');

        $items = SaleItem::with('product:id,name,brand_name,generic_name,strength')
            ->whereIn('sale_id', $saleIds)
            ->selectRaw('product_id, sum(quantity) as qty_sold, sum(line_total) as revenue, sum(cost_price * quantity) as cost')
            ->groupBy('product_id')
            ->orderByDesc('revenue')
            ->get()
            ->map(function ($row) {
                $rev = round((float) $row->revenue, 2);
                $cost = round((float) $row->cost, 2);
                $profit = round($rev - $cost, 2);

                return [
                    'product_id' => $row->product_id,
                    'name' => $row->product?->brand_name ?: $row->product?->translated('name') ?: 'Unknown',
                    'generic_name' => $row->product?->generic_name,
                    'strength' => $row->product?->strength,
                    'qty_sold' => round((float) $row->qty_sold, 2),
                    'revenue' => $rev,
                    'cost' => $cost,
                    'profit' => $profit,
                    'margin_pct' => $rev > 0 ? round(($profit / $rev) * 100, 1) : 0,
                ];
            });

        $totalRev = round($items->sum('revenue'), 2);
        $totalCost = round($items->sum('cost'), 2);
        $totalProfit = round($totalRev - $totalCost, 2);

        return Inertia::render('Reports/ProfitMargin', [
            'filters' => ['from' => $from, 'to' => $to],
            'summary' => [
                'revenue' => $totalRev,
                'cost' => $totalCost,
                'profit' => $totalProfit,
                'margin_pct' => $totalRev > 0 ? round(($totalProfit / $totalRev) * 100, 1) : 0,
            ],
            'items' => $items,
        ]);
    }

    public function supplierPayables(Request $request): Response
    {
        $suppliers = Supplier::query()
            ->withCount('grns')
            ->orderByDesc('balance_due')
            ->get();

        $unpaidGrns = Grn::query()
            ->with('supplier:id,name,company_name')
            ->where('branch_id', $request->user()->branch_id)
            ->where('payment_status', '!=', 'paid')
            ->orderBy('due_date')
            ->limit(30)
            ->get();

        return Inertia::render('Reports/SupplierPayables', [
            'suppliers' => $suppliers,
            'unpaidGrns' => $unpaidGrns,
            'totalPayable' => round((float) $suppliers->sum('balance_due'), 2),
        ]);
    }
}
