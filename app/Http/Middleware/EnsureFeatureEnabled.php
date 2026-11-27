<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route guard for industry modules, e.g. ->middleware('feature:tables').
 */
class EnsureFeatureEnabled
{
    public function handle(Request $request, Closure $next, string $feature): Response
    {
        abort_unless($request->user()?->tenant?->hasFeature($feature), 404);

        return $next($request);
    }
}
