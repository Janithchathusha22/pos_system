<?php

namespace App\Http\Controllers\InvoiceStudio;

use App\Http\Controllers\Controller;
use App\Services\InvoiceStudio\InvoiceDesignCatalog;
use App\Services\InvoiceStudio\InvoiceQuotaService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class InvoiceProfileController extends Controller
{
    public function __construct(private readonly InvoiceQuotaService $quota, private readonly InvoiceDesignCatalog $designs) {}

    public function edit(Request $request): Response
    {
        $user = $request->user();
        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);

        return Inertia::render('InvoiceStudio/Branding', [
            'profile' => $profile,
            'quota' => $this->quota->summary($user),
            'professions' => array_values(config('invoice_plans.professions', [])),
            'templates' => $this->designs->templatesFor($user),
            'headerStyles' => array_values(config('invoice_plans.header_styles', [])),
            'colorPalettes' => config('invoice_plans.color_palettes', []),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($request->user());

        $data = $request->validate([
            'business_name' => ['required', 'string', 'max:140'],
            'profession' => ['required', Rule::in(array_keys(config('invoice_plans.professions', ['general' => []])))],
            'heading' => ['required', 'string', 'max:120'],
            'subheading' => ['nullable', 'string', 'max:180'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
            'website' => ['nullable', 'string', 'max:140'],
            'address' => ['nullable', 'string', 'max:500'],
            'tax_no' => ['nullable', 'string', 'max:64'],
            'template' => ['required', $this->designs->templateRule($request->user(), $profile->template)],
            'primary_color' => ['required', 'string', 'max:20', 'regex:/^#[0-9a-fA-F]{3,8}$/'],
            'secondary_color' => ['nullable', 'string', 'max:20'],
            'header_style' => ['required', Rule::in(array_keys(config('invoice_plans.header_styles', ['solid' => []])))],
            'bank_details' => ['nullable', 'string', 'max:600'],
            'default_terms' => ['nullable', 'string', 'max:1000'],
            'default_footer' => ['nullable', 'string', 'max:300'],
            'invoice_prefix' => ['required', 'string', 'max:16', 'alpha_dash'],
            'currency' => ['required', 'string', 'max:6'],
            'default_locale' => ['required', Rule::in(['en', 'si', 'ta'])],
            'show_logo' => ['boolean'],
            'show_header_image' => ['boolean'],
            'show_signature' => ['boolean'],
        ]);

        $profile->update($data);

        return back()->with('success', __('Branding & invoice theme saved!'));
    }

    public function uploadImage(Request $request): RedirectResponse
    {
        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($request->user());

        $validated = $request->validate([
            'type' => ['required', Rule::in(['logo', 'header', 'signature'])],
            'image' => ['required', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
        ]);

        $column = match ($validated['type']) {
            'logo' => 'logo_path',
            'header' => 'header_image_path',
            'signature' => 'signature_image_path',
        };

        $dir = public_path('uploads/invoice-studio');
        File::ensureDirectoryExists($dir);

        $old = $profile->{$column};
        if ($old && str_starts_with($old, '/uploads/invoice-studio/')) {
            $oldPath = public_path(ltrim($old, '/'));
            if (File::exists($oldPath)) {
                File::delete($oldPath);
            }
        }

        $file = $request->file('image');
        $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
        $filename = 'studio-'.$request->user()->id.'-'.$validated['type'].'-'.Str::random(8).'.'.$ext;
        $file->move($dir, $filename);

        $profile->update([$column => '/uploads/invoice-studio/'.$filename]);

        return back()->with('success', __('Image uploaded successfully!'));
    }

    public function removeImage(Request $request): RedirectResponse
    {
        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($request->user());

        $validated = $request->validate([
            'type' => ['required', Rule::in(['logo', 'header', 'signature'])],
        ]);

        $column = match ($validated['type']) {
            'logo' => 'logo_path',
            'header' => 'header_image_path',
            'signature' => 'signature_image_path',
        };

        $old = $profile->{$column};
        if ($old && str_starts_with($old, '/uploads/invoice-studio/')) {
            $oldPath = public_path(ltrim($old, '/'));
            if (File::exists($oldPath)) {
                File::delete($oldPath);
            }
        }

        $profile->update([$column => null]);

        return back()->with('success', __('Image removed.'));
    }
}
