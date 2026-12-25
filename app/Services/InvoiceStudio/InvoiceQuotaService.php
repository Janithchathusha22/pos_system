<?php

namespace App\Services\InvoiceStudio;

use App\Models\InvoiceProfile;
use App\Models\InvoiceSubscription;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Atomic quota, free-tier enforcement (3 free invoices), 30-day cycle expiry,
 * and POS shop unlimited access rules for ALTRIX Invoice Studio.
 */
class InvoiceQuotaService
{
    /**
     * Ensure every user entering Invoice Studio has a branding profile and subscription record.
     *
     * @return array{profile: InvoiceProfile, subscription: InvoiceSubscription}
     */
    public function ensureProfileAndSubscription(User $user): array
    {
        $tenant = $user->tenant;
        $inv = $tenant?->invoice_settings ?? [];

        $profile = InvoiceProfile::firstOrCreate(
            ['user_id' => $user->id],
            [
                'business_name' => $tenant?->name ?: ($user->name."'s Studio"),
                'profession' => match ($tenant?->industry) {
                    'computer', 'phone' => 'contractor',
                    'salon' => 'bridal',
                    default => 'general',
                },
                'heading' => $inv['heading'] ?? 'OFFICIAL INVOICE',
                'subheading' => $inv['subheading'] ?? null,
                'phone' => $tenant?->phone,
                'email' => $inv['email'] ?? $user->email,
                'address' => $inv['address'] ?? null,
                'tax_no' => $tenant?->vat_number,
                'logo_path' => $tenant?->logo_path,
                'header_image_path' => $inv['header_image_path'] ?? null,
                'signature_image_path' => $inv['signature_image_path'] ?? null,
                'template' => $inv['template'] ?? 'modern',
                'primary_color' => $inv['accent_color'] ?? '#0f6a5c',
                'secondary_color' => $inv['secondary_color'] ?? '#f0fdfa',
                'header_style' => $inv['header_style'] ?? 'solid',
                'bank_details' => $inv['bank_details'] ?? null,
                'default_terms' => $inv['terms'] ?? null,
                'invoice_prefix' => 'INV',
                'next_number' => 1,
                'currency' => $tenant?->currency ?? 'LKR',
                'default_locale' => $user->locale ?: ($tenant?->default_locale ?? 'en'),
                'show_logo' => true,
                'show_header_image' => true,
                'show_signature' => true,
            ],
        );

        $freePlan = config('invoice_plans.plans.free', ['invoice_limit' => 3]);
        $subscription = InvoiceSubscription::firstOrCreate(
            ['user_id' => $user->id],
            [
                'plan_code' => 'free',
                'invoice_limit' => (int) ($freePlan['invoice_limit'] ?? 3),
                'invoices_used' => 0,
                'lifetime_invoices_issued' => 0,
                'status' => 'active',
                'starts_at' => now(),
                'expires_at' => null,
            ],
        );

        $user->setRelation('invoiceProfile', $profile);
        $user->setRelation('invoiceSubscription', $subscription);

        return [
            'profile' => $profile,
            'subscription' => $subscription,
        ];
    }

    /**
     * Build a frontend-ready quota summary for the current user.
     *
     * @return array<string, mixed>
     */
    public function summary(User $user): array
    {
        ['subscription' => $sub] = $this->ensureProfileAndSubscription($user);

        if ($user->hasActivePosShop() || $user->isSuperAdmin()) {
            return [
                'plan_code' => 'pos_included',
                'plan_name' => $user->isSuperAdmin() ? 'Super-Admin Unlimited' : 'Included with ALTRIX POS',
                'status' => 'active',
                'is_unlimited' => true,
                'invoice_limit' => null,
                'invoices_used' => (int) $sub->invoices_used,
                'remaining' => null,
                'lifetime_issued' => (int) $sub->lifetime_invoices_issued,
                'expires_at' => null,
                'days_left' => null,
                'can_issue' => true,
                'reason' => null,
            ];
        }

        $planMeta = $sub->planMeta();
        $expired = $sub->isExpired();
        $suspended = $sub->isSuspended();
        $remaining = $sub->remainingInvoices();
        $canIssue = ! $suspended && ! $expired && $remaining > 0;

        $reason = null;
        if ($suspended) {
            $reason = __('Your Invoice Studio account is currently suspended. Please contact support.');
        } elseif ($expired) {
            $reason = __('Your 30-day plan expired on :date. Renew your plan to issue new invoices (past invoices stay viewable).', [
                'date' => $sub->expires_at?->toDateString(),
            ]);
        } elseif ($remaining <= 0) {
            $reason = $sub->plan_code === 'free'
                ? __('You have used all 3 free customized invoices. Choose a 30-day plan to keep issuing invoices.')
                : __('You have reached your :limit invoice limit for this cycle. Upgrade or renew your plan to continue.', [
                    'limit' => $sub->invoice_limit,
                ]);
        }

        return [
            'plan_code' => $sub->plan_code,
            'plan_name' => $planMeta['name'] ?? $sub->plan_code,
            'status' => $suspended ? 'suspended' : ($expired ? 'expired' : 'active'),
            'is_unlimited' => false,
            'invoice_limit' => (int) $sub->invoice_limit,
            'invoices_used' => (int) $sub->invoices_used,
            'remaining' => $remaining,
            'lifetime_issued' => (int) $sub->lifetime_invoices_issued,
            'expires_at' => $sub->expires_at?->toDateString(),
            'days_left' => $sub->daysLeft(),
            'can_issue' => $canIssue,
            'reason' => $reason,
        ];
    }

    /**
     * Atomically verify and consume 1 invoice credit when issuing an official invoice.
     * Drafts never call this method; deleting an issued invoice never restores credits.
     *
     * @throws ValidationException
     */
    public function consumeCreditForIssue(User $user): void
    {
        $this->ensureProfileAndSubscription($user);

        DB::transaction(function () use ($user): void {
            /** @var InvoiceSubscription $sub */
            $sub = InvoiceSubscription::where('user_id', $user->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($user->hasActivePosShop() || $user->isSuperAdmin()) {
                $sub->increment('lifetime_invoices_issued');

                return;
            }

            if ($sub->isSuspended()) {
                throw ValidationException::withMessages([
                    'quota' => __('Your Invoice Studio account is currently suspended. Please contact support.'),
                ]);
            }

            if ($sub->isExpired()) {
                throw ValidationException::withMessages([
                    'quota' => __('Your 30-day invoice plan expired on :date. Please renew your plan to issue new invoices.', [
                        'date' => $sub->expires_at?->toDateString(),
                    ]),
                ]);
            }

            if ($sub->remainingInvoices() <= 0) {
                throw ValidationException::withMessages([
                    'quota' => $sub->plan_code === 'free'
                        ? __('You have used all 3 free customized invoices. Choose a 30-day plan (Rs. 500 / 1,000 / 2,500) to continue.')
                        : __('You have used all :limit invoices in your current plan. Please renew or upgrade your plan.', [
                            'limit' => $sub->invoice_limit,
                        ]),
                ]);
            }

            $sub->invoices_used = (int) $sub->invoices_used + 1;
            $sub->lifetime_invoices_issued = (int) $sub->lifetime_invoices_issued + 1;
            $sub->save();
        });
    }

    /**
     * Activate or renew a subscription plan for a user (used by Super-Admin approvals & manual overrides).
     */
    public function activatePlan(
        User $user,
        string $planCode,
        ?int $durationDays = null,
        ?int $customLimit = null,
        ?int $orderId = null,
    ): InvoiceSubscription {
        ['subscription' => $sub] = $this->ensureProfileAndSubscription($user);

        $plan = config("invoice_plans.plans.{$planCode}");
        $days = $durationDays ?? ($plan['duration_days'] ?? null);
        $limit = $customLimit ?? (int) ($plan['invoice_limit'] ?? 3);

        $sub->update([
            'plan_code' => $planCode,
            'invoice_limit' => $limit,
            'invoices_used' => 0,
            'status' => 'active',
            'starts_at' => now(),
            'expires_at' => $days ? now()->addDays($days) : null,
            'last_order_id' => $orderId,
        ]);

        return $sub->fresh();
    }

    /**
     * Extend a subscription's expiry date by the given number of days.
     */
    public function extendDays(InvoiceSubscription $subscription, int $days): InvoiceSubscription
    {
        $base = ($subscription->expires_at && $subscription->expires_at->isFuture())
            ? $subscription->expires_at->copy()
            : now();

        $subscription->update([
            'status' => 'active',
            'expires_at' => $base->addDays($days),
        ]);

        return $subscription->fresh();
    }

    /**
     * Add bonus invoice credits to a user's current cycle limit.
     */
    public function addBonusInvoices(InvoiceSubscription $subscription, int $extra): InvoiceSubscription
    {
        $subscription->update([
            'invoice_limit' => max(0, (int) $subscription->invoice_limit + $extra),
        ]);

        return $subscription->fresh();
    }
}
