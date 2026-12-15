<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Models\Tenant;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Platform Super-Admin Panel: manage multi-tenant shops, plans, trials, renewals, and suspensions.
 */
class SuperAdminController extends Controller
{
    private function ensureColumnsAndAccess(Request $request): void
    {
        if (! Schema::hasColumn('tenants', 'subscription_status')) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_15_220000_add_saas_subscription_and_logo_to_tenants.php',
                '--force' => true,
            ]);
        }

        $user = $request->user();
        $allowed = $user && ($user->isSuperAdmin() || ($user->hasRole('owner') && app()->isLocal()));
        abort_unless($allowed, 403);
    }

    public function index(Request $request): Response
    {
        $this->ensureColumnsAndAccess($request);

        $salesTotals = Sale::withoutGlobalScopes()
            ->where('status', 'completed')
            ->selectRaw('tenant_id, COUNT(*) as sales_count, COALESCE(SUM(total), 0) as total_revenue')
            ->groupBy('tenant_id')
            ->get()
            ->keyBy('tenant_id');

        $tenants = Tenant::query()
            ->withCount(['users', 'branches'])
            ->orderByDesc('id')
            ->get()
            ->map(function (Tenant $tenant) use ($salesTotals) {
                $stats = $salesTotals->get($tenant->id);
                $daysLeft = $tenant->subscription_expires_at
                    ? (int) today()->diffInDays($tenant->subscription_expires_at, false)
                    : null;

                return [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'industry' => $tenant->industry,
                    'phone' => $tenant->phone,
                    'plan' => $tenant->plan ?? 'trial',
                    'subscription_status' => $tenant->subscription_status ?? 'trial',
                    'subscription_expires_at' => $tenant->subscription_expires_at?->toDateString(),
                    'days_left' => $daysLeft,
                    'is_active_sub' => $tenant->isSubscriptionActive(),
                    'users_count' => $tenant->users_count,
                    'branches_count' => $tenant->branches_count,
                    'sales_count' => (int) ($stats->sales_count ?? 0),
                    'total_revenue' => round((float) ($stats->total_revenue ?? 0), 2),
                    'portal_url' => url("/shop/{$tenant->id}/login"),
                    'created_at' => $tenant->created_at?->toDateString(),
                ];
            });

        return Inertia::render('Admin/Shops', [
            'tenants' => $tenants,
            'stats' => [
                'total_shops' => $tenants->count(),
                'active_shops' => $tenants->where('is_active_sub', true)->count(),
                'suspended_or_expired' => $tenants->where('is_active_sub', false)->count(),
                'platform_gmv' => round((float) $tenants->sum('total_revenue'), 2),
            ],
        ]);
    }

    public function updateSubscription(Request $request, Tenant $tenant): RedirectResponse
    {
        $this->ensureColumnsAndAccess($request);

        $data = $request->validate([
            'plan' => ['nullable', Rule::in(['trial', 'starter', 'pro', 'enterprise'])],
            'subscription_status' => ['nullable', Rule::in(['trial', 'active', 'suspended'])],
            'subscription_expires_at' => ['nullable', 'date'],
            'extend_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
        ]);

        $updates = [];
        if (isset($data['plan'])) {
            $updates['plan'] = $data['plan'];
        }
        if (isset($data['subscription_status'])) {
            $updates['subscription_status'] = $data['subscription_status'];
        }
        if (! empty($data['extend_days'])) {
            $base = ($tenant->subscription_expires_at && $tenant->subscription_expires_at->gte(today()))
                ? $tenant->subscription_expires_at
                : today();
            $updates['subscription_expires_at'] = $base->copy()->addDays((int) $data['extend_days'])->toDateString();
            $updates['subscription_status'] = 'active';
            if (($tenant->plan ?? 'trial') === 'trial' && ! isset($updates['plan'])) {
                $updates['plan'] = 'pro';
            }
        } elseif (array_key_exists('subscription_expires_at', $data)) {
            $updates['subscription_expires_at'] = $data['subscription_expires_at'];
        }

        $tenant->update($updates);

        return back()->with('success', __('Subscription updated for :shop.', ['shop' => $tenant->name]));
    }
}
