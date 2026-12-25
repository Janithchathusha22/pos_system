<?php

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Models\Cheque;
use App\Models\Customer;
use App\Models\Grn;
use App\Models\Supplier;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Unified Dues & Credit Control Center (matching PosAcc `Dues` toolbar module):
 *  - Customer Receivables (Credit balance vs Credit limit + 1-click repay / WhatsApp reminder)
 *  - Supplier / Vendor Payables (Balance due + overdue unpaid GRNs + 1-click pay)
 *  - Pending Post-Dated Cheques summary
 */
class DuesController extends Controller
{
    public function index(Request $request): Response
    {
        $customers = Customer::where('balance', '>', 0)
            ->orderByDesc('balance')
            ->get(['id', 'name', 'phone', 'balance', 'credit_limit', 'updated_at'])
            ->map(fn (Customer $c): array => [
                'id' => $c->id,
                'name' => $c->name,
                'phone' => $c->phone,
                'balance' => round((float) $c->balance, 2),
                'credit_limit' => round((float) $c->credit_limit, 2),
                'over_limit' => (float) $c->credit_limit > 0 && (float) $c->balance > (float) $c->credit_limit,
                'last_activity' => $c->updated_at?->toDateString(),
            ]);

        $overdueGrnsBySupplier = Grn::whereIn('payment_status', ['unpaid', 'partial'])
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<', today())
            ->selectRaw('supplier_id, COUNT(*) as overdue_count')
            ->groupBy('supplier_id')
            ->pluck('overdue_count', 'supplier_id');

        $suppliers = Supplier::where('balance_due', '>', 0)
            ->orderByDesc('balance_due')
            ->get(['id', 'name', 'company_name', 'phone', 'balance_due', 'credit_days'])
            ->map(fn (Supplier $s): array => [
                'id' => $s->id,
                'name' => $s->company_name ?: $s->name,
                'contact_name' => $s->name,
                'phone' => $s->phone,
                'balance_due' => round((float) $s->balance_due, 2),
                'credit_days' => (int) ($s->credit_days ?? 0),
                'overdue_grns' => (int) ($overdueGrnsBySupplier[$s->id] ?? 0),
            ]);

        $pdcSummary = Schema::hasTable('cheques')
            ? [
                'customer_pdc' => round((float) Cheque::where('direction', 'received')->whereIn('status', ['pending', 'deposited'])->sum('amount'), 2),
                'supplier_pdc' => round((float) Cheque::where('direction', 'issued')->whereIn('status', ['pending', 'deposited'])->sum('amount'), 2),
            ]
            : ['customer_pdc' => 0, 'supplier_pdc' => 0];

        return Inertia::render('Finance/Dues', [
            'customerDues' => $customers,
            'supplierDues' => $suppliers,
            'stats' => [
                'total_receivable' => round((float) $customers->sum('balance'), 2),
                'customers_count' => $customers->count(),
                'total_payable' => round((float) $suppliers->sum('balance_due'), 2),
                'suppliers_count' => $suppliers->count(),
                'net_position' => round((float) $customers->sum('balance') - (float) $suppliers->sum('balance_due'), 2),
                ...$pdcSummary,
            ],
        ]);
    }
}
