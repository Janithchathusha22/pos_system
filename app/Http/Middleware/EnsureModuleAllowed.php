<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks pages and actions of modules the super admin removed from a shop.
 */
class EnsureModuleAllowed
{
    public function handle(Request $request, Closure $next): Response
    {
        foreach ($request->user()?->tenant?->blockedPaths() ?? [] as $path) {
            if ($request->is(ltrim($path, '/'), ltrim($path, '/').'/*')) {
                $message = __('This function is not enabled for your shop. Please contact ALTRIX POS.');

                if ($request->isMethod('GET') && ! $request->expectsJson()) {
                    return redirect()->route('dashboard')->with('error', $message);
                }

                abort(403, $message);
            }
        }

        return $next($request);
    }
}
