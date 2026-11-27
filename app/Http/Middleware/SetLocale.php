<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves the UI language: X-Locale header (API clients) -> signed-in user's preference -> session -> tenant default.
 */
class SetLocale
{
    public function handle(Request $request, Closure $next): Response
    {
        $supported = array_keys(config('industries.locales'));

        $locale = collect([
            $request->header('X-Locale'),
            $request->user()?->locale,
            $request->session()->get('locale'),
            $request->user()?->tenant?->default_locale,
        ])->first(fn ($candidate) => in_array($candidate, $supported, true)) ?? config('app.locale');

        App::setLocale($locale);

        return $next($request);
    }
}
