<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

class LoginController extends Controller
{
    public function create(Request $request, ?Tenant $tenant = null): Response|RedirectResponse
    {
        $lockedTenant = $tenant ?? ($request->integer('shop') ? Tenant::find($request->integer('shop')) : null);

        if (Auth::check() && $lockedTenant && Auth::user()->tenant_id === $lockedTenant->id) {
            return redirect()->route('dashboard');
        }

        return Inertia::render('Auth/Login', [
            'lockedShop' => $lockedTenant?->only(['id', 'name', 'industry', 'phone']),
            'shops' => ($lockedTenant || ! app()->isLocal())
                ? []
                : Tenant::orderBy('name')->get(['id', 'name', 'industry']),
            'isLocal' => app()->isLocal(),
        ]);
    }

    public function store(Request $request): SymfonyResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'tenant_id' => ['nullable', 'integer', 'exists:tenants,id'],
        ]);

        $email = strtolower(trim($credentials['email']));

        // Clear any existing shop session cleanly so switching shops never keeps stale user/tenant state
        if (Auth::check()) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        $candidate = User::where('email', $email)->first();

        if (! empty($credentials['tenant_id']) && $candidate !== null && $candidate->tenant_id !== (int) $credentials['tenant_id']) {
            $selectedShop = Tenant::find((int) $credentials['tenant_id']);
            $actualShop = Tenant::find($candidate->tenant_id);

            throw ValidationException::withMessages([
                'email' => __('This account belongs to ":actual", not ":selected". Select the correct shop or sign in on that shop\'s portal.', [
                    'actual' => $actualShop?->name ?? 'another shop',
                    'selected' => $selectedShop?->name ?? 'selected shop',
                ]),
            ]);
        }

        if (! Auth::attempt(['email' => $email, 'password' => $credentials['password'], 'is_active' => true], $request->boolean('remember'))) {
            throw ValidationException::withMessages(['email' => __('These credentials do not match our records.')]);
        }

        $request->session()->forget('url.intended');
        $request->session()->regenerate();

        $loggedUser = Auth::user();
        $target = match (true) {
            $loggedUser?->tenant_id !== null => route('dashboard'),
            (bool) $loggedUser?->isSuperAdmin() => route('admin.shops.index'),
            default => route('invoice-studio.index'),
        };

        if ($request->header('X-Inertia')) {
            return Inertia::location($target);
        }

        return redirect()->to($target);
    }

    public function destroy(Request $request): SymfonyResponse
    {
        if (Auth::check()) {
            Auth::logout();
        }

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        if ($request->header('X-Inertia')) {
            return Inertia::location(route('login'));
        }

        return redirect()->route('login');
    }
}
