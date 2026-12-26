<?php

namespace App\Http\Controllers\InvoiceStudio;

use App\Http\Controllers\Controller;
use App\Models\InvoiceProfile;
use App\Models\StandaloneInvoice;
use App\Models\User;
use App\Services\InvoiceStudio\InvoiceDesignCatalog;
use App\Services\InvoiceStudio\InvoiceQuotaService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class InvoiceStudioController extends Controller
{
    public function __construct(private readonly InvoiceQuotaService $quota, private readonly InvoiceDesignCatalog $designs) {}

    public function index(Request $request): Response
    {
        $user = $request->user();
        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);
        $quotaSummary = $this->quota->summary($user);

        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('q', ''));

        $invoicesQuery = StandaloneInvoice::where('user_id', $user->id)
            ->withCount('items')
            ->orderByDesc('id');

        if ($status !== 'all' && in_array($status, ['draft', 'issued', 'paid', 'partial', 'cancelled'], true)) {
            $invoicesQuery->where('status', $status);
        }

        if ($search !== '') {
            $invoicesQuery->where(function ($query) use ($search): void {
                $query->where('invoice_no', 'like', "%{$search}%")
                    ->orWhere('client_name', 'like', "%{$search}%")
                    ->orWhere('client_phone', 'like', "%{$search}%");
            });
        }

        $invoices = $invoicesQuery->limit(100)->get()->map(fn (StandaloneInvoice $inv): array => [
            'id' => $inv->id,
            'invoice_no' => $inv->invoice_no,
            'public_token' => $inv->public_token,
            'status' => $inv->status,
            'client_name' => $inv->client_name,
            'client_phone' => $inv->client_phone,
            'issue_date' => $inv->issue_date?->toDateString(),
            'event_date' => $inv->event_date?->toDateString(),
            'primary_color' => $inv->primary_color,
            'template' => $inv->template,
            'currency' => $inv->currency,
            'total' => (float) $inv->total,
            'advance_paid' => (float) $inv->advance_paid,
            'balance_due' => (float) $inv->balance_due,
            'items_count' => $inv->items_count,
            'issued_at' => $inv->issued_at?->toDateTimeString(),
            'public_url' => url("/i/{$inv->public_token}"),
        ]);

        $allUserInvoices = StandaloneInvoice::where('user_id', $user->id)->where('status', '!=', 'draft')->get(['total', 'advance_paid', 'balance_due', 'status']);

        return Inertia::render('InvoiceStudio/Index', [
            'profile' => $profile,
            'quota' => $quotaSummary,
            'invoices' => $invoices,
            'filters' => ['status' => $status, 'q' => $search],
            'stats' => [
                'total_issued' => $allUserInvoices->count(),
                'draft_count' => StandaloneInvoice::where('user_id', $user->id)->where('status', 'draft')->count(),
                'total_billed' => round((float) $allUserInvoices->sum('total'), 2),
                'total_collected' => round((float) $allUserInvoices->sum('advance_paid'), 2),
                'total_balance' => round((float) $allUserInvoices->sum('balance_due'), 2),
            ],
            'professions' => array_values(config('invoice_plans.professions', [])),
        ]);
    }

    public function create(Request $request): Response
    {
        $user = $request->user();
        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);
        $quotaSummary = $this->quota->summary($user);

        $professions = config('invoice_plans.professions', []);
        $presetKey = (string) $request->query('preset', $profile->profession ?: 'general');
        $preset = $professions[$presetKey] ?? $professions['general'];

        $nextNo = sprintf('%s-%s-%04d', $profile->invoice_prefix ?: 'INV', now()->format('ym'), max(1, (int) $profile->next_number));

        $duplicate = null;
        if ($duplicateId = $request->integer('duplicate')) {
            $source = StandaloneInvoice::where('user_id', $user->id)->with('items')->find($duplicateId);
            if ($source) {
                $duplicate = $source;
            }
        }

        return Inertia::render('InvoiceStudio/Builder', [
            'mode' => 'create',
            'profile' => $profile,
            'quota' => $quotaSummary,
            'professions' => array_values($professions),
            'templates' => $this->designs->templatesFor($user),
            'headerStyles' => array_values(config('invoice_plans.header_styles', [])),
            'colorPalettes' => config('invoice_plans.color_palettes', []),
            'initialInvoice' => [
                'invoice_no' => $nextNo,
                'profession' => $duplicate?->profession ?? $presetKey,
                'locale' => $duplicate?->locale ?? $profile->default_locale ?? 'en',
                'currency' => $duplicate?->currency ?? $profile->currency ?? 'LKR',
                'issue_date' => now()->toDateString(),
                'due_date' => now()->addDays(7)->toDateString(),
                'event_date' => $duplicate?->event_date?->toDateString() ?? '',
                'event_venue' => $duplicate?->event_venue ?? '',
                'client_name' => $duplicate?->client_name ?? '',
                'client_phone' => $duplicate?->client_phone ?? '',
                'client_email' => $duplicate?->client_email ?? '',
                'client_address' => $duplicate?->client_address ?? '',
                'heading' => $duplicate?->heading ?? ($request->has('preset') ? ($preset['default_heading'] ?? $profile->heading) : $profile->heading),
                'template' => $duplicate?->template ?? ($request->has('preset') ? ($preset['default_template'] ?? $profile->template) : $profile->template),
                'primary_color' => $duplicate?->primary_color ?? ($request->has('preset') ? ($preset['default_color'] ?? $profile->primary_color) : $profile->primary_color),
                'header_style' => $duplicate?->header_style ?? $profile->header_style ?? 'solid',
                'discount_type' => $duplicate?->discount_type ?? 'fixed',
                'discount_value' => (float) ($duplicate?->discount_value ?? 0),
                'tax_rate' => (float) ($duplicate?->tax_rate ?? 0),
                'advance_paid' => 0,
                'notes' => $duplicate?->notes ?? '',
                'terms' => $duplicate?->terms ?? $profile->default_terms ?? '',
                'items' => $duplicate
                    ? $duplicate->items->map(fn ($item): array => [
                        'title' => $item->title,
                        'description' => $item->description ?? '',
                        'quantity' => (float) $item->quantity,
                        'unit' => $item->unit ?? 'pcs',
                        'unit_price' => (float) $item->unit_price,
                    ])->values()->all()
                    : ($preset['sample_items'] ?? [
                        ['title' => 'Service / Product', 'description' => '', 'quantity' => 1, 'unit' => 'pcs', 'unit_price' => 0],
                    ]),
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();
        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);

        $data = $this->validateInvoicePayload($request);
        $shouldIssue = ($data['action'] ?? 'draft') === 'issue';

        $invoice = DB::transaction(function () use ($user, $profile, $data, $shouldIssue): StandaloneInvoice {
            if ($shouldIssue) {
                $this->quota->consumeCreditForIssue($user);
            }

            $totals = $this->computeTotals($data);

            /** @var InvoiceProfile $lockedProfile */
            $lockedProfile = InvoiceProfile::where('id', $profile->id)->lockForUpdate()->firstOrFail();
            $invoiceNo = trim((string) ($data['invoice_no'] ?? ''));
            if ($invoiceNo === '') {
                $invoiceNo = sprintf('%s-%s-%04d', $lockedProfile->invoice_prefix ?: 'INV', now()->format('ym'), max(1, (int) $lockedProfile->next_number));
            }
            if ($shouldIssue) {
                $lockedProfile->increment('next_number');
            }

            $status = 'draft';
            if ($shouldIssue) {
                $status = $this->deriveIssuedStatus($totals['total'], $totals['advance_paid']);
            }

            $snapshot = $lockedProfile->toBrandingSnapshot();
            $snapshot['heading'] = $data['heading'];
            $snapshot['template'] = $data['template'];
            $snapshot['primary_color'] = $data['primary_color'];
            $snapshot['header_style'] = $data['header_style'];
            $snapshot['design'] = $this->designs->resolve($data['template'], $user);

            $invoice = StandaloneInvoice::create([
                'user_id' => $user->id,
                'invoice_no' => $invoiceNo,
                'public_token' => Str::random(32),
                'status' => $status,
                'profession' => $data['profession'],
                'locale' => $data['locale'],
                'currency' => $data['currency'],
                'issue_date' => $data['issue_date'],
                'due_date' => ! empty($data['due_date']) ? $data['due_date'] : null,
                'event_date' => ! empty($data['event_date']) ? $data['event_date'] : null,
                'event_venue' => ! empty($data['event_venue']) ? $data['event_venue'] : null,
                'client_name' => $data['client_name'],
                'client_phone' => ! empty($data['client_phone']) ? $data['client_phone'] : null,
                'client_email' => ! empty($data['client_email']) ? $data['client_email'] : null,
                'client_address' => ! empty($data['client_address']) ? $data['client_address'] : null,
                'heading' => $data['heading'],
                'template' => $data['template'],
                'primary_color' => $data['primary_color'],
                'header_style' => $data['header_style'],
                'branding_snapshot' => $snapshot,
                'subtotal' => $totals['subtotal'],
                'discount_type' => $data['discount_type'],
                'discount_value' => $totals['discount_value'],
                'discount_amount' => $totals['discount_amount'],
                'tax_rate' => $totals['tax_rate'],
                'tax_amount' => $totals['tax_amount'],
                'total' => $totals['total'],
                'advance_paid' => $totals['advance_paid'],
                'balance_due' => $totals['balance_due'],
                'notes' => ! empty($data['notes']) ? $data['notes'] : null,
                'terms' => ! empty($data['terms']) ? $data['terms'] : null,
                'issued_at' => $shouldIssue ? now() : null,
            ]);

            $this->syncItems($invoice, $data['items']);

            return $invoice;
        });

        $message = $shouldIssue
            ? __('Invoice :no issued and ready to print or share!', ['no' => $invoice->invoice_no])
            : __('Draft saved. No invoice credit was used.');

        return redirect()->route('invoice-studio.invoices.show', $invoice)->with('success', $message);
    }

    public function edit(Request $request, StandaloneInvoice $invoice): Response
    {
        $user = $request->user();
        $this->authorizeOwner($user, $invoice);

        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);
        $invoice->load('items');

        return Inertia::render('InvoiceStudio/Builder', [
            'mode' => 'edit',
            'invoiceId' => $invoice->id,
            'invoiceStatus' => $invoice->status,
            'profile' => $profile,
            'quota' => $this->quota->summary($user),
            'professions' => array_values(config('invoice_plans.professions', [])),
            'templates' => $this->designs->templatesFor($user),
            'headerStyles' => array_values(config('invoice_plans.header_styles', [])),
            'colorPalettes' => config('invoice_plans.color_palettes', []),
            'initialInvoice' => [
                'invoice_no' => $invoice->invoice_no,
                'profession' => $invoice->profession,
                'locale' => $invoice->locale,
                'currency' => $invoice->currency,
                'issue_date' => $invoice->issue_date?->toDateString() ?? now()->toDateString(),
                'due_date' => $invoice->due_date?->toDateString() ?? '',
                'event_date' => $invoice->event_date?->toDateString() ?? '',
                'event_venue' => $invoice->event_venue ?? '',
                'client_name' => $invoice->client_name,
                'client_phone' => $invoice->client_phone ?? '',
                'client_email' => $invoice->client_email ?? '',
                'client_address' => $invoice->client_address ?? '',
                'heading' => $invoice->heading,
                'template' => $invoice->template,
                'primary_color' => $invoice->primary_color,
                'header_style' => $invoice->header_style,
                'discount_type' => $invoice->discount_type,
                'discount_value' => (float) $invoice->discount_value,
                'tax_rate' => (float) $invoice->tax_rate,
                'advance_paid' => (float) $invoice->advance_paid,
                'notes' => $invoice->notes ?? '',
                'terms' => $invoice->terms ?? '',
                'items' => $invoice->items->map(fn ($item): array => [
                    'title' => $item->title,
                    'description' => $item->description ?? '',
                    'quantity' => (float) $item->quantity,
                    'unit' => $item->unit ?? 'pcs',
                    'unit_price' => (float) $item->unit_price,
                ])->values()->all(),
            ],
        ]);
    }

    public function update(Request $request, StandaloneInvoice $invoice): RedirectResponse
    {
        $user = $request->user();
        $this->authorizeOwner($user, $invoice);

        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);
        $data = $this->validateInvoicePayload($request, $invoice);
        $wasDraft = $invoice->status === 'draft';
        $shouldIssue = $wasDraft && (($data['action'] ?? 'draft') === 'issue');

        DB::transaction(function () use ($user, $profile, $invoice, $data, $wasDraft, $shouldIssue): void {
            if ($shouldIssue) {
                $this->quota->consumeCreditForIssue($user);
                InvoiceProfile::where('id', $profile->id)->increment('next_number');
            }

            $totals = $this->computeTotals($data);
            $status = $invoice->status;

            if ($shouldIssue) {
                $status = $this->deriveIssuedStatus($totals['total'], $totals['advance_paid']);
            } elseif (! $wasDraft && $invoice->status !== 'cancelled') {
                $status = $this->deriveIssuedStatus($totals['total'], $totals['advance_paid']);
            }

            $snapshot = $invoice->branding_snapshot ?? $profile->toBrandingSnapshot();
            $snapshot['design'] = $this->designFor($invoice, $data['template'], $user);
            $snapshot['heading'] = $data['heading'];
            $snapshot['template'] = $data['template'];
            $snapshot['primary_color'] = $data['primary_color'];
            $snapshot['header_style'] = $data['header_style'];

            if ($wasDraft) {
                $freshProfile = $profile->fresh();
                $snapshot = array_merge($freshProfile->toBrandingSnapshot(), [
                    'heading' => $data['heading'],
                    'template' => $data['template'],
                    'primary_color' => $data['primary_color'],
                    'header_style' => $data['header_style'],
                    'design' => $snapshot['design'],
                ]);
            }

            $invoice->update([
                'invoice_no' => trim((string) ($data['invoice_no'] ?: $invoice->invoice_no)),
                'status' => $status,
                'profession' => $data['profession'],
                'locale' => $data['locale'],
                'currency' => $data['currency'],
                'issue_date' => $data['issue_date'],
                'due_date' => ! empty($data['due_date']) ? $data['due_date'] : null,
                'event_date' => ! empty($data['event_date']) ? $data['event_date'] : null,
                'event_venue' => ! empty($data['event_venue']) ? $data['event_venue'] : null,
                'client_name' => $data['client_name'],
                'client_phone' => ! empty($data['client_phone']) ? $data['client_phone'] : null,
                'client_email' => ! empty($data['client_email']) ? $data['client_email'] : null,
                'client_address' => ! empty($data['client_address']) ? $data['client_address'] : null,
                'heading' => $data['heading'],
                'template' => $data['template'],
                'primary_color' => $data['primary_color'],
                'header_style' => $data['header_style'],
                'branding_snapshot' => $snapshot,
                'subtotal' => $totals['subtotal'],
                'discount_type' => $data['discount_type'],
                'discount_value' => $totals['discount_value'],
                'discount_amount' => $totals['discount_amount'],
                'tax_rate' => $totals['tax_rate'],
                'tax_amount' => $totals['tax_amount'],
                'total' => $totals['total'],
                'advance_paid' => $totals['advance_paid'],
                'balance_due' => $totals['balance_due'],
                'notes' => ! empty($data['notes']) ? $data['notes'] : null,
                'terms' => ! empty($data['terms']) ? $data['terms'] : null,
                'issued_at' => $shouldIssue ? now() : $invoice->issued_at,
            ]);

            $this->syncItems($invoice, $data['items']);
        });

        return redirect()
            ->route('invoice-studio.invoices.show', $invoice)
            ->with('success', $shouldIssue ? __('Invoice issued successfully!') : __('Invoice updated.'));
    }

    public function show(Request $request, StandaloneInvoice $invoice): Response
    {
        $user = $request->user();
        $this->authorizeOwner($user, $invoice);

        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);
        $invoice->load('items');

        $branding = $invoice->branding_snapshot ?: $profile->toBrandingSnapshot();

        return Inertia::render('InvoiceStudio/Show', [
            'invoice' => $invoice,
            'branding' => $branding,
            'quota' => $this->quota->summary($user),
            'publicUrl' => url("/i/{$invoice->public_token}"),
        ]);
    }

    public function issueDraft(Request $request, StandaloneInvoice $invoice): RedirectResponse
    {
        $user = $request->user();
        $this->authorizeOwner($user, $invoice);

        if ($invoice->status !== 'draft') {
            return back()->with('success', __('This invoice is already issued.'));
        }

        ['profile' => $profile] = $this->quota->ensureProfileAndSubscription($user);

        DB::transaction(function () use ($user, $profile, $invoice): void {
            $this->quota->consumeCreditForIssue($user);
            InvoiceProfile::where('id', $profile->id)->increment('next_number');

            $snapshot = array_merge($profile->fresh()->toBrandingSnapshot(), [
                'heading' => $invoice->heading,
                'template' => $invoice->template,
                'primary_color' => $invoice->primary_color,
                'header_style' => $invoice->header_style,
                'design' => $this->designFor($invoice, $invoice->template, $user),
            ]);

            $invoice->update([
                'status' => $this->deriveIssuedStatus((float) $invoice->total, (float) $invoice->advance_paid),
                'branding_snapshot' => $snapshot,
                'issued_at' => now(),
            ]);
        });

        return back()->with('success', __('Invoice :no issued!', ['no' => $invoice->invoice_no]));
    }

    public function recordPayment(Request $request, StandaloneInvoice $invoice): RedirectResponse
    {
        $this->authorizeOwner($request->user(), $invoice);

        $data = $request->validate([
            'advance_paid' => ['required', 'numeric', 'min:0'],
        ]);

        $total = (float) $invoice->total;
        $paid = round((float) $data['advance_paid'], 2);
        $balance = round(max(0, $total - $paid), 2);
        $status = $invoice->status === 'draft'
            ? 'draft'
            : $this->deriveIssuedStatus($total, $paid);

        $invoice->update([
            'advance_paid' => $paid,
            'balance_due' => $balance,
            'status' => $status,
        ]);

        return back()->with('success', __('Payment status updated.'));
    }

    public function destroy(Request $request, StandaloneInvoice $invoice): RedirectResponse
    {
        $this->authorizeOwner($request->user(), $invoice);

        // Intentionally NEVER decrements invoices_used on InvoiceSubscription to prevent free-tier abuse.
        $invoice->delete();

        return redirect()->route('invoice-studio.index')->with('success', __('Invoice deleted.'));
    }

    public function publicView(string $token): Response
    {
        $invoice = StandaloneInvoice::where('public_token', $token)
            ->where('status', '!=', 'draft')
            ->with('items')
            ->firstOrFail();

        $branding = $invoice->branding_snapshot ?? [
            'business_name' => 'ALTRIX Invoice Studio',
            'heading' => $invoice->heading,
            'template' => $invoice->template,
            'primary_color' => $invoice->primary_color,
            'header_style' => $invoice->header_style,
        ];

        return Inertia::render('InvoiceStudio/PublicView', [
            'invoice' => $invoice,
            'branding' => $branding,
        ]);
    }

    /**
     * An issued invoice keeps the design it was issued with, even if the design is changed later.
     *
     * @return array<string, mixed>|null
     */
    private function designFor(StandaloneInvoice $invoice, string $template, User $user): ?array
    {
        $saved = $invoice->template === $template ? ($invoice->branding_snapshot['design'] ?? null) : null;

        return $invoice->status === 'draft'
            ? ($this->designs->resolve($template, $user) ?? $saved)
            : ($saved ?? $this->designs->resolve($template, $user));
    }

    private function authorizeOwner(User $user, StandaloneInvoice $invoice): void
    {
        abort_unless($invoice->user_id === $user->id || $user->isSuperAdmin(), 403);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateInvoicePayload(Request $request, ?StandaloneInvoice $invoice = null): array
    {
        return $request->validate([
            'action' => ['nullable', Rule::in(['draft', 'issue'])],
            'invoice_no' => ['nullable', 'string', 'max:40'],
            'profession' => ['required', Rule::in(array_keys(config('invoice_plans.professions', ['general' => []])))],
            'locale' => ['required', Rule::in(['en', 'si', 'ta'])],
            'currency' => ['required', 'string', 'max:6'],
            'issue_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'event_date' => ['nullable', 'date'],
            'event_venue' => ['nullable', 'string', 'max:160'],
            'client_name' => ['required', 'string', 'max:140'],
            'client_phone' => ['nullable', 'string', 'max:40'],
            'client_email' => ['nullable', 'email', 'max:120'],
            'client_address' => ['nullable', 'string', 'max:500'],
            'heading' => ['required', 'string', 'max:120'],
            'template' => ['required', $this->designs->templateRule($request->user(), $invoice?->template)],
            'primary_color' => ['required', 'string', 'max:20', 'regex:/^#[0-9a-fA-F]{3,8}$/'],
            'header_style' => ['required', Rule::in(array_keys(config('invoice_plans.header_styles', ['solid' => []])))],
            'discount_type' => ['required', Rule::in(['fixed', 'percent'])],
            'discount_value' => ['nullable', 'numeric', 'min:0'],
            'tax_rate' => ['nullable', 'numeric', 'between:0,100'],
            'advance_paid' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'terms' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.title' => ['required', 'string', 'max:180'],
            'items.*.description' => ['nullable', 'string', 'max:300'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit' => ['nullable', 'string', 'max:24'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, float>
     */
    private function computeTotals(array $data): array
    {
        $subtotal = 0.0;
        foreach ($data['items'] as $item) {
            $subtotal += round((float) $item['quantity'] * (float) $item['unit_price'], 2);
        }
        $subtotal = round($subtotal, 2);

        $discountValue = round((float) ($data['discount_value'] ?? 0), 2);
        $discountAmount = $data['discount_type'] === 'percent'
            ? round($subtotal * min(100, $discountValue) / 100, 2)
            : round(min($subtotal, $discountValue), 2);

        $taxable = max(0, $subtotal - $discountAmount);
        $taxRate = round((float) ($data['tax_rate'] ?? 0), 2);
        $taxAmount = round($taxable * $taxRate / 100, 2);

        $total = round($taxable + $taxAmount, 2);
        $advancePaid = round((float) ($data['advance_paid'] ?? 0), 2);
        $balanceDue = round(max(0, $total - $advancePaid), 2);

        return [
            'subtotal' => $subtotal,
            'discount_value' => $discountValue,
            'discount_amount' => $discountAmount,
            'tax_rate' => $taxRate,
            'tax_amount' => $taxAmount,
            'total' => $total,
            'advance_paid' => $advancePaid,
            'balance_due' => $balanceDue,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function syncItems(StandaloneInvoice $invoice, array $items): void
    {
        $invoice->items()->delete();
        foreach (array_values($items) as $index => $item) {
            $qty = round((float) $item['quantity'], 2);
            $price = round((float) $item['unit_price'], 2);
            $invoice->items()->create([
                'title' => $item['title'],
                'description' => $item['description'] ?? null,
                'quantity' => $qty,
                'unit' => $item['unit'] ?: 'pcs',
                'unit_price' => $price,
                'line_total' => round($qty * $price, 2),
                'sort_order' => $index,
            ]);
        }
    }

    private function deriveIssuedStatus(float $total, float $paid): string
    {
        if ($total > 0 && $paid >= $total) {
            return 'paid';
        }
        if ($paid > 0 && $paid < $total) {
            return 'partial';
        }

        return 'issued';
    }
}
