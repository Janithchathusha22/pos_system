<?php

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Models\CashShift;
use App\Models\Expense;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExpenseController extends Controller
{
    private function ensureTable(): void
    {
        if (! Schema::hasTable('expenses')) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_15_110000_create_expenses_table.php',
                '--force' => true,
            ]);
        }
    }

    public function index(Request $request): Response|StreamedResponse
    {
        $this->ensureTable();

        $user = $request->user();
        $branchId = $user->branch_id;
        $from = $request->string('from')->toString() ?: Carbon::today()->startOfMonth()->toDateString();
        $to = $request->string('to')->toString() ?: today()->toDateString();
        $category = $request->string('category')->toString();

        $baseQuery = Expense::with('user:id,name')
            ->where('branch_id', $branchId)
            ->whereDate('expense_date', '>=', $from)
            ->whereDate('expense_date', '<=', $to)
            ->when($category && $category !== 'all', fn ($q) => $q->where('category', $category));

        if ($request->string('export')->toString() === 'csv') {
            $rows = (clone $baseQuery)->orderByDesc('expense_date')->orderByDesc('id')->get();
            $filename = "expenses_{$from}_to_{$to}.csv";

            return response()->streamDownload(function () use ($rows): void {
                $out = fopen('php://output', 'w');
                fwrite($out, "\xEF\xBB\xBF");
                fputcsv($out, ['Date', 'Category', 'Title', 'Payment Method', 'Reference', 'Amount', 'Recorded By', 'Notes']);
                foreach ($rows as $row) {
                    fputcsv($out, [
                        $row->expense_date?->toDateString(),
                        $row->category,
                        $row->title,
                        $row->payment_method,
                        $row->reference ?? '',
                        number_format((float) $row->amount, 2, '.', ''),
                        $row->user?->name ?? '',
                        $row->notes ?? '',
                    ]);
                }
                fclose($out);
            }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
        }

        $totalExpenses = round((float) (clone $baseQuery)->sum('amount'), 2);
        $cashExpenses = round((float) (clone $baseQuery)->where('payment_method', 'cash')->sum('amount'), 2);
        $todayExpenses = round((float) Expense::where('branch_id', $branchId)->whereDate('expense_date', today())->sum('amount'), 2);

        $salesQuery = Sale::where('branch_id', $branchId)
            ->where('status', 'completed')
            ->whereDate('created_at', '>=', $from)
            ->whereDate('created_at', '<=', $to);
        $saleIds = (clone $salesQuery)->select('id');
        $periodRevenue = (float) (clone $salesQuery)->sum('total');
        $periodTax = (float) (clone $salesQuery)->sum('vat') + (float) (clone $salesQuery)->sum('sscl');
        $periodCost = (float) SaleItem::whereIn('sale_id', $saleIds)->selectRaw('sum(cost_price * quantity) as c')->value('c');
        $grossProfit = round($periodRevenue - $periodTax - $periodCost, 2);
        $netProfit = round($grossProfit - $totalExpenses, 2);

        $byCategory = (clone $baseQuery)
            ->selectRaw('category, count(*) as count, sum(amount) as total')
            ->groupBy('category')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($r) => [
                'category' => $r->category,
                'count' => (int) $r->count,
                'total' => round((float) $r->total, 2),
            ]);

        return Inertia::render('Finance/Expenses', [
            'filters' => ['from' => $from, 'to' => $to, 'category' => $category ?: 'all'],
            'categories' => Expense::CATEGORIES,
            'hasOpenShift' => CashShift::where('user_id', $user->id)->where('branch_id', $branchId)->whereNull('closed_at')->exists(),
            'summary' => [
                'gross_profit' => $grossProfit,
                'total_expenses' => $totalExpenses,
                'net_profit' => $netProfit,
                'today_expenses' => $todayExpenses,
                'cash_expenses' => $cashExpenses,
            ],
            'byCategory' => $byCategory,
            'expenses' => $baseQuery->orderByDesc('expense_date')->orderByDesc('id')->paginate(25)->withQueryString(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->ensureTable();
        $user = $request->user();

        $data = $request->validate([
            'expense_date' => ['required', 'date'],
            'category' => ['required', 'string', 'max:48'],
            'title' => ['required', 'string', 'max:160'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'payment_method' => ['required', Rule::in(['cash', 'bank', 'card'])],
            'reference' => ['nullable', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:500'],
            'deduct_from_shift' => ['boolean'],
        ]);

        DB::transaction(function () use ($user, $data): void {
            $shiftId = null;

            if ($data['payment_method'] === 'cash' && (bool) ($data['deduct_from_shift'] ?? false)) {
                $shift = CashShift::where('user_id', $user->id)
                    ->where('branch_id', $user->branch_id)
                    ->whereNull('closed_at')
                    ->lockForUpdate()
                    ->first();

                if ($shift !== null) {
                    $shift->increment('cash_out', (float) $data['amount']);
                    $shiftId = $shift->id;
                }
            }

            $expense = Expense::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'user_id' => $user->id,
                'cash_shift_id' => $shiftId,
                'expense_date' => $data['expense_date'],
                'category' => $data['category'],
                'title' => $data['title'],
                'amount' => round((float) $data['amount'], 2),
                'payment_method' => $data['payment_method'],
                'reference' => $data['reference'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            AuditLogger::record(
                'expense.recorded',
                "Recorded expense: {$expense->title} ({$expense->category}) — {$expense->amount}",
                ['category' => $expense->category, 'amount' => (float) $expense->amount, 'method' => $expense->payment_method],
                'info',
                'expense',
                $expense->id,
                $user,
            );
        });

        return back()->with('success', __('Expense recorded.'));
    }

    public function destroy(Expense $expense): RedirectResponse
    {
        $this->ensureTable();

        DB::transaction(function () use ($expense): void {
            if ($expense->cash_shift_id) {
                $shift = CashShift::whereKey($expense->cash_shift_id)->whereNull('closed_at')->lockForUpdate()->first();
                if ($shift !== null) {
                    $shift->cash_out = max(0, round((float) $shift->cash_out - (float) $expense->amount, 2));
                    $shift->save();
                }
            }

            $summary = "Deleted expense: {$expense->title} ({$expense->amount})";
            $id = $expense->id;
            $amount = (float) $expense->amount;
            $expense->delete();

            AuditLogger::record('expense.deleted', $summary, ['amount' => $amount], 'danger', 'expense', $id);
        });

        return back()->with('success', __('Expense deleted.'));
    }
}
