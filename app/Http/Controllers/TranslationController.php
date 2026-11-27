<?php

namespace App\Http\Controllers;

use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

/**
 * GET /api/translations/{locale} — UI dictionary for external clients and offline PWA caching.
 */
class TranslationController extends Controller
{
    public function __invoke(string $locale): JsonResponse
    {
        abort_unless(array_key_exists($locale, config('industries.locales')), 404);

        $dictionary = Cache::remember("translations.{$locale}", 3600, fn () => HandleInertiaRequests::translations($locale));

        return response()->json(['locale' => $locale, 'translations' => $dictionary]);
    }
}
