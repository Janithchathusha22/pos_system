<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Models\SmsGateway;
use App\Models\SmsMessage;
use App\Models\SubscriptionPayment;
use App\Models\Tenant;
use App\Models\TenantNotice;
use App\Rules\SriLankanMobile;
use App\Services\Billing\SubscriptionService;
use App\Services\Sms\SmsGatewaySettings;
use App\Services\Sms\SmsService;
use App\Services\TenantOnboarding;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Platform Super-Admin Panel: shop accounts, permissions, monthly subscriptions, warnings and SMS gateways.
 * Access is enforced by the "super_admin" route middleware.
 */
class SuperAdminController extends Controller
{
    public function index(): Response
    {
        $salesTotals = Sale::withoutGlobalScopes()
            ->where('status', 'completed')
            ->selectRaw('tenant_id, COUNT(*) as sales_count, COALESCE(SUM(total), 0) as total_revenue')
            ->groupBy('tenant_id')
            ->get()
            ->keyBy('tenant_id');
        $gateways = SmsGateway::whereNotNull('tenant_id')->get()->keyBy('tenant_id');
        $payments = SubscriptionPayment::orderByDesc('id')->get()->groupBy('tenant_id');

        $tenants = Tenant::query()
            ->withCount(['users', 'branches'])
            ->with(['users' => fn ($users) => $users->role('owner')->orderBy('id')])
            ->orderByDesc('id')
            ->get()
            ->map(function (Tenant $tenant) use ($salesTotals, $gateways, $payments) {
                $stats = $salesTotals->get($tenant->id);

                return [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'industry' => $tenant->industry,
                    'phone' => $tenant->phone,
                    'owner_name' => $tenant->users->first()?->name,
                    'owner_email' => $tenant->users->first()?->email,
                    'can_receive_sms' => SmsService::normalizePhone((string) $tenant->phone) !== null,
                    'plan' => $tenant->plan ?? 'trial',
                    'monthly_fee' => (float) $tenant->monthly_fee,
                    'subscription_status' => $tenant->subscription_status ?? 'trial',
                    'subscription_starts_at' => $tenant->subscription_starts_at?->toDateString(),
                    'subscription_expires_at' => $tenant->subscription_expires_at?->toDateString(),
                    'days_left' => $tenant->subscriptionDaysLeft(),
                    'is_active_sub' => $tenant->isSubscriptionActive(),
                    'features' => $tenant->effectiveFeatures(),
                    'blocked_features' => $tenant->blocked_features ?? [],
                    'sms_gateway' => $gateways->get($tenant->id)?->summary(),
                    'payments' => ($payments->get($tenant->id) ?? collect())->take(12)->map(fn (SubscriptionPayment $payment) => [
                        'id' => $payment->id,
                        'amount' => (float) $payment->amount,
                        'period_start' => $payment->period_start->toDateString(),
                        'period_end' => $payment->period_end->toDateString(),
                        'note' => $payment->note,
                        'paid_on' => $payment->created_at?->toDateString(),
                    ])->values(),
                    'users_count' => $tenant->users_count,
                    'branches_count' => $tenant->branches_count,
                    'sales_count' => (int) ($stats->sales_count ?? 0),
                    'total_revenue' => round((float) ($stats->total_revenue ?? 0), 2),
                    'portal_url' => url("/shop/{$tenant->id}/login"),
                    'created_at' => $tenant->created_at?->toDateString(),
                ];
            });

        return Inertia::render('Admin/Shops', [
            'tenants' => $tenants,
            'stats' => [
                'total_shops' => $tenants->count(),
                'active_shops' => $tenants->where('is_active_sub', true)->count(),
                'suspended_or_expired' => $tenants->where('is_active_sub', false)->whereNotIn('subscription_status', Tenant::NOT_APPROVED)->count(),
                'platform_gmv' => round((float) $tenants->sum('total_revenue'), 2),
            ],
            'featureLabels' => config('industries.features'),
            'moduleLabels' => collect(config('industries.modules'))->map(fn (array $module) => $module['label']),
            'industries' => array_keys(config('industries.presets')),
            'smsReady' => (bool) SmsGateway::platform()?->is_active,
            'today' => today()->toDateString(),
        ]);
    }

    public function store(Request $request, TenantOnboarding $onboarding): RedirectResponse
    {
        $data = $request->validate([
            'shop_name' => ['required', 'string', 'max:120'],
            'industry' => ['required', Rule::in(array_keys(config('industries.presets')))],
            'locale' => ['required', Rule::in(array_keys(config('industries.locales')))],
            'phone' => ['required', 'string', 'max:32', new SriLankanMobile],
            'owner_name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', Password::min(8)],
            'monthly_fee' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'starts_at' => ['required', 'date', 'before_or_equal:tomorrow'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
        ]);

        $data['email'] = strtolower(trim($data['email']));

        $owner = DB::transaction(function () use ($data, $onboarding) {
            $owner = $onboarding->onboard($data);
            $owner->tenant->update([
                'plan' => 'pro',
                'monthly_fee' => $data['monthly_fee'],
                'subscription_status' => 'active',
                'subscription_starts_at' => $data['starts_at'],
                'subscription_expires_at' => $data['ends_at']
                    ?? Carbon::parse($data['starts_at'])->addDays(SubscriptionService::PERIOD_DAYS),
            ]);

            return $owner;
        });

        return back()->with('success', __('Account created for :shop.', ['shop' => $owner->tenant->name]));
    }

    /**
     * Opens a shop that signed up on the public page (or was rejected earlier).
     */
    public function approve(Request $request, Tenant $tenant, SmsService $sms): RedirectResponse
    {
        $data = $request->validate([
            'monthly_fee' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'starts_at' => ['required', 'date', 'before_or_equal:tomorrow'],
            'ends_at' => ['required', 'date', 'after:starts_at', 'after_or_equal:today'],
            'send_sms' => ['boolean'],
        ]);

        $approved = Tenant::whereKey($tenant->id)
            ->whereIn('subscription_status', Tenant::NOT_APPROVED)
            ->update([
                'plan' => 'pro',
                'monthly_fee' => $data['monthly_fee'],
                'subscription_status' => 'active',
                'subscription_starts_at' => Carbon::parse($data['starts_at'])->startOfDay(),
                'subscription_expires_at' => Carbon::parse($data['ends_at'])->startOfDay(),
            ]);

        if ($approved === 0) {
            return back()->with('error', __('This shop is already approved.'));
        }

        $message = __(':shop is approved.', ['shop' => $tenant->name]);

        if ($data['send_sms'] ?? false) {
            $end = Carbon::parse($data['ends_at'])->toDateString();
            $result = $sms->sendFromPlatform($tenant, "{$tenant->name}: your POS account is approved and active until {$end}. You can sign in now.", 'approved', $request->user());
            if (! $result->wasSent()) {
                return back()->with('error', $message.' '.__('SMS not sent: :error', ['error' => $result->error]));
            }
        }

        return back()->with('success', $message);
    }

    public function reject(Tenant $tenant): RedirectResponse
    {
        $rejected = Tenant::whereKey($tenant->id)->where('subscription_status', 'pending')->update(['subscription_status' => 'rejected']);

        return $rejected === 1
            ? back()->with('success', __(':shop is rejected.', ['shop' => $tenant->name]))
            : back()->with('error', __('This shop is not waiting for approval.'));
    }

    public function updateSubscription(Request $request, Tenant $tenant): RedirectResponse
    {
        $data = $request->validate([
            'plan' => ['nullable', Rule::in(['trial', 'starter', 'pro', 'enterprise'])],
            'subscription_status' => ['nullable', Rule::in(['trial', 'active', 'suspended'])],
            'subscription_starts_at' => ['nullable', 'date'],
            'subscription_expires_at' => ['nullable', 'date'],
            'extend_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'monthly_fee' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'phone' => ['nullable', 'string', 'max:32', new SriLankanMobile],
        ]);
        abort_if($tenant->isNotApproved(), 409, __('Approve this shop first.'));

        $updates = array_filter(
            array_intersect_key($data, array_flip(['plan', 'subscription_status', 'monthly_fee', 'phone'])),
            fn ($value) => $value !== null,
        );

        if (! empty($data['extend_days'])) {
            $base = ($tenant->subscription_expires_at && $tenant->subscription_expires_at->gte(today()))
                ? $tenant->subscription_expires_at
                : today();
            $updates['subscription_expires_at'] = $base->copy()->addDays((int) $data['extend_days'])->toDateString();
            $updates['subscription_status'] = 'active';
            if (($tenant->plan ?? 'trial') === 'trial' && ! isset($updates['plan'])) {
                $updates['plan'] = 'pro';
            }
        } else {
            foreach (['subscription_starts_at', 'subscription_expires_at'] as $dateField) {
                if (array_key_exists($dateField, $data)) {
                    $updates[$dateField] = $data[$dateField];
                }
            }
        }

        $tenant->fill($updates);
        if ($tenant->subscription_status === 'expired' && ($tenant->subscriptionDaysLeft() ?? 0) >= 0) {
            $tenant->subscription_status = 'active';
        }
        $tenant->save();

        return back()->with('success', __('Subscription updated for :shop.', ['shop' => $tenant->name]));
    }

    public function markPaid(Request $request, Tenant $tenant, SubscriptionService $subscriptions, SmsService $sms): RedirectResponse
    {
        $data = $request->validate([
            'months' => ['required', 'integer', 'min:1', 'max:24'],
            'amount' => ['required', 'numeric', 'min:0', 'max:99999999'],
            'expected_end' => ['present', 'nullable', 'date_format:Y-m-d'],
            'note' => ['nullable', 'string', 'max:255'],
            'send_sms' => ['boolean'],
        ]);
        abort_if($tenant->isNotApproved(), 409, __('Approve this shop first.'));

        $payment = $subscriptions->markPaid($tenant, $request->user(), (int) $data['months'], (float) $data['amount'], $data['expected_end'], $data['note'] ?? null);
        $end = $payment->period_end->toDateString();
        $message = __(':shop is paid and active until :date.', ['shop' => $tenant->name, 'date' => $end]);

        if ($data['send_sms'] ?? false) {
            $result = $sms->sendFromPlatform($tenant, "{$tenant->name}: payment received, thank you. Your POS account is active until {$end}.", 'payment', $request->user());
            if (! $result->wasSent()) {
                return back()->with('error', $message.' '.__('SMS not sent: :error', ['error' => $result->error]));
            }
        }

        return back()->with('success', $message);
    }

    /**
     * Each function is "on", "off" (the owner may turn it on) or "blocked" (removed by the super admin).
     */
    public function updatePermissions(Request $request, Tenant $tenant): RedirectResponse
    {
        $features = array_keys(config('industries.features'));
        $modules = array_keys(config('industries.modules'));

        $data = $request->validate([
            'permissions' => ['required', 'array:'.implode(',', [...$features, ...$modules])],
            'permissions.*' => ['required', Rule::in(['on', 'off', 'blocked'])],
        ]);

        $enabled = $tenant->features ?? [];
        $blocked = $tenant->blocked_features ?? [];

        foreach ($data['permissions'] as $key => $state) {
            $enabled = array_diff($enabled, [$key]);
            $blocked = array_diff($blocked, [$key]);
            if ($state === 'blocked') {
                $blocked[] = $key;
            } elseif ($state === 'on' && in_array($key, $features, true)) {
                $enabled[] = $key;
            }
        }

        $tenant->update(['features' => array_values($enabled), 'blocked_features' => array_values($blocked)]);

        return back()->with('success', __('Permissions saved for :shop.', ['shop' => $tenant->name]));
    }

    public function sendWarning(Request $request, Tenant $tenant, SmsService $sms): RedirectResponse
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:500'],
            'send_sms' => ['boolean'],
        ]);

        TenantNotice::create(['tenant_id' => $tenant->id, 'created_by' => $request->user()->id, 'message' => $data['message']]);

        if ($data['send_sms'] ?? false) {
            $result = $sms->sendFromPlatform($tenant, $data['message'], 'warning', $request->user());
            if (! $result->wasSent()) {
                return back()->with('error', __('Warning is shown in the shop, but the SMS was not sent: :error', ['error' => $result->error]));
            }
        }

        return back()->with('success', __('Warning sent to :shop.', ['shop' => $tenant->name]));
    }

    public function updateShopGateway(Request $request, Tenant $tenant, SmsGatewaySettings $settings): RedirectResponse
    {
        $settings->save($request, $tenant->id, allowCustom: true);

        return back()->with('success', __('SMS gateway saved for :shop.', ['shop' => $tenant->name]));
    }

    public function removeShopGateway(Tenant $tenant): RedirectResponse
    {
        SmsGateway::where('tenant_id', $tenant->id)->delete();

        return back()->with('success', __('SMS gateway removed.'));
    }

    public function sms(): Response
    {
        return Inertia::render('Admin/Sms', [
            'gateway' => SmsGateway::platform()?->summary(),
            'messages' => SmsMessage::with('tenant:id,name')
                ->where('sent_via', 'platform')
                ->orderByDesc('id')
                ->limit(50)
                ->get()
                ->map(fn (SmsMessage $sms) => [
                    ...$sms->only(['id', 'kind', 'recipient', 'message', 'status', 'error']),
                    'shop' => $sms->tenant?->name,
                    'created_at' => $sms->created_at?->toIso8601String(),
                ]),
        ]);
    }

    public function updatePlatformGateway(Request $request, SmsGatewaySettings $settings): RedirectResponse
    {
        $settings->save($request, null, allowCustom: true);

        return back()->with('success', __('SMS gateway saved.'));
    }

    public function testPlatformGateway(Request $request, SmsService $sms): RedirectResponse
    {
        $data = $request->validate([
            'to' => ['required', 'string', 'max:32', new SriLankanMobile],
            'message' => ['required', 'string', 'max:600'],
        ]);
        $result = $sms->sendFromPlatformTo($data['to'], $data['message'], 'test', actor: $request->user());

        return $result->wasSent()
            ? back()->with('success', __('SMS sent.'))
            : back()->with('error', __('SMS not sent: :error', ['error' => $result->error]));
    }
}
