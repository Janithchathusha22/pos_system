<?php

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Models\Cheque;
use App\Models\Customer;
use App\Models\CustomerLedgerEntry;
use App\Models\Supplier;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Cheques & Post-Dated Cheques (PDC) Register:
 *  - Tracks customer cheques received & supplier cheques issued
 *  - Maturity / banking date alerts (today, next 7 days, overdue)
 *  - Deposit, Realize (Clear), and Bounce (Dishonor) lifecycle with automatic customer/supplier balance reversal
 */
class ChequeController extends Controller
{
    public function index(Request $request): Response
    {
        $direction = $request->string('direction')->toString() ?: 'all';
        $status = $request->string('status')->toString() ?: 'all';
        $due = $request->string('due')->toString() ?: 'all';

        $query = Cheque::with([
            'customer:id,name,phone',
            'supplier:id,name,phone',
            'sale:id,invoice_no',
            'branch:id,name,code',
        ])->orderBy('cheque_date')->orderByDesc('id');

        if (in_array($direction, ['received', 'issued'], true)) {
            $query->where('direction', $direction);
        }
        if (in_array($status, ['pending', 'deposited', 'realized', 'bounced', 'cancelled'], true)) {
            $query->where('status', $status);
        }
        if ($due === 'today') {
            $query->whereIn('status', ['pending', 'deposited'])->whereDate('cheque_date', today());
        } elseif ($due === 'week') {
            $query->whereIn('status', ['pending', 'deposited'])
                ->whereDate('cheque_date', '>=', today())
                ->whereDate('cheque_date', '<=', today()->addDays(7));
        } elseif ($due === 'overdue') {
            $query->where('status', 'pending')->whereDate('cheque_date', '<', today());
        }

        $cheques = $query->limit(200)->get()->map(fn (Cheque $c): array => [
            'id' => $c->id,
            'direction' => $c->direction,
            'cheque_no' => $c->cheque_no,
            'bank_name' => $c->bank_name,
            'bank_branch' => $c->bank_branch,
            'cheque_date' => $c->cheque_date?->toDateString(),
            'days_to_maturity' => $c->cheque_date ? (int) today()->diffInDays($c->cheque_date, false) : 0,
            'amount' => (float) $c->amount,
            'status' => $c->status,
            'party_name' => $c->direction === 'received' ? ($c->customer?->name ?? 'Walk-in Customer') : ($c->supplier?->name ?? 'Vendor'),
            'party_phone' => $c->direction === 'received' ? $c->customer?->phone : $c->supplier?->phone,
            'invoice_no' => $c->sale?->invoice_no,
            'branch_name' => $c->branch?->name,
            'notes' => $c->notes,
            'bounced_reason' => $c->bounced_reason,
            'cleared_at' => $c->cleared_at?->format('Y-m-d H:i'),
        ]);

        $allActive = Cheque::whereIn('status', ['pending', 'deposited'])->get(['direction', 'amount', 'cheque_date']);

        return Inertia::render('Finance/Cheques', [
            'cheques' => $cheques,
            'filters' => ['direction' => $direction, 'status' => $status, 'due' => $due],
            'stats' => [
                'pending_received' => round((float) $allActive->where('direction', 'received')->sum('amount'), 2),
                'pending_issued' => round((float) $allActive->where('direction', 'issued')->sum('amount'), 2),
                'due_within_7d' => round((float) $allActive->filter(fn ($c) => $c->cheque_date && $c->cheque_date->lte(today()->addDays(7)))->sum('amount'), 2),
                'bounced_total' => round((float) Cheque::where('status', 'bounced')->sum('amount'), 2),
            ],
            'customers' => Customer::orderBy('name')->get(['id', 'name', 'phone', 'balance']),
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name', 'phone', 'balance_due']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();
        $tenantId = $user->tenant_id;

        $data = $request->validate([
            'direction' => ['required', Rule::in(['received', 'issued'])],
            'cheque_no' => ['required', 'string', 'max:64'],
            'bank_name' => ['required', 'string', 'max:120'],
            'bank_branch' => ['nullable', 'string', 'max:120'],
            'cheque_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'apply_to_balance' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        DB::transaction(function () use ($user, $data): void {
            $cheque = Cheque::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'direction' => $data['direction'],
                'cheque_no' => trim($data['cheque_no']),
                'bank_name' => trim($data['bank_name']),
                'bank_branch' => $data['bank_branch'] ?? null,
                'cheque_date' => $data['cheque_date'],
                'amount' => round((float) $data['amount'], 2),
                'status' => 'pending',
                'customer_id' => $data['direction'] === 'received' ? ($data['customer_id'] ?? null) : null,
                'supplier_id' => $data['direction'] === 'issued' ? ($data['supplier_id'] ?? null) : null,
                'user_id' => $user->id,
                'notes' => $data['notes'] ?? null,
            ]);

            if (! empty($data['apply_to_balance'])) {
                if ($cheque->direction === 'received' && $cheque->customer_id) {
                    $customer = Customer::lockForUpdate()->find($cheque->customer_id);
                    if ($customer) {
                        $customer->balance = round(max(0, (float) $customer->balance - (float) $cheque->amount), 2);
                        $customer->save();

                        CustomerLedgerEntry::create([
                            'customer_id' => $customer->id,
                            'user_id' => $user->id,
                            'type' => 'CREDIT',
                            'amount' => (float) $cheque->amount,
                            'balance_after' => $customer->balance,
                            'note' => "PDC Cheque #{$cheque->cheque_no} ({$cheque->bank_name})",
                        ]);
                    }
                } elseif ($cheque->direction === 'issued' && $cheque->supplier_id) {
                    $supplier = Supplier::lockForUpdate()->find($cheque->supplier_id);
                    if ($supplier) {
                        $supplier->balance_due = round(max(0, (float) $supplier->balance_due - (float) $cheque->amount), 2);
                        $supplier->save();
                    }
                }
            }

            AuditLogger::record(
                'cheque.recorded',
                "Recorded {$cheque->direction} cheque #{$cheque->cheque_no} ({$cheque->bank_name}) for {$cheque->amount}",
                ['cheque_no' => $cheque->cheque_no, 'amount' => (float) $cheque->amount, 'direction' => $cheque->direction],
                'info',
                'cheque',
                $cheque->id,
                $user,
            );
        });

        return back()->with('success', __('Cheque recorded in PDC register.'));
    }

    public function updateStatus(Request $request, Cheque $cheque): RedirectResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'status' => ['required', Rule::in(['pending', 'deposited', 'realized', 'bounced', 'cancelled'])],
            'bounced_reason' => ['nullable', 'string', 'max:255'],
        ]);

        DB::transaction(function () use ($user, $cheque, $data): void {
            $locked = Cheque::lockForUpdate()->findOrFail($cheque->id);
            $oldStatus = $locked->status;
            $newStatus = $data['status'];

            if ($oldStatus === $newStatus) {
                return;
            }

            // If cheque transitions to bounced, reverse party credit so dues remain accurate!
            if ($newStatus === 'bounced' && $oldStatus !== 'bounced') {
                if ($locked->direction === 'received' && $locked->customer_id) {
                    $customer = Customer::lockForUpdate()->find($locked->customer_id);
                    if ($customer) {
                        $customer->balance = round((float) $customer->balance + (float) $locked->amount, 2);
                        $customer->save();

                        CustomerLedgerEntry::create([
                            'customer_id' => $customer->id,
                            'sale_id' => $locked->sale_id,
                            'user_id' => $user->id,
                            'type' => 'DEBIT',
                            'amount' => (float) $locked->amount,
                            'balance_after' => $customer->balance,
                            'note' => "Bounced Cheque #{$locked->cheque_no}".(! empty($data['bounced_reason']) ? " ({$data['bounced_reason']})" : ''),
                        ]);
                    }
                } elseif ($locked->direction === 'issued' && $locked->supplier_id) {
                    $supplier = Supplier::lockForUpdate()->find($locked->supplier_id);
                    if ($supplier) {
                        $supplier->increment('balance_due', (float) $locked->amount);
                    }
                }
            }

            $locked->update([
                'status' => $newStatus,
                'bounced_reason' => $newStatus === 'bounced' ? ($data['bounced_reason'] ?? 'Dishonored by bank') : $locked->bounced_reason,
                'cleared_at' => $newStatus === 'realized' ? now() : $locked->cleared_at,
            ]);

            AuditLogger::record(
                "cheque.{$newStatus}",
                "Cheque #{$locked->cheque_no} marked {$newStatus}",
                ['cheque_no' => $locked->cheque_no, 'old_status' => $oldStatus, 'new_status' => $newStatus],
                $newStatus === 'bounced' ? 'warn' : 'info',
                'cheque',
                $locked->id,
                $user,
            );
        });

        return back()->with('success', __('Cheque status updated to :status.', ['status' => $data['status']]));
    }
}
