<?php

namespace App\Services\Billing;

use App\Models\SubscriptionPayment;
use App\Models\SubscriptionReminder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sms\SmsService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Monthly (30-day) shop subscriptions: payments, reminders and expiry.
 */
class SubscriptionService
{
    public const PERIOD_DAYS = 30;

    public function __construct(private readonly SmsService $sms) {}

    /**
     * Records a payment and adds 30 days per month. $expectedEnd is the end date the admin saw,
     * so a double click or a second open tab cannot add the same month twice.
     */
    public function markPaid(Tenant $tenant, User $admin, int $months, float $amount, ?string $expectedEnd, ?string $note): SubscriptionPayment
    {
        return DB::transaction(function () use ($tenant, $admin, $months, $amount, $expectedEnd, $note): SubscriptionPayment {
            $shop = Tenant::whereKey($tenant->id)->lockForUpdate()->firstOrFail();

            if ($shop->subscription_expires_at?->toDateString() !== $expectedEnd) {
                throw ValidationException::withMessages(['months' => __('This shop was just updated. Check the new end date before recording another payment.')]);
            }

            $stillRunning = $shop->subscription_expires_at !== null && $shop->subscription_expires_at->gte(today());
            $start = $stillRunning ? $shop->subscription_expires_at->copy() : today();
            $end = $start->copy()->addDays(self::PERIOD_DAYS * $months);

            $shop->update([
                'plan' => ($shop->plan ?? 'trial') === 'trial' ? 'pro' : $shop->plan,
                'subscription_status' => 'active',
                'subscription_starts_at' => $stillRunning ? ($shop->subscription_starts_at ?? today()) : $start,
                'subscription_expires_at' => $end,
            ]);
            $tenant->refresh();

            return SubscriptionPayment::create([
                'tenant_id' => $shop->id,
                'recorded_by' => $admin->id,
                'amount' => $amount,
                'months' => $months,
                'period_start' => $start,
                'period_end' => $end,
                'note' => $note,
            ]);
        });
    }

    /**
     * Sends due reminders and marks ended subscriptions as expired. Safe to run as often as needed.
     *
     * @return array{sent: int, failed: int, expired: int}
     */
    public function process(): array
    {
        $result = ['sent' => 0, 'failed' => 0, 'expired' => 0];

        Tenant::whereNotNull('subscription_expires_at')
            ->where('subscription_status', '!=', 'suspended')
            ->whereDate('subscription_expires_at', '<=', today()->addDays(5))
            ->each(function (Tenant $tenant) use (&$result): void {
                $daysLeft = $tenant->subscriptionDaysLeft();

                if ($daysLeft < 0 && $tenant->subscription_status !== 'expired') {
                    $tenant->update(['subscription_status' => 'expired']);
                    $result['expired']++;
                }

                $kind = match (true) {
                    $daysLeft < -3 => null, // Ended long ago: do not message old shops.
                    $daysLeft < 0 => 'expired',
                    $daysLeft <= 3 => '3_days',
                    default => '5_days',
                };

                if ($kind !== null && ($sent = $this->remind($tenant, $kind, $daysLeft)) !== null) {
                    $result[$sent ? 'sent' : 'failed']++;
                }
            });

        return $result;
    }

    private function remind(Tenant $tenant, string $kind, int $daysLeft): ?bool
    {
        $reminder = SubscriptionReminder::firstOrCreate([
            'tenant_id' => $tenant->id,
            'kind' => $kind,
            'expires_on' => $tenant->subscription_expires_at->toDateString(),
        ]);

        // Claim the attempt first, so two runs at the same time cannot both send it.
        $claimed = SubscriptionReminder::whereKey($reminder->id)
            ->where('status', '!=', 'sent')
            ->where('attempts', (int) $reminder->attempts)
            ->where('attempts', '<', SubscriptionReminder::MAX_ATTEMPTS)
            ->increment('attempts');

        if ($claimed === 0) {
            return null;
        }

        $sent = $this->sms->sendFromPlatform($tenant, $this->reminderText($tenant, $daysLeft), $kind)->wasSent();
        $reminder->update(['status' => $sent ? 'sent' : 'failed']);

        return $sent;
    }

    private function reminderText(Tenant $tenant, int $daysLeft): string
    {
        $end = $tenant->subscription_expires_at->toDateString();
        $fee = (float) $tenant->monthly_fee > 0 ? ' Amount: LKR '.number_format((float) $tenant->monthly_fee, 2).'.' : '';

        return match (true) {
            $daysLeft < 0 => "{$tenant->name}: your POS subscription ended on {$end} and the account is deactivated. Please complete your monthly payment to reactivate it.{$fee}",
            $daysLeft === 0 => "{$tenant->name}: your POS subscription ends today ({$end}). Please complete your monthly payment.{$fee}",
            default => "{$tenant->name}: your POS subscription ends on {$end} ({$daysLeft} ".($daysLeft === 1 ? 'day' : 'days')." left). Please complete your monthly payment.{$fee}",
        };
    }
}
