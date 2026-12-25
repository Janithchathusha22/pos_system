<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\ControlledDrugLog;
use App\Models\Grn;
use App\Models\Payment;
use App\Models\ProductBatch;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    /**
     * Stream an Excel-friendly UTF-8 BOM CSV file (preserves Sinhala & Tamil characters in Excel).
     *
     * @param  list<string>  $headers
     * @param  iterable<int, list<mixed>>  $rows
     */
    private function streamCsv(string $filename, array $headers, iterable $rows): StreamedResponse
    {
        return response()->streamDownload(function () use ($headers, $rows): void {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $headers);
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function dailySales(Request $request): Response|StreamedResponse
    {
        $user = $request->user();
        $branchFilter = $request->string('branch')->toString() ?: (string) $user->branch_id;
        $from = $request->string('from')->toString() ?: today()->subDays(6)->toDateString();
        $to = $request->string('to')->toString() ?: today()->toDateString();

        $branches = Branch::orderBy('id')->get(['id', 'name', 'code']);

        $salesQuery = Sale::query()
            ->where('status', 'completed')
            ->whereDate('created_at', '>=', $from)
            ->whereDate('created_at', '<=', $to);

        if ($branchFilter !== 'all' || ! $user->isManager()) {
            $targetBranchId = ($user->isManager() && is_numeric($branchFilter))
                ? (int) $branchFilter
                : (int) $user->branch_id;
            $salesQuery->where('branch_id', $targetBranchId);
            $branchFilter = (string) $targetBranchId;
        }

        if ($request->string('export')->toString() === 'csv') {
            $invoices = (clone $salesQuery)
                ->with(['customer:id,name,phone', 'user:id,name', 'salesRep:id,name', 'branch:id,name,code', 'payments'])
                ->latest()
                ->get();

            return $this->streamCsv(
                "daily_sales_vat_{$from}_to_{$to}.csv",
                ['Date/Time', 'Branch', 'Invoice No', 'Customer', 'Phone', 'Order Type', 'Subtotal', 'Discount', 'Service Charge', 'VAT', 'SSCL', 'Total', 'Payments', 'Cashier', 'Sales Rep'],
                $invoices->map(fn (Sale $s) => [
                    $s->created_at?->format('Y-m-d H:i:s'),
                    $s->branch?->name ?? '',
                    $s->invoice_no,
                    $s->customer?->name ?? 'Walk-in',
                    $s->customer?->phone ?? '',
                    $s->order_type,
                    number_format((float) $s->subtotal, 2, '.', ''),
                    number_format((float) $s->discount, 2, '.', ''),
                    number_format((float) $s->service_charge, 2, '.', ''),
                    number_format((float) $s->vat, 2, '.', ''),
                    number_format((float) $s->sscl, 2, '.', ''),
                    number_format((float) $s->total, 2, '.', ''),
                    $s->payments->map(fn ($p) => strtoupper($p->method).': '.number_format((float) $p->amount, 2, '.', ''))->implode(' | '),
                    $s->user?->name ?? '',
                    $s->salesRep?->name ?? $s->user?->name ?? '',
                ])
            );
        }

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

        $byRep = (clone $salesQuery)
            ->with(['salesRep:id,name', 'user:id,name'])
            ->selectRaw('COALESCE(sales_rep_id, user_id) as rep_id, COUNT(*) as sales_count, COALESCE(SUM(total), 0) as revenue')
            ->groupByRaw('COALESCE(sales_rep_id, user_id)')
            ->orderByDesc('revenue')
            ->get()
            ->map(function ($row) {
                $repName = $row->rep_id ? (User::find($row->rep_id)?->name ?? 'Staff') : 'Staff';

                return [
                    'rep_id' => $row->rep_id,
                    'name' => $repName,
                    'sales_count' => (int) $row->sales_count,
                    'revenue' => round((float) $row->revenue, 2),
                ];
            });

        return Inertia::render('Reports/DailySales', [
            'filters' => ['from' => $from, 'to' => $to, 'branch' => $branchFilter],
            'branches' => $branches,
            'summary' => [
                'revenue' => round((float) (clone $salesQuery)->sum('total'), 2),
                'count' => (clone $salesQuery)->count(),
                'discount' => round((float) (clone $salesQuery)->sum('discount'), 2),
                'avg_bill' => (clone $salesQuery)->count() > 0
                    ? round((float) (clone $salesQuery)->sum('total') / (clone $salesQuery)->count(), 2)
                    : 0,
            ],
            'byPayment' => $byPayment,
            'byRep' => $byRep,
            'daily' => $daily,
        ]);
    }

    public function controlledDrugs(Request $request): Response|StreamedResponse
    {
        $branchId = $request->user()->branch_id;
        $from = $request->string('from')->toString() ?: today()->subDays(30)->toDateString();
        $to = $request->string('to')->toString() ?: today()->toDateString();

        $query = ControlledDrugLog::query()
            ->with(['product:id,name,brand_name,generic_name,strength', 'sale:id,invoice_no,status,void_reason,voided_at', 'dispenser:id,name'])
            ->where('branch_id', $branchId)
            ->whereDate('dispensed_at', '>=', $from)
            ->whereDate('dispensed_at', '<=', $to)
            ->latest('dispensed_at');

        if ($request->string('export')->toString() === 'csv') {
            $rows = $query->get();

            return $this->streamCsv(
                "controlled_drugs_register_{$from}_to_{$to}.csv",
                ['Dispensed At', 'Medicine', 'Generic', 'Strength', 'Batch No', 'Quantity', 'Patient', 'Phone', 'NIC', 'Doctor', 'SLMC No', 'Dispenser', 'Invoice No', 'Status'],
                $rows->map(fn (ControlledDrugLog $l) => [
                    $l->dispensed_at?->format('Y-m-d H:i:s'),
                    $l->product?->brand_name ?: $l->product?->translated('name') ?: '',
                    $l->product?->generic_name ?? '',
                    $l->product?->strength ?? '',
                    $l->batch_no ?? '',
                    $l->unit_label ?: (string) $l->qty_in_base_units,
                    $l->patient_name ?? '',
                    $l->patient_phone ?? '',
                    $l->patient_nic ?? '',
                    $l->doctor_name ?? '',
                    $l->slmc_no ?? '',
                    $l->dispenser?->name ?? '',
                    $l->sale?->invoice_no ?? '',
                    $l->sale?->status ?? 'completed',
                ])
            );
        }

        $logs = $query->paginate(40)->withQueryString();

        return Inertia::render('Reports/ControlledDrugs', [
            'filters' => ['from' => $from, 'to' => $to],
            'logs' => $logs,
        ]);
    }

    public function batchExpiry(Request $request): Response|StreamedResponse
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

        if ($request->string('export')->toString() === 'csv') {
            return $this->streamCsv(
                "batch_expiry_{$bucket}_".today()->toDateString().'.csv',
                ['Product', 'Generic', 'Strength', 'Rack', 'Batch No', 'Expiry Date', 'Days Remaining', 'Qty', 'Unit', 'Cost Value', 'MRP Value'],
                $batches->map(fn (array $b) => [
                    $b['product_name'],
                    $b['generic_name'] ?? '',
                    $b['strength'] ?? '',
                    $b['rack_location'] ?? '',
                    $b['batch_no'],
                    $b['expiry_date'] ?? '',
                    $b['days'] ?? '',
                    $b['qty_in_base_units'],
                    $b['base_unit_name'],
                    number_format((float) $b['cost_value'], 2, '.', ''),
                    number_format((float) $b['mrp_value'], 2, '.', ''),
                ])
            );
        }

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

    public function profitMargin(Request $request): Response|StreamedResponse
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

        if ($request->string('export')->toString() === 'csv') {
            return $this->streamCsv(
                "profit_margin_{$from}_to_{$to}.csv",
                ['Product', 'Generic', 'Strength', 'Qty Sold', 'Revenue', 'Cost (COGS)', 'Gross Profit', 'Margin %'],
                $items->map(fn (array $i) => [
                    $i['name'],
                    $i['generic_name'] ?? '',
                    $i['strength'] ?? '',
                    $i['qty_sold'],
                    number_format((float) $i['revenue'], 2, '.', ''),
                    number_format((float) $i['cost'], 2, '.', ''),
                    number_format((float) $i['profit'], 2, '.', ''),
                    $i['margin_pct'].'%',
                ])
            );
        }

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

    public function supplierPayables(Request $request): Response|StreamedResponse
    {
        $suppliers = Supplier::query()
            ->withCount('grns')
            ->orderByDesc('balance_due')
            ->get();

        if ($request->string('export')->toString() === 'csv') {
            return $this->streamCsv(
                'supplier_payables_'.today()->toDateString().'.csv',
                ['Supplier', 'Company', 'Phone', 'Credit Days', 'Total GRNs', 'Balance Due'],
                $suppliers->map(fn (Supplier $s) => [
                    $s->name,
                    $s->company_name ?? '',
                    $s->phone ?? '',
                    $s->credit_days ?? 30,
                    $s->grns_count ?? 0,
                    number_format((float) $s->balance_due, 2, '.', ''),
                ])
            );
        }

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
