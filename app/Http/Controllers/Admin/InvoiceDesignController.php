<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InvoiceDesign;
use App\Models\InvoiceDesignGrant;
use App\Models\InvoiceDesignOrder;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Super admin: design invoices, sell them or give one to a single user, and approve payments.
 * Access is enforced by the "super_admin" route middleware.
 */
class InvoiceDesignController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Admin/InvoiceDesigns', [
            'designs' => InvoiceDesign::with(['privateTenant:id,name', 'privateUser:id,name,email'])
                ->withCount('grants')
                ->orderByDesc('id')
                ->get()
                ->map(fn (InvoiceDesign $design): array => [
                    ...$design->only(['id', 'name', 'description', 'is_published', 'is_private', 'grants_count']),
                    'price_lkr' => (float) $design->price_lkr,
                    'design' => $design->toCanvas(),
                    'private_to' => $design->privateTenant?->name ?? $design->privateUser?->name,
                ]),
            'orders' => InvoiceDesignOrder::with(['design:id,name', 'user:id,name,email', 'tenant:id,name'])
                ->orderByRaw("CASE WHEN status = 'pending' THEN 0 ELSE 1 END")
                ->orderByDesc('id')
                ->limit(100)
                ->get()
                ->map(fn (InvoiceDesignOrder $order): array => [
                    ...$order->only(['id', 'reference_no', 'status', 'admin_note']),
                    'amount_lkr' => (float) $order->amount_lkr,
                    'design' => $order->design?->name,
                    'buyer' => $order->tenant?->name ?? $order->user?->name,
                    'email' => $order->user?->email,
                    'has_slip' => $order->slip_path !== null,
                    'created_at' => $order->created_at?->toDateString(),
                ]),
        ]);
    }

    public function create(): Response
    {
        return $this->editor(null);
    }

    public function edit(InvoiceDesign $design): Response
    {
        return $this->editor($design);
    }

    public function store(Request $request): RedirectResponse
    {
        $design = InvoiceDesign::create([...$this->validated($request, null), 'created_by' => $request->user()->id]);

        return redirect()->route('admin.invoice-designs.edit', $design)->with('success', __('Design saved.'));
    }

    public function update(Request $request, InvoiceDesign $design): RedirectResponse
    {
        $design->update($this->validated($request, $design));

        return back()->with('success', __('Design saved.'));
    }

    public function approveOrder(Request $request, InvoiceDesignOrder $order): RedirectResponse
    {
        $approved = DB::transaction(function () use ($request, $order): bool {
            if (! $this->review($order, 'approved', $request->user(), null)) {
                return false;
            }

            InvoiceDesignGrant::firstOrCreate([
                'invoice_design_id' => $order->invoice_design_id,
                'tenant_id' => $order->tenant_id,
                'user_id' => $order->tenant_id === null ? $order->user_id : null,
            ]);

            return true;
        });

        return $approved
            ? back()->with('success', __('Payment approved. The user can use the design now.'))
            : back()->with('error', __('This order has already been processed.'));
    }

    public function rejectOrder(Request $request, InvoiceDesignOrder $order): RedirectResponse
    {
        $data = $request->validate(['admin_note' => ['nullable', 'string', 'max:300']]);

        return $this->review($order, 'rejected', $request->user(), $data['admin_note'] ?? null)
            ? back()->with('success', __('Order rejected.'))
            : back()->with('error', __('This order has already been processed.'));
    }

    public function slip(InvoiceDesignOrder $order): StreamedResponse
    {
        abort_unless($order->slip_path !== null && Storage::disk('local')->exists($order->slip_path), 404);

        return Storage::disk('local')->response($order->slip_path);
    }

    private function review(InvoiceDesignOrder $order, string $status, User $admin, ?string $note): bool
    {
        return InvoiceDesignOrder::whereKey($order->id)->where('status', 'pending')->update([
            'status' => $status,
            'reviewed_by' => $admin->id,
            'reviewed_at' => now(),
            'admin_note' => $note,
        ]) === 1;
    }

    private function editor(?InvoiceDesign $design): Response
    {
        return Inertia::render('Admin/InvoiceDesignEditor', [
            'design' => $design === null ? null : [
                ...$design->only(['id', 'name', 'description', 'is_published', 'is_private', 'background_path', 'config']),
                'price_lkr' => (float) $design->price_lkr,
                'assigned_to' => match (true) {
                    $design->private_tenant_id !== null => "shop:{$design->private_tenant_id}",
                    $design->private_user_id !== null => "user:{$design->private_user_id}",
                    default => '',
                },
            ],
            'options' => InvoiceDesign::OPTIONS,
            'shops' => Tenant::orderBy('name')->get(['id', 'name']),
            'studioUsers' => User::whereNull('tenant_id')->where('is_super_admin', false)->orderBy('name')->get(['id', 'name', 'email']),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request, ?InvoiceDesign $design): array
    {
        $color = ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'];
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:200'],
            'price_lkr' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'is_published' => ['required', 'boolean'],
            'is_private' => ['required', 'boolean'],
            'assigned_to' => ['nullable', 'required_if_accepted:is_private', 'string', 'regex:/^(shop|user):\d+$/'],
            'background' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:5120'],
            'remove_background' => ['boolean'],
            'config' => ['required', 'array'],
            'config.primary' => $color,
            'config.text' => $color,
            'config.paper' => $color,
            ...collect(InvoiceDesign::OPTIONS)->mapWithKeys(fn (array $values, string $key) => ["config.{$key}" => ['required', Rule::in($values)]]),
            'config.pad_top' => ['required', 'integer', 'between:0,400'],
            'config.pad_bottom' => ['required', 'integer', 'between:0,400'],
            'config.pad_side' => ['required', 'integer', 'between:0,120'],
            'config.logo_watermark' => ['required', 'boolean'],
            'config.footer_band' => ['required', 'boolean'],
            'config.allow_color' => ['required', 'boolean'],
        ]);

        $config = $data['config'];
        foreach (['pad_top', 'pad_bottom', 'pad_side'] as $key) {
            $config[$key] = (int) $config[$key];
        }
        foreach (['logo_watermark', 'footer_band', 'allow_color'] as $key) {
            $config[$key] = filter_var($config[$key], FILTER_VALIDATE_BOOLEAN);
        }

        $isPrivate = $request->boolean('is_private');
        [$tenantId, $userId] = $isPrivate ? $this->assignee($data['assigned_to']) : [null, null];

        $background = $design?->background_path;
        if ($request->hasFile('background')) {
            // Old artwork is kept on disk, because invoices already issued still show it.
            $file = $request->file('background');
            $name = Str::random(32).'.'.$file->extension();
            File::ensureDirectoryExists(public_path('uploads/invoice-designs'));
            $file->move(public_path('uploads/invoice-designs'), $name);
            $background = '/uploads/invoice-designs/'.$name;
        } elseif ($request->boolean('remove_background')) {
            $background = null;
        }

        return [
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'price_lkr' => $isPrivate ? 0 : $data['price_lkr'],
            'config' => $config,
            'background_path' => $background,
            'is_published' => $request->boolean('is_published'),
            'is_private' => $isPrivate,
            'private_tenant_id' => $tenantId,
            'private_user_id' => $userId,
        ];
    }

    /**
     * @return array{0: int|null, 1: int|null}
     */
    private function assignee(string $assignedTo): array
    {
        [$type, $id] = explode(':', $assignedTo);
        $exists = $type === 'shop'
            ? Tenant::whereKey((int) $id)->exists()
            : User::whereKey((int) $id)->whereNull('tenant_id')->where('is_super_admin', false)->exists();

        if (! $exists) {
            throw ValidationException::withMessages(['assigned_to' => __('Choose a shop or user.')]);
        }

        return $type === 'shop' ? [(int) $id, null] : [null, (int) $id];
    }
}
