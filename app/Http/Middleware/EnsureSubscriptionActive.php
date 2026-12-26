<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks billing/operations when a tenant's SaaS subscription is suspended or expired.
 * Super-Admins and subscription/logout/admin routes always bypass this gate.
 */
class EnsureSubscriptionActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || $user->isSuperAdmin()) {
            return $next($request);
        }

        if ($request->is('subscription/*', 'logout', 'locale', 'admin/*')) {
            return $next($request);
        }

        $tenant = $user->tenant;
        if ($tenant && ! $tenant->isSubscriptionActive()) {
            if ($request->expectsJson()) {
                return response()->json(['message' => $tenant->isNotApproved()
                    ? __('This shop is not approved yet.')
                    : __('Shop subscription is suspended or expired. Please contact ALTRIX POS to renew.')], 402);
            }

            return redirect()->route('subscription.expired');
        }

        return $next($request);
    }
}
