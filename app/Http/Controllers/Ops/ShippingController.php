<?php

namespace App\Http\Controllers\Ops;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\Sale;
use App\Models\ShippingJob;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Shipping, Delivery & Dispatch Module (matching PosAcc `Shipping -> Job Form | Add Exp`):
 *  - Delivery / Courier Job Form linked to POS Sales or standalone orders
 *  - Status pipeline (Pending -> Packed -> Dispatched -> Delivered / Returned)
 *  - Add Shipping Expense (`Add Exp`) synced directly with the shop's Finance Expense Cashbook
 */
class ShippingController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $status = $request->string('status')->toString() ?: 'all';

        $query = ShippingJob::with(['sale:id,invoice_no,total', 'branch:id,name,code'])
            ->where('branch_id', $user->branch_id)
            ->latest('id');

        if (in_array($status, ['pending', 'packed', 'dispatched', 'delivered', 'returned'], true)) {
            $query->where('status', $status);
        }

        $jobs = $query->limit(120)->get()->map(fn (ShippingJob $j): array => [
            'id' => $j->id,
            'job_no' => $j->job_no,
            'sale_id' => $j->sale_id,
            'invoice_no' => $j->sale?->invoice_no,
            'recipient_name' => $j->recipient_name,
            'recipient_phone' => $j->recipient_phone,
            'delivery_address' => $j->delivery_address,
            'courier_service' => $j->courier_service,
            'tracking_no' => $j->tracking_no,
            'vehicle_or_rider' => $j->vehicle_or_rider,
            'delivery_charge' => (float) $j->delivery_charge,
            'cod_amount' => (float) $j->cod_amount,
            'shipping_expense' => (float) $j->shipping_expense,
            'status' => $j->status,
            'notes' => $j->notes,
            'created_at' => $j->created_at?->format('Y-m-d H:i'),
            'dispatched_at' => $j->dispatched_at?->format('Y-m-d H:i'),
            'delivered_at' => $j->delivered_at?->format('Y-m-d H:i'),
        ]);

        $recentSales = Sale::with('customer:id,name,phone')
            ->where('branch_id', $user->branch_id)
            ->where('status', 'completed')
            ->latest('id')
            ->limit(40)
            ->get(['id', 'invoice_no', 'customer_id', 'total'])
            ->map(fn (Sale $s): array => [
                'id' => $s->id,
                'invoice_no' => $s->invoice_no,
                'customer_id' => $s->customer_id,
                'customer_name' => $s->customer?->name ?? 'Walk-in Customer',
                'customer_phone' => $s->customer?->phone ?? '',
                'total' => (float) $s->total,
            ]);

        $allBranchJobs = ShippingJob::where('branch_id', $user->branch_id)->get(['status', 'cod_amount', 'shipping_expense']);

        return Inertia::render('Ops/Shipping', [
            'jobs' => $jobs,
            'recentSales' => $recentSales,
            'filters' => ['status' => $status],
            'stats' => [
                'active_jobs' => $allBranchJobs->whereIn('status', ['pending', 'packed', 'dispatched'])->count(),
                'delivered_jobs' => $allBranchJobs->where('status', 'delivered')->count(),
                'pending_cod' => round((float) $allBranchJobs->whereIn('status', ['pending', 'packed', 'dispatched'])->sum('cod_amount'), 2),
                'total_shipping_exp' => round((float) $allBranchJobs->sum('shipping_expense'), 2),
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();
        $tenantId = $user->tenant_id;

        $data = $request->validate([
            'sale_id' => ['nullable', Rule::exists('sales', 'id')->where('tenant_id', $tenantId)],
            'recipient_name' => ['required', 'string', 'max:140'],
            'recipient_phone' => ['nullable', 'string', 'max:40'],
            'delivery_address' => ['required', 'string', 'max:500'],
            'courier_service' => ['nullable', 'string', 'max:120'],
            'tracking_no' => ['nullable', 'string', 'max:80'],
            'vehicle_or_rider' => ['nullable', 'string', 'max:120'],
            'delivery_charge' => ['nullable', 'numeric', 'min:0'],
            'cod_amount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $seq = ShippingJob::where('tenant_id', $tenantId)->count() + 1;
        $jobNo = 'SHP-'.now()->format('ymd').'-'.str_pad((string) $seq, 4, '0', STR_PAD_LEFT);

        $sale = ! empty($data['sale_id']) ? Sale::find($data['sale_id']) : null;

        ShippingJob::create([
            'tenant_id' => $tenantId,
            'branch_id' => $user->branch_id,
            'job_no' => $jobNo,
            'sale_id' => $sale?->id,
            'customer_id' => $sale?->customer_id,
            'recipient_name' => $data['recipient_name'],
            'recipient_phone' => $data['recipient_phone'] ?? null,
            'delivery_address' => $data['delivery_address'],
            'courier_service' => $data['courier_service'] ?? null,
            'tracking_no' => $data['tracking_no'] ?? null,
            'vehicle_or_rider' => $data['vehicle_or_rider'] ?? null,
            'delivery_charge' => round((float) ($data['delivery_charge'] ?? 0), 2),
            'cod_amount' => round((float) ($data['cod_amount'] ?? 0), 2),
            'status' => 'pending',
            'notes' => $data['notes'] ?? null,
            'user_id' => $user->id,
        ]);

        return back()->with('success', __('Shipping Job :no created.', ['no' => $jobNo]));
    }

    public function updateStatus(Request $request, ShippingJob $job): RedirectResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['pending', 'packed', 'dispatched', 'delivered', 'returned'])],
            'tracking_no' => ['nullable', 'string', 'max:80'],
        ]);

        $updates = ['status' => $data['status']];
        if (! empty($data['tracking_no'])) {
            $updates['tracking_no'] = $data['tracking_no'];
        }
        if ($data['status'] === 'dispatched' && ! $job->dispatched_at) {
            $updates['dispatched_at'] = now();
        }
        if ($data['status'] === 'delivered' && ! $job->delivered_at) {
            $updates['delivered_at'] = now();
        }

        $job->update($updates);

        return back()->with('success', __('Shipping Job :no updated to :status.', ['no' => $job->job_no, 'status' => $data['status']]));
    }

    public function addExpense(Request $request, ShippingJob $job): RedirectResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0'],
            'payment_method' => ['nullable', Rule::in(['cash', 'bank', 'card', 'qr'])],
            'note' => ['nullable', 'string', 'max:240'],
        ]);

        DB::transaction(function () use ($user, $job, $data): void {
            $amount = round((float) $data['amount'], 2);
            $job->increment('shipping_expense', $amount);

            if (Schema::hasTable('expenses')) {
                Expense::create([
                    'tenant_id' => $user->tenant_id,
                    'branch_id' => $job->branch_id,
                    'user_id' => $user->id,
                    'category' => 'transport',
                    'title' => "Shipping Expense · {$job->job_no}".(! empty($data['note']) ? " ({$data['note']})" : ''),
                    'amount' => $amount,
                    'payment_method' => $data['payment_method'] ?? 'cash',
                    'expense_date' => today()->toDateString(),
                    'notes' => "Recipient: {$job->recipient_name}",
                ]);
            }

            AuditLogger::record(
                'shipping.expense_added',
                "Added shipping expense {$amount} to {$job->job_no}",
                ['job_no' => $job->job_no, 'amount' => $amount],
                'info',
                'shipping_job',
                $job->id,
                $user,
            );
        });

        return back()->with('success', __('Shipping expense recorded and synced to Cashbook.'));
    }
}
