<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\TenantOnboarding;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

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

    public function store(Request $request, TenantOnboarding $onboarding): RedirectResponse
    {
        $data = $request->validate([
            'shop_name' => ['required', 'string', 'max:120'],
            'industry' => ['required', Rule::in(array_keys(config('industries.presets')))],
            'locale' => ['required', Rule::in(array_keys(config('industries.locales')))],
            'phone' => ['nullable', 'string', 'max:32'],
            'pharmacy_license_no' => ['nullable', 'string', 'max:64'],
            'owner_name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);

        $owner = $onboarding->onboard($data);

        Auth::login($owner);
        $request->session()->regenerate();

        return redirect()->route('dashboard')->with('success', __('Welcome! Your default manager PIN is 1234 — change it in Settings › Users.'));
    }
}
