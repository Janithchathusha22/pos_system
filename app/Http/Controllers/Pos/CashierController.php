<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\CashShift;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Dedicated Cashier Management & Keyboard Shortcut Reference Hub.
 */
class CashierController extends Controller
{
    public function index(Request $request): Response
    {
        $actor = $request->user();
        $tenantId = $actor->tenant_id;
        $todayStart = now()->startOfDay();

        $salesStats = Sale::query()
            ->where('status', 'completed')
            ->where('created_at', '>=', $todayStart)
            ->selectRaw('user_id, COUNT(*) as sales_count, COALESCE(SUM(total), 0) as revenue, COALESCE(SUM(discount), 0) as discounts')
            ->groupBy('user_id')
            ->get()
            ->keyBy('user_id');

        $openShifts = CashShift::query()
            ->whereNull('closed_at')
            ->orderByDesc('opened_at')
            ->get(['id', 'user_id', 'branch_id', 'opened_at', 'opening_float'])
            ->keyBy('user_id');

        $usersQuery = User::with('roles:id,name', 'branch:id,name')
            ->where('tenant_id', $tenantId)
            ->orderBy('name');

        // Cashiers only see their own profile metrics alongside the full shortcut guide; managers/owners see everyone.
        if (! $actor->isManager()) {
            $usersQuery->where('id', $actor->id);
        }

        $cashiers = $usersQuery->get()->map(function (User $u) use ($salesStats, $openShifts) {
            $stats = $salesStats->get($u->id);
            $shift = $openShifts->get($u->id);

            return [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->roles->first()?->name ?? 'cashier',
                'branch_id' => $u->branch_id,
                'branch' => $u->branch?->name,
                'locale' => $u->locale,
                'is_active' => (bool) $u->is_active,
                'has_pin' => $u->pin !== null,
                'today_sales' => (int) ($stats->sales_count ?? 0),
                'today_revenue' => (float) ($stats->revenue ?? 0),
                'today_discounts' => (float) ($stats->discounts ?? 0),
                'open_shift' => $shift ? [
                    'id' => $shift->id,
                    'opened_at' => $shift->opened_at?->toIso8601String(),
                    'opening_float' => (float) $shift->opening_float,
                ] : null,
            ];
        })->values();

        $roles = $actor->hasRole('owner')
            ? ['cashier', 'manager', 'chef', 'receptionist', 'owner']
            : ['cashier', 'chef', 'receptionist'];

        return Inertia::render('Pos/Cashiers', [
            'cashiers' => $cashiers,
            'branches' => Branch::where('tenant_id', $tenantId)->orderBy('name')->get(['id', 'name', 'is_main']),
            'roles' => $roles,
            'canManage' => $actor->isManager(),
        ]);
    }
}
