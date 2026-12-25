<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InvoicePlanOrder;
use App\Models\InvoiceSubscription;
use App\Models\StandaloneInvoice;
use App\Services\InvoiceStudio\InvoiceQuotaService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Super-Admin control panel for Standalone Invoice Studio users,
 * 30-day plan subscriptions, and bank slip approval queue.
 */
class InvoiceStudioAdminController extends Controller
{
    public function __construct(private readonly InvoiceQuotaService $quota) {}

    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();
        $allowed = $user && ($user->isSuperAdmin() || ($user->hasRole('owner') && app()->isLocal()));
        abort_unless($allowed, 403);
    }

    public function index(Request $request): Response
    {
        $this->authorizeAdmin($request);

        $orders = InvoicePlanOrder::with(['user.invoiceProfile', 'reviewer'])
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 ELSE 1 END")
            ->orderByDesc('id')
            ->get()
            ->map(fn (InvoicePlanOrder $order): array => [
                'id' => $order->id,
                'user_id' => $order->user_id,
                'user_name' => $order->user?->name,
                'user_email' => $order->user?->email,
                'business_name' => $order->user?->invoiceProfile?->business_name,
                'phone' => $order->user?->invoiceProfile?->phone,
                'plan_code' => $order->plan_code,
                'plan_name' => config("invoice_plans.plans.{$order->plan_code}.name", $order->plan_code),
                'amount_lkr' => (float) $order->amount_lkr,
                'invoice_limit' => $order->invoice_limit,
                'duration_days' => $order->duration_days,
                'reference_no' => $order->reference_no,
                'slip_path' => $order->slip_path,
                'note' => $order->note,
                'status' => $order->status,
                'admin_note' => $order->admin_note,
                'reviewer_name' => $order->reviewer?->name,
                'created_at' => $order->created_at?->toDateTimeString(),
                'reviewed_at' => $order->reviewed_at?->toDateTimeString(),
            ]);

        $invoiceCounts = StandaloneInvoice::selectRaw('user_id, COUNT(*) as total_rows, SUM(CASE WHEN status != "draft" THEN 1 ELSE 0 END) as issued_rows')
            ->groupBy('user_id')
            ->get()
            ->keyBy('user_id');

        $subscriptions = InvoiceSubscription::with(['user.invoiceProfile', 'user.tenant'])
            ->orderByDesc('id')
            ->get()
            ->map(function (InvoiceSubscription $sub) use ($invoiceCounts): array {
                $counts = $invoiceCounts->get($sub->user_id);
                $user = $sub->user;

                return [
                    'id' => $sub->id,
                    'user_id' => $sub->user_id,
                    'user_name' => $user?->name,
                    'user_email' => $user?->email,
                    'business_name' => $user?->invoiceProfile?->business_name,
                    'profession' => $user?->invoiceProfile?->profession ?? 'general',
                    'phone' => $user?->invoiceProfile?->phone,
                    'has_shop' => $user?->tenant_id !== null,
                    'shop_name' => $user?->tenant?->name,
                    'plan_code' => $sub->plan_code,
                    'plan_name' => $sub->planMeta()['name'] ?? $sub->plan_code,
                    'invoice_limit' => (int) $sub->invoice_limit,
                    'invoices_used' => (int) $sub->invoices_used,
                    'remaining' => $sub->remainingInvoices(),
                    'lifetime_invoices_issued' => (int) $sub->lifetime_invoices_issued,
                    'issued_rows' => (int) ($counts->issued_rows ?? 0),
                    'status' => $sub->isSuspended() ? 'suspended' : ($sub->isExpired() ? 'expired' : 'active'),
                    'raw_status' => $sub->status,
                    'expires_at' => $sub->expires_at?->toDateString(),
                    'days_left' => $sub->daysLeft(),
                ];
            });

        $approvedRevenue = (float) InvoicePlanOrder::where('status', 'approved')->sum('amount_lkr');

        return Inertia::render('Admin/InvoiceStudio', [
            'orders' => $orders,
            'subscriptions' => $subscriptions,
            'plans' => array_values(config('invoice_plans.plans', [])),
            'stats' => [
                'total_studio_users' => $subscriptions->count(),
                'active_paid_users' => $subscriptions->filter(fn (array $s): bool => $s['plan_code'] !== 'free' && $s['status'] === 'active')->count(),
                'pending_orders' => $orders->where('status', 'pending')->count(),
                'total_invoices_issued' => (int) $subscriptions->sum('lifetime_invoices_issued'),
                'approved_revenue_lkr' => round($approvedRevenue, 2),
            ],
        ]);
    }

    public function approveOrder(Request $request, InvoicePlanOrder $order): RedirectResponse
    {
        $this->authorizeAdmin($request);

        if ($order->status !== 'pending') {
            return back()->with('error', __('This order has already been processed.'));
        }

        $data = $request->validate([
            'admin_note' => ['nullable', 'string', 'max:300'],
        ]);

        DB::transaction(function () use ($request, $order, $data): void {
            $order->update([
                'status' => 'approved',
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'admin_note' => $data['admin_note'] ?? null,
            ]);

            $this->quota->activatePlan(
                $order->user,
                $order->plan_code,
                $order->duration_days,
                $order->invoice_limit,
                $order->id,
            );
        });

        return back()->with('success', __('Order approved! User plan activated for :days days.', ['days' => $order->duration_days]));
    }

    public function rejectOrder(Request $request, InvoicePlanOrder $order): RedirectResponse
    {
        $this->authorizeAdmin($request);

        if ($order->status !== 'pending') {
            return back()->with('error', __('This order has already been processed.'));
        }

        $data = $request->validate([
            'admin_note' => ['nullable', 'string', 'max:300'],
        ]);

        $order->update([
            'status' => 'rejected',
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
            'admin_note' => $data['admin_note'] ?? __('Payment slip could not be verified.'),
        ]);

        return back()->with('success', __('Order rejected.'));
    }

    public function updateSubscription(Request $request, InvoiceSubscription $subscription): RedirectResponse
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'plan_code' => ['nullable', Rule::in(array_keys(config('invoice_plans.plans', [])))],
            'status' => ['nullable', Rule::in(['active', 'suspended', 'expired'])],
            'extend_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'add_invoices' => ['nullable', 'integer', 'min:1', 'max:50000'],
            'reset_used' => ['nullable', 'boolean'],
            'invoice_limit' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'expires_at' => ['nullable', 'date'],
        ]);

        if (! empty($data['plan_code']) && $data['plan_code'] !== $subscription->plan_code) {
            $this->quota->activatePlan($subscription->user, $data['plan_code']);
            $subscription->refresh();
        }

        if (! empty($data['extend_days'])) {
            $this->quota->extendDays($subscription, (int) $data['extend_days']);
            $subscription->refresh();
        }

        if (! empty($data['add_invoices'])) {
            $this->quota->addBonusInvoices($subscription, (int) $data['add_invoices']);
            $subscription->refresh();
        }

        $updates = [];
        if (isset($data['status'])) {
            $updates['status'] = $data['status'];
            if ($data['status'] === 'expired') {
                $updates['expires_at'] = now()->subDay();
            }
        }
        if (! empty($data['reset_used'])) {
            $updates['invoices_used'] = 0;
        }
        if (array_key_exists('invoice_limit', $data) && $data['invoice_limit'] !== null) {
            $updates['invoice_limit'] = (int) $data['invoice_limit'];
        }
        if (array_key_exists('expires_at', $data) && empty($data['extend_days'])) {
            $updates['expires_at'] = $data['expires_at'];
        }

        if (! empty($updates)) {
            $subscription->update($updates);
        }

        return back()->with('success', __('Invoice Studio subscription updated.'));
    }
}
