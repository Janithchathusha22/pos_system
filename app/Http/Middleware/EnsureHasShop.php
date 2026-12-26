<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Prevents standalone Invoice Studio users (tenant_id = null) from accessing
 * tenant-scoped POS routes, ensuring strict zero-leak isolation.
 */
class EnsureHasShop
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return redirect()->route('login');
        }

        if ($user->tenant_id === null) {
            if ($request->expectsJson()) {
                return response()->json(['message' => __('This area is reserved for ALTRIX POS shop accounts.')], 403);
            }

            return redirect()->route($user->isSuperAdmin() ? 'admin.shops.index' : 'invoice-studio.index');
        }

        return $next($request);
    }
}
