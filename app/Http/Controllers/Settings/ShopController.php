<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Shop profile, VAT / SSCL / service charge, trilingual receipt header & footer and feature flags.
 */
class ShopController extends Controller
{
    public function edit(Request $request): Response
    {
        return Inertia::render('Settings/Shop', [
            'settings' => $request->user()->tenant,
            'featureLabels' => config('industries.features'),
            'industries' => array_keys(config('industries.presets')),
            'dbDriver' => config('database.default'),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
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
            'features' => ['array'],
            'features.*' => [Rule::in(array_keys(config('industries.features')))],
        ]);

        $request->user()->tenant->update($data);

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
}
