<?php

namespace App\Http\Middleware;

use App\Models\Branch;
use App\Models\DeliveryConnection;
use App\Models\TenantNotice;
use App\Models\User;
use App\Services\InvoiceStudio\InvoiceDesignCatalog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\File;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * @var string
     */
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $tenant = $user?->tenant;
        $locale = App::getLocale();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'locale' => $user->locale,
                    'roles' => $user->getRoleNames()->values()->all(),
                    'is_manager' => $user->isManager(),
                    'is_owner' => $user->hasRole('owner'),
                    'is_super_admin' => $user->isSuperAdmin(),
                    'has_shop' => $user->tenant_id !== null,
                    'has_active_shop' => $user->hasActivePosShop(),
                ] : null,
            ],
            'tenant' => $tenant ? [...$tenant->only([
                'id', 'name', 'industry', 'plan', 'subscription_status', 'subscription_expires_at',
                'currency', 'vat_rate', 'sscl_rate', 'service_charge_rate',
                'prices_include_tax', 'receipt_header', 'receipt_footer', 'phone', 'vat_number',
                'pharmacy_license_no', 'receipt_width', 'logo_path', 'invoice_settings', 'default_locale',
            ]), 'features' => $tenant->effectiveFeatures(), 'invoice_settings' => $this->invoiceSettings($user)] : null,
            'blockedPaths' => $tenant?->blockedPaths() ?? [],
            'deliveryPlatforms' => DeliveryConnection::platformsFor($user),
            'subscriptionDaysLeft' => $tenant?->subscriptionDaysLeft(),
            'notices' => fn () => $tenant
                ? TenantNotice::where('tenant_id', $tenant->id)->whereNull('dismissed_at')->latest('id')->limit(3)->get(['id', 'message'])
                : [],
            'branch' => $user?->branch?->only(['id', 'name', 'code', 'address']),
            'branches' => fn () => ($user && $user->tenant_id !== null) ? Branch::orderBy('name')->get(['id', 'name', 'code']) : [],
            'locale' => $locale,
            'locales' => config('industries.locales'),
            'translations' => fn () => static::translations($locale),
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
            ],
        ];
    }

    /**
     * Invoice settings plus the bought or private design they use, ready to print.
     *
     * @return array<string, mixed>|null
     */
    private function invoiceSettings(User $user): ?array
    {
        $settings = $user->tenant->invoice_settings;
        $design = app(InvoiceDesignCatalog::class)->resolve($settings['template'] ?? null, $user);

        return $design === null ? $settings : [...$settings, 'design' => $design];
    }

    /**
     * @return array<string, string>
     */
    public static function translations(string $locale): array
    {
        $path = lang_path("{$locale}.json");

        return File::exists($path) ? json_decode(File::get($path), true) : [];
    }
}
