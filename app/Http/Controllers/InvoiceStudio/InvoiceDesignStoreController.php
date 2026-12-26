<?php

namespace App\Http\Controllers\InvoiceStudio;

use App\Http\Controllers\Controller;
use App\Models\BankAccount;
use App\Models\InvoiceDesign;
use App\Models\InvoiceDesignGrant;
use App\Models\InvoiceDesignOrder;
use App\Models\User;
use App\Services\InvoiceStudio\InvoiceQuotaService;
use App\Services\Sms\SuperAdminAlert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Where shops and Invoice Studio users see, buy and choose invoice designs.
 */
class InvoiceDesignStoreController extends Controller
{
    public function __construct(private readonly InvoiceQuotaService $quota) {}

    public function index(Request $request): Response
    {
        $user = $request->user();
        abort_unless($user->tenant_id === null || $user->isManager(), 403);

        $holder = InvoiceDesign::holderOf($user);
        $orders = InvoiceDesignOrder::where('tenant_id', $holder['tenant_id'])
            ->when($holder['user_id'] !== null, fn ($query) => $query->where('user_id', $holder['user_id']))
            ->orderByDesc('id')
            ->get();
        $usable = InvoiceDesign::usableBy($user)->orderByDesc('id')->get();
        $forSale = InvoiceDesign::forSale()->whereNotIn('id', $usable->modelKeys())->orderByDesc('id')->get();

        $present = fn (InvoiceDesign $design): array => [
            'id' => $design->id,
            'key' => $design->key(),
            'name' => $design->name,
            'description' => $design->description,
            'price_lkr' => (float) $design->price_lkr,
            'is_private' => $design->is_private,
            'design' => $design->toCanvas(),
            'last_order' => $orders->firstWhere('invoice_design_id', $design->id)?->only(['status', 'admin_note']),
        ];

        return Inertia::render('InvoiceDesigns/Store', [
            'mine' => $usable->map($present),
            'forSale' => $forSale->map($present),
            'branding' => $this->branding($user),
            'current' => $this->currentTemplate($user),
            'canBuy' => $this->canBuy($user),
            'bankPayment' => BankAccount::forBuyers(),
            ...($user->tenant_id === null ? ['quota' => $this->quota->summary($user)] : []),
        ]);
    }

    public function order(Request $request, InvoiceDesign $design): RedirectResponse
    {
        $user = $request->user();
        abort_unless($this->canBuy($user), 403);
        // Same answer for missing, unpublished and private designs, so nobody can find out that one exists.
        abort_unless($design->is_published && ! $design->is_private, 404);

        $holder = InvoiceDesign::holderOf($user);

        if (InvoiceDesign::usableBy($user)->whereKey($design->id)->exists()) {
            return back()->with('error', __('You already have this design.'));
        }

        if ((float) $design->price_lkr <= 0) {
            InvoiceDesignGrant::firstOrCreate(['invoice_design_id' => $design->id, ...$holder]);

            return back()->with('success', __('The design is yours. You can use it now.'));
        }

        $data = $request->validate([
            'reference_no' => ['nullable', 'required_without:slip', 'string', 'max:80'],
            'slip' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:4096'],
        ]);

        $hasPending = InvoiceDesignOrder::where('invoice_design_id', $design->id)
            ->where('status', 'pending')
            ->where('tenant_id', $holder['tenant_id'])
            ->when($holder['user_id'] !== null, fn ($query) => $query->where('user_id', $holder['user_id']))
            ->exists();
        if ($hasPending) {
            throw ValidationException::withMessages(['reference_no' => __('Your payment for this design is already waiting for approval.')]);
        }

        $order = InvoiceDesignOrder::create([
            'invoice_design_id' => $design->id,
            'user_id' => $user->id,
            'tenant_id' => $holder['tenant_id'],
            'amount_lkr' => $design->price_lkr,
            'reference_no' => $data['reference_no'] ?? null,
            'slip_path' => $request->file('slip')?->store('design-slips', 'local'),
        ]);

        // Sent after the page is returned, so a slow SMS provider does not delay the buyer.
        defer(fn () => app(SuperAdminAlert::class)->designOrder($order));

        return back()->with('success', __('Payment sent. You can use the design after we approve it.'));
    }

    /**
     * Makes the design, in its own colour, the default for new invoices. The colour can be changed afterwards.
     */
    public function use(Request $request, InvoiceDesign $design): RedirectResponse
    {
        $user = $request->user();
        abort_unless($this->canBuy($user), 403);
        abort_unless(InvoiceDesign::usableBy($user)->whereKey($design->id)->exists(), 404);

        if ($user->tenant_id !== null) {
            $user->tenant->update(['invoice_settings' => [...($user->tenant->invoice_settings ?? []), 'template' => $design->key(), 'accent_color' => $design->config['primary']]]);

            return back()->with('success', __(':name is now used for your A4 invoices.', ['name' => $design->name]));
        }

        $this->quota->ensureProfileAndSubscription($user)['profile']->update(['template' => $design->key(), 'primary_color' => $design->config['primary']]);

        return back()->with('success', __(':name is now used for new invoices.', ['name' => $design->name]));
    }

    private function canBuy(User $user): bool
    {
        return $user->tenant_id === null || $user->hasRole('owner');
    }

    private function currentTemplate(User $user): ?string
    {
        return $user->tenant_id !== null
            ? ($user->tenant->invoice_settings['template'] ?? null)
            : $this->quota->ensureProfileAndSubscription($user)['profile']->template;
    }

    /**
     * The user's own logo and details, so previews show their real invoice.
     *
     * @return array<string, mixed>
     */
    private function branding(User $user): array
    {
        if ($user->tenant_id === null) {
            return $this->quota->ensureProfileAndSubscription($user)['profile']->toBrandingSnapshot();
        }

        $tenant = $user->tenant;
        $settings = $tenant->invoice_settings ?? [];

        return [
            'business_name' => $tenant->receipt_header['en'] ?? $tenant->name,
            'heading' => ($settings['heading'] ?? null) ?: 'INVOICE',
            'subheading' => $settings['subheading'] ?? '',
            'address' => $settings['address'] ?? '',
            'email' => $settings['email'] ?? '',
            'phone' => $tenant->phone,
            'logo_path' => $tenant->logo_path,
            'primary_color' => $settings['accent_color'] ?? '#0f6a5c',
            'footer' => $tenant->receipt_footer['en'] ?? '',
        ];
    }
}
