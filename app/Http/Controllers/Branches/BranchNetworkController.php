<?php

namespace App\Http\Controllers\Branches;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\BranchTransfer;
use App\Models\CashShift;
use App\Models\Expense;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SerialNumber;
use App\Models\StockLevel;
use App\Models\User;
use App\Services\Inventory\BranchTransferService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Connected Multi-Branch Hub:
 *  - Consolidated HQ real-time performance across all branches
 *  - Cross-branch live stock comparison matrix
 *  - Inter-branch stock transfer dispatch, in-transit tracking, and receipt confirmation
 */
class BranchNetworkController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $tenantId = $user->tenant_id;

        $branches = Branch::orderBy('id')->get();
        $branchIds = $branches->pluck('id')->all();

        $todaySalesByBranch = Sale::where('status', 'completed')
            ->whereDate('created_at', today())
            ->selectRaw('branch_id, COUNT(*) as bills_count, COALESCE(SUM(total), 0) as revenue')
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        $monthSalesByBranch = Sale::where('status', 'completed')
            ->where('created_at', '>=', now()->subDays(30))
            ->selectRaw('branch_id, COALESCE(SUM(total), 0) as revenue')
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        $todayExpByBranch = Schema::hasTable('expenses')
            ? Expense::whereDate('expense_date', today())
                ->selectRaw('branch_id, COALESCE(SUM(amount), 0) as total')
                ->groupBy('branch_id')
                ->get()
                ->keyBy('branch_id')
            : collect();

        $openShiftsByBranch = CashShift::whereNull('closed_at')
            ->selectRaw('branch_id, COUNT(*) as open_count')
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        $staffByBranch = User::where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->selectRaw('branch_id, COUNT(*) as staff_count')
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        $stockLevels = StockLevel::whereIn('branch_id', $branchIds)->get();
        $products = Product::where('track_stock', true)
            ->where('is_active', true)
            ->orderBy('id')
            ->get(['id', 'name', 'brand_name', 'strength', 'sku', 'barcode', 'type', 'base_unit', 'cost_price', 'sell_price', 'reorder_level']);

        $productsById = $products->keyBy('id');

        $stockValueByBranch = [];
        $lowStockByBranch = [];
        $matrixLevels = [];

        foreach ($stockLevels as $lvl) {
            $prod = $productsById->get($lvl->product_id);
            if (! $prod) {
                continue;
            }
            $bId = $lvl->branch_id;
            $qty = (float) $lvl->quantity;
            $matrixLevels[$prod->id][$bId] = round(($matrixLevels[$prod->id][$bId] ?? 0) + $qty, 3);
            if ($qty > 0) {
                $stockValueByBranch[$bId] = ($stockValueByBranch[$bId] ?? 0) + ($qty * (float) $prod->cost_price);
            }
            if ($qty <= (float) $prod->reorder_level) {
                $lowStockByBranch[$bId] = ($lowStockByBranch[$bId] ?? 0) + 1;
            }
        }

        $branchCards = $branches->map(function (Branch $branch) use (
            $todaySalesByBranch,
            $monthSalesByBranch,
            $todayExpByBranch,
            $openShiftsByBranch,
            $staffByBranch,
            $stockValueByBranch,
            $lowStockByBranch,
            $user
        ): array {
            $todayRow = $todaySalesByBranch->get($branch->id);
            $monthRow = $monthSalesByBranch->get($branch->id);
            $expRow = $todayExpByBranch->get($branch->id);

            return [
                'id' => $branch->id,
                'name' => $branch->name,
                'code' => $branch->code,
                'address' => $branch->address,
                'phone' => $branch->phone,
                'is_active' => $branch->is_active ?? true,
                'is_current' => $user->branch_id === $branch->id,
                'today_revenue' => round((float) ($todayRow->revenue ?? 0), 2),
                'today_bills' => (int) ($todayRow->bills_count ?? 0),
                'month_revenue' => round((float) ($monthRow->revenue ?? 0), 2),
                'today_expenses' => round((float) ($expRow->total ?? 0), 2),
                'open_shifts' => (int) ($openShiftsByBranch->get($branch->id)->open_count ?? 0),
                'staff_count' => (int) ($staffByBranch->get($branch->id)->staff_count ?? 0),
                'stock_value' => round((float) ($stockValueByBranch[$branch->id] ?? 0), 2),
                'low_stock_count' => (int) ($lowStockByBranch[$branch->id] ?? 0),
            ];
        });

        $serialsByBranchProduct = SerialNumber::whereIn('branch_id', $branchIds)
            ->where('status', 'in_stock')
            ->get(['branch_id', 'product_id', 'serial'])
            ->groupBy(fn ($s) => $s->branch_id.':'.$s->product_id)
            ->map(fn ($group) => $group->pluck('serial')->values()->all());

        $stockMatrix = $products->map(function (Product $p) use ($branches, $matrixLevels, $serialsByBranchProduct): array {
            $perBranch = [];
            $perBranchSerials = [];
            $totalStock = 0.0;
            foreach ($branches as $b) {
                $q = round((float) ($matrixLevels[$p->id][$b->id] ?? 0), 3);
                $perBranch[$b->id] = $q;
                $totalStock += $q;
                if ($p->type === 'serial') {
                    $perBranchSerials[$b->id] = $serialsByBranchProduct->get($b->id.':'.$p->id, []);
                }
            }

            return [
                'id' => $p->id,
                'name' => trim(($p->brand_name ?: $p->translated('name')).' '.($p->strength ?? '')),
                'sku' => $p->sku,
                'barcode' => $p->barcode,
                'type' => $p->type,
                'unit' => $p->base_unit,
                'cost_price' => (float) $p->cost_price,
                'sell_price' => (float) $p->sell_price,
                'reorder_level' => (float) $p->reorder_level,
                'total_stock' => round($totalStock, 3),
                'branches_stock' => $perBranch,
                'branches_serials' => $perBranchSerials,
            ];
        });

        $transfers = BranchTransfer::with([
            'fromBranch:id,name,code',
            'toBranch:id,name,code',
            'creator:id,name',
            'receiver:id,name',
            'items.product:id,name,brand_name,base_unit',
        ])
            ->latest('id')
            ->limit(60)
            ->get()
            ->map(fn (BranchTransfer $t): array => [
                'id' => $t->id,
                'transfer_no' => $t->transfer_no,
                'from_branch_id' => $t->from_branch_id,
                'from_branch' => $t->fromBranch?->name,
                'to_branch_id' => $t->to_branch_id,
                'to_branch' => $t->toBranch?->name,
                'status' => $t->status,
                'total_cost' => (float) $t->total_cost,
                'notes' => $t->notes,
                'created_by_name' => $t->creator?->name,
                'received_by_name' => $t->receiver?->name,
                'dispatched_at' => $t->dispatched_at?->format('Y-m-d H:i'),
                'received_at' => $t->received_at?->format('Y-m-d H:i'),
                'items' => $t->items->map(fn ($item): array => [
                    'id' => $item->id,
                    'product_name' => $item->product?->brand_name ?: $item->product?->translated('name'),
                    'unit' => $item->product?->base_unit,
                    'quantity' => (float) $item->quantity,
                    'cost_price' => (float) $item->cost_price,
                    'serials' => $item->serials ?? [],
                ]),
            ]);

        return Inertia::render('Branches/Network', [
            'branchCards' => $branchCards,
            'networkStats' => [
                'branches_count' => $branchCards->count(),
                'today_revenue' => round((float) $branchCards->sum('today_revenue'), 2),
                'month_revenue' => round((float) $branchCards->sum('month_revenue'), 2),
                'today_expenses' => round((float) $branchCards->sum('today_expenses'), 2),
                'total_stock_value' => round((float) $branchCards->sum('stock_value'), 2),
                'in_transit_count' => $transfers->where('status', 'in_transit')->count(),
            ],
            'stockMatrix' => $stockMatrix,
            'transfers' => $transfers,
        ]);
    }

    public function updateBranch(Request $request, Branch $branch): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'code' => [
                'required',
                'alpha_num',
                'max:8',
                Rule::unique('branches', 'code')->where('tenant_id', $request->user()->tenant_id)->ignore($branch->id),
            ],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:32'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $branch->update([
            ...$data,
            'code' => strtoupper($data['code']),
            'is_active' => $data['is_active'] ?? true,
        ]);

        return back()->with('success', __('Branch updated.'));
    }

    public function storeTransfer(Request $request, BranchTransferService $service): RedirectResponse
    {
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'from_branch_id' => ['required', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'to_branch_id' => ['required', Rule::exists('branches', 'id')->where('tenant_id', $tenantId)],
            'instant_receive' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:300'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.serials' => ['nullable', 'array'],
            'items.*.serials.*' => ['string', 'max:64'],
            'items.*.batch_no' => ['nullable', 'string', 'max:64'],
            'items.*.expiry_date' => ['nullable', 'date'],
        ]);

        $transfer = $service->dispatch($data, $request->user());

        $msg = $transfer->status === 'received'
            ? __('Transfer :no completed and stock updated in both branches!', ['no' => $transfer->transfer_no])
            : __('Transfer :no dispatched (In Transit). Destination branch can now confirm receipt.', ['no' => $transfer->transfer_no]);

        return back()->with('success', $msg);
    }

    public function receiveTransfer(Request $request, BranchTransfer $transfer, BranchTransferService $service): RedirectResponse
    {
        $service->receive($transfer, $request->user());

        return back()->with('success', __('Transfer :no received into destination branch stock!', ['no' => $transfer->transfer_no]));
    }

    public function cancelTransfer(Request $request, BranchTransfer $transfer, BranchTransferService $service): RedirectResponse
    {
        $service->cancel($transfer, $request->user());

        return back()->with('success', __('Transfer :no cancelled and stock returned to source branch.', ['no' => $transfer->transfer_no]));
    }
}
