<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Shop profile, VAT / SSCL / service charge, trilingual receipt header & footer and feature flags.
 */
class ShopController extends Controller
{
    public function invoiceCustomizer(Request $request): Response
    {
        $this->ensureInvoiceSettingsColumn();

        return Inertia::render('Settings/InvoiceCustomizer', [
            'settings' => $request->user()->tenant,
            'invoiceTemplates' => array_values(config('invoice_plans.templates', [])),
            'invoiceHeaderStyles' => array_values(config('invoice_plans.header_styles', [])),
            'invoiceColorPalettes' => config('invoice_plans.color_palettes', []),
        ]);
    }

    public function updateInvoiceCustomizer(Request $request): RedirectResponse
    {
        $this->ensureInvoiceSettingsColumn();

        $data = $request->validate([
            'receipt_width' => ['nullable', Rule::in([58, 80])],
            'receipt_header' => ['nullable', 'array'],
            'receipt_header.*' => ['nullable', 'string', 'max:300'],
            'receipt_footer' => ['nullable', 'array'],
            'receipt_footer.*' => ['nullable', 'string', 'max:300'],
            'invoice_settings' => ['required', 'array'],
            'invoice_settings.heading' => ['nullable', 'string', 'max:120'],
            'invoice_settings.subheading' => ['nullable', 'string', 'max:180'],
            'invoice_settings.address' => ['nullable', 'string', 'max:240'],
            'invoice_settings.email' => ['nullable', 'string', 'max:120'],
            'invoice_settings.layout' => ['nullable', Rule::in(['thermal_80', 'thermal_58', 'a4'])],
            'invoice_settings.template' => ['nullable', Rule::in(['classic', 'modern', 'studio', 'minimal', 'bold'])],
            'invoice_settings.header_style' => ['nullable', Rule::in(['solid', 'soft', 'dark', 'minimal'])],
            'invoice_settings.accent_color' => ['nullable', 'string', 'max:20'],
            'invoice_settings.secondary_color' => ['nullable', 'string', 'max:20'],
            'invoice_settings.bank_details' => ['nullable', 'string', 'max:500'],
            'invoice_settings.terms' => ['nullable', 'string', 'max:500'],
            'invoice_settings.show_logo' => ['nullable', 'boolean'],
            'invoice_settings.show_header_image' => ['nullable', 'boolean'],
            'invoice_settings.show_bank_details' => ['nullable', 'boolean'],
            'invoice_settings.show_cashier' => ['nullable', 'boolean'],
            'invoice_settings.show_customer' => ['nullable', 'boolean'],
            'invoice_settings.show_signature' => ['nullable', 'boolean'],
        ]);

        $tenant = $request->user()->tenant;
        if (isset($data['features'])) {
            // Functions removed by the super admin cannot be turned back on by the owner.
            $data['features'] = array_values(array_diff($data['features'], $tenant->blocked_features ?? []));
        }
        $existingInv = $tenant->invoice_settings ?? [];

        foreach (['header_image_path', 'signature_image_path'] as $imgKey) {
            if (! empty($existingInv[$imgKey])) {
                $data['invoice_settings'][$imgKey] = $existingInv[$imgKey];
            }
        }

        if (($data['invoice_settings']['layout'] ?? null) === 'thermal_58') {
            $data['receipt_width'] = 58;
        } elseif (($data['invoice_settings']['layout'] ?? null) === 'thermal_80') {
            $data['receipt_width'] = 80;
        } elseif (empty($data['receipt_width'])) {
            $data['receipt_width'] = $tenant->receipt_width;
        }

        $tenant->update($data);

        AuditLogger::record(
            'shop.invoice_customized',
            "Customized invoice design (layout: {$data['invoice_settings']['layout']}, template: ".($data['invoice_settings']['template'] ?? 'classic').')',
            [
                'layout' => $data['invoice_settings']['layout'] ?? null,
                'template' => $data['invoice_settings']['template'] ?? null,
                'header_style' => $data['invoice_settings']['header_style'] ?? null,
                'accent_color' => $data['invoice_settings']['accent_color'] ?? null,
            ],
            'info',
            'tenant',
            $request->user()->tenant_id,
            $request->user(),
        );

        return back()->with('success', __('Invoice design saved!'));
    }

    public function edit(Request $request): Response
    {
        $this->ensureInvoiceSettingsColumn();

        return Inertia::render('Settings/Shop', [
            'settings' => $request->user()->tenant,
            'featureLabels' => collect(config('industries.features'))->except($request->user()->tenant->blocked_features ?? []),
            'industries' => array_keys(config('industries.presets')),
            'dbDriver' => config('database.default'),
            'invoiceTemplates' => array_values(config('invoice_plans.templates', [])),
            'invoiceHeaderStyles' => array_values(config('invoice_plans.header_styles', [])),
            'invoiceColorPalettes' => config('invoice_plans.color_palettes', []),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $this->ensureInvoiceSettingsColumn();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'vat_number' => ['nullable', 'string', 'max:32'],
            'pharmacy_license_no' => ['nullable', 'string', 'max:64'],
            'default_locale' => ['required', Rule::in(array_keys(config('industries.locales')))],
            'vat_rate' => ['required', 'numeric', 'between:0,100'],
            'sscl_rate' => ['required', 'numeric', 'between:0,100'],
            'service_charge_rate' => ['required', 'numeric', 'between:0,100'],
            'prices_include_tax' => ['boolean'],
            'receipt_width' => ['required', Rule::in([58, 80])],
            'receipt_header' => ['nullable', 'array'],
            'receipt_header.*' => ['nullable', 'string', 'max:300'],
            'receipt_footer' => ['nullable', 'array'],
            'receipt_footer.*' => ['nullable', 'string', 'max:300'],
            'invoice_settings' => ['nullable', 'array'],
            'invoice_settings.heading' => ['nullable', 'string', 'max:120'],
            'invoice_settings.subheading' => ['nullable', 'string', 'max:180'],
            'invoice_settings.address' => ['nullable', 'string', 'max:240'],
            'invoice_settings.email' => ['nullable', 'string', 'max:120'],
            'invoice_settings.layout' => ['nullable', Rule::in(['thermal_80', 'thermal_58', 'a4'])],
            'invoice_settings.template' => ['nullable', Rule::in(['classic', 'modern', 'studio', 'minimal', 'bold'])],
            'invoice_settings.header_style' => ['nullable', Rule::in(['solid', 'soft', 'dark', 'minimal'])],
            'invoice_settings.accent_color' => ['nullable', 'string', 'max:20'],
            'invoice_settings.secondary_color' => ['nullable', 'string', 'max:20'],
            'invoice_settings.bank_details' => ['nullable', 'string', 'max:500'],
            'invoice_settings.terms' => ['nullable', 'string', 'max:500'],
            'invoice_settings.show_logo' => ['nullable', 'boolean'],
            'invoice_settings.show_header_image' => ['nullable', 'boolean'],
            'invoice_settings.show_bank_details' => ['nullable', 'boolean'],
            'invoice_settings.show_cashier' => ['nullable', 'boolean'],
            'invoice_settings.show_customer' => ['nullable', 'boolean'],
            'invoice_settings.show_signature' => ['nullable', 'boolean'],
            'features' => ['array'],
            'features.*' => [Rule::in(array_keys(config('industries.features')))],
        ]);

        $tenant = $request->user()->tenant;
        if (isset($data['features'])) {
            // Functions removed by the super admin cannot be turned back on by the owner.
            $data['features'] = array_values(array_diff($data['features'], $tenant->blocked_features ?? []));
        }
        $existingInv = $tenant->invoice_settings ?? [];
        if (isset($data['invoice_settings']) && is_array($data['invoice_settings'])) {
            // Preserve uploaded image paths so saving text settings never wipes them.
            foreach (['header_image_path', 'signature_image_path'] as $imgKey) {
                if (! empty($existingInv[$imgKey])) {
                    $data['invoice_settings'][$imgKey] = $existingInv[$imgKey];
                }
            }
        }

        if (($data['invoice_settings']['layout'] ?? null) === 'thermal_58') {
            $data['receipt_width'] = 58;
        } elseif (($data['invoice_settings']['layout'] ?? null) === 'thermal_80') {
            $data['receipt_width'] = 80;
        }

        $tenant->update($data);

        AuditLogger::record(
            'shop.settings_updated',
            "Updated shop settings (VAT: {$data['vat_rate']}%, SSCL: {$data['sscl_rate']}%, SC: {$data['service_charge_rate']}%)",
            ['vat_rate' => $data['vat_rate'], 'sscl_rate' => $data['sscl_rate'], 'receipt_width' => $data['receipt_width']],
            'info',
            'tenant',
            $request->user()->tenant_id,
            $request->user(),
        );

        return back()->with('success', __('Settings saved.'));
    }

    public function uploadLogo(Request $request): RedirectResponse
    {
        if (! Schema::hasColumn('tenants', 'logo_path')) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_15_220000_add_saas_subscription_and_logo_to_tenants.php',
                '--force' => true,
            ]);
        }

        $request->validate([
            'logo' => ['required', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
        ]);

        $tenant = $request->user()->tenant;
        $dir = public_path('uploads/logos');
        File::ensureDirectoryExists($dir);

        if ($tenant->logo_path && str_starts_with($tenant->logo_path, '/uploads/logos/')) {
            $oldPath = public_path(ltrim($tenant->logo_path, '/'));
            if (File::exists($oldPath)) {
                File::delete($oldPath);
            }
        }

        $file = $request->file('logo');
        $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
        $filename = 'shop-'.$tenant->id.'-'.Str::random(8).'.'.$ext;
        $file->move($dir, $filename);

        $tenant->update(['logo_path' => '/uploads/logos/'.$filename]);

        return back()->with('success', __('Shop receipt logo updated.'));
    }

    public function removeLogo(Request $request): RedirectResponse
    {
        $tenant = $request->user()->tenant;
        if ($tenant->logo_path && str_starts_with($tenant->logo_path, '/uploads/logos/')) {
            $oldPath = public_path(ltrim($tenant->logo_path, '/'));
            if (File::exists($oldPath)) {
                File::delete($oldPath);
            }
        }

        $tenant->update(['logo_path' => null]);

        return back()->with('success', __('Shop logo removed.'));
    }

    public function uploadInvoiceImage(Request $request): RedirectResponse
    {
        $this->ensureInvoiceSettingsColumn();

        $validated = $request->validate([
            'type' => ['required', Rule::in(['header', 'signature'])],
            'image' => ['required', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
        ]);

        $tenant = $request->user()->tenant;
        $inv = $tenant->invoice_settings ?? [];
        $key = $validated['type'].'_image_path';
        $dir = public_path('uploads/invoices');
        File::ensureDirectoryExists($dir);

        if (! empty($inv[$key]) && str_starts_with((string) $inv[$key], '/uploads/invoices/')) {
            $oldPath = public_path(ltrim((string) $inv[$key], '/'));
            if (File::exists($oldPath)) {
                File::delete($oldPath);
            }
        }

        $file = $request->file('image');
        $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
        $filename = 'shop-'.$tenant->id.'-'.$validated['type'].'-'.Str::random(8).'.'.$ext;
        $file->move($dir, $filename);

        $inv[$key] = '/uploads/invoices/'.$filename;
        $tenant->update(['invoice_settings' => $inv]);

        return back()->with('success', __('Invoice image updated.'));
    }

    public function removeInvoiceImage(Request $request): RedirectResponse
    {
        $this->ensureInvoiceSettingsColumn();

        $validated = $request->validate([
            'type' => ['required', Rule::in(['header', 'signature'])],
        ]);

        $tenant = $request->user()->tenant;
        $inv = $tenant->invoice_settings ?? [];
        $key = $validated['type'].'_image_path';

        if (! empty($inv[$key]) && str_starts_with((string) $inv[$key], '/uploads/invoices/')) {
            $oldPath = public_path(ltrim((string) $inv[$key], '/'));
            if (File::exists($oldPath)) {
                File::delete($oldPath);
            }
        }

        unset($inv[$key]);
        $tenant->update(['invoice_settings' => $inv]);

        return back()->with('success', __('Invoice image removed.'));
    }

    private function ensureInvoiceSettingsColumn(): void
    {
        if (! Schema::hasColumn('tenants', 'invoice_settings')) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_16_000001_add_invoice_settings_to_tenants.php',
                '--force' => true,
            ]);
        }
    }
}
