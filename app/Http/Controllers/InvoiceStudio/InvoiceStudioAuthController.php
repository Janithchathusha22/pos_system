<?php

namespace App\Http\Controllers\InvoiceStudio;

use App\Http\Controllers\Controller;
use App\Models\BankAccount;
use App\Models\InvoiceProfile;
use App\Models\InvoiceSubscription;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

class InvoiceStudioAuthController extends Controller
{
    public function showcase(): Response
    {
        return Inertia::render('InvoiceStudio/Showcase', [
            'plans' => array_values(config('invoice_plans.plans', [])),
            'professions' => array_values(config('invoice_plans.professions', [])),
            'templates' => array_values(config('invoice_plans.templates', [])),
            'colorPalettes' => config('invoice_plans.color_palettes', []),
            'bankPayment' => BankAccount::forBuyers(),
        ]);
    }

    public function showRegister(Request $request): Response
    {
        $selectedProfession = (string) $request->query('profession', 'photography');
        $professions = config('invoice_plans.professions', []);
        if (! isset($professions[$selectedProfession])) {
            $selectedProfession = 'general';
        }

        return Inertia::render('InvoiceStudio/Register', [
            'professions' => array_values($professions),
            'defaultProfession' => $selectedProfession,
            'freePlan' => config('invoice_plans.plans.free'),
        ]);
    }

    public function register(Request $request): SymfonyResponse|RedirectResponse
    {
        $professions = config('invoice_plans.professions', []);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'business_name' => ['required', 'string', 'max:140'],
            'profession' => ['required', Rule::in(array_keys($professions))],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['required', 'email', 'max:120', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'locale' => ['nullable', Rule::in(array_keys(config('industries.locales', ['en' => 'English'])))],
        ]);

        $preset = $professions[$data['profession']] ?? $professions['general'];
        $freePlan = config('invoice_plans.plans.free', ['invoice_limit' => 3]);

        $user = DB::transaction(function () use ($data, $preset, $freePlan): User {
            $user = User::create([
                'tenant_id' => null,
                'branch_id' => null,
                'name' => $data['name'],
                'email' => strtolower(trim($data['email'])),
                'locale' => $data['locale'] ?? 'en',
                'password' => $data['password'],
                'is_active' => true,
            ]);

            InvoiceProfile::create([
                'user_id' => $user->id,
                'business_name' => $data['business_name'],
                'profession' => $data['profession'],
                'heading' => $preset['default_heading'] ?? 'OFFICIAL INVOICE',
                'phone' => $data['phone'] ?? null,
                'email' => strtolower(trim($data['email'])),
                'template' => $preset['default_template'] ?? 'modern',
                'primary_color' => $preset['default_color'] ?? '#0f6a5c',
                'secondary_color' => '#f0fdfa',
                'header_style' => 'solid',
                'invoice_prefix' => 'INV',
                'next_number' => 1,
                'currency' => 'LKR',
                'default_locale' => $data['locale'] ?? 'en',
                'show_logo' => true,
                'show_header_image' => true,
                'show_signature' => true,
            ]);

            InvoiceSubscription::create([
                'user_id' => $user->id,
                'plan_code' => 'free',
                'invoice_limit' => (int) ($freePlan['invoice_limit'] ?? 3),
                'invoices_used' => 0,
                'lifetime_invoices_issued' => 0,
                'status' => 'active',
                'starts_at' => now(),
                'expires_at' => null,
            ]);

            return $user;
        });

        Auth::login($user);
        $request->session()->regenerate();

        $target = route('invoice-studio.index');
        if ($request->header('X-Inertia')) {
            return Inertia::location($target);
        }

        return redirect()->to($target)->with('success', __('Welcome to ALTRIX Invoice Studio! You have 3 free customized invoices ready.'));
    }
}
