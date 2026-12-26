<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Rules\SriLankanMobile;
use App\Services\Sms\SuperAdminAlert;
use App\Services\TenantOnboarding;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

/**
 * Shop onboarding wizard: choosing an industry preset configures modules, inventory schema and taxes.
 */
class RegisterShopController extends Controller
{
    public function create(): Response
    {
        return Inertia::render('Auth/Register', [
            'industries' => collect(config('industries.presets'))->map(fn ($preset) => $preset['features']),
            'featureLabels' => config('industries.features'),
        ]);
    }

    public function store(Request $request, TenantOnboarding $onboarding): SymfonyResponse
    {
        $data = $request->validate([
            'shop_name' => ['required', 'string', 'max:120'],
            'industry' => ['required', Rule::in(array_keys(config('industries.presets')))],
            'locale' => ['required', Rule::in(array_keys(config('industries.locales')))],
            'phone' => ['required', 'string', 'max:32', new SriLankanMobile],
            'pharmacy_license_no' => ['nullable', 'string', 'max:64'],
            'owner_name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);

        // Ensure an already-signed-in owner creating a brand-new shop cleanly switches into the new shop session
        if (Auth::check()) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        $owner = DB::transaction(function () use ($data, $onboarding): User {
            $owner = $onboarding->onboard($data);
            // Locked until the super admin approves it; the paid period starts on approval.
            $owner->tenant->update(['subscription_status' => 'pending', 'subscription_expires_at' => null]);

            return $owner;
        });

        // Sent after the page is returned, so a slow SMS provider does not delay the sign-up.
        defer(fn () => app(SuperAdminAlert::class)->signUp($owner->tenant));

        Auth::login($owner);
        $request->session()->forget('url.intended');
        $request->session()->regenerate();

        if ($request->header('X-Inertia')) {
            return Inertia::location(route('dashboard'));
        }

        return redirect()->route('dashboard');
    }
}
