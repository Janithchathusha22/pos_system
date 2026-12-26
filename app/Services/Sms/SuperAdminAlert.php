<?php

namespace App\Services\Sms;

use App\Models\InvoiceDesignOrder;
use App\Models\InvoicePlanOrder;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * Tells every active super admin by SMS that something is waiting for their approval.
 */
class SuperAdminAlert
{
    /** The sign-up page is public, so fake sign-ups must not be able to use up the SMS balance. */
    public const MAX_SIGN_UPS_PER_HOUR = 10;

    public const MAX_ORDERS_PER_HOUR = 30;

    public function __construct(private readonly SmsService $sms) {}

    public function signUp(Tenant $tenant): void
    {
        $shop = $this->short($tenant->name);

        $this->send("ALTRIX POS: new shop sign-up \"{$shop}\" ({$tenant->phone}) is waiting for your approval.", 'signup', self::MAX_SIGN_UPS_PER_HOUR, $tenant->id);
    }

    public function designOrder(InvoiceDesignOrder $order): void
    {
        $buyer = $this->short((string) ($order->tenant?->name ?? $order->user?->name));
        $design = $this->short((string) $order->design?->name);
        $amount = number_format((float) $order->amount_lkr, 2);

        $this->send("ALTRIX POS: \"{$buyer}\" sent a payment of LKR {$amount} for invoice design \"{$design}\". Please log in, check it and approve.", 'design_order', self::MAX_ORDERS_PER_HOUR, $order->tenant_id);
    }

    public function planOrder(InvoicePlanOrder $order): void
    {
        $buyer = $this->short((string) ($order->user?->invoiceProfile?->business_name ?: $order->user?->name));
        $plan = config("invoice_plans.plans.{$order->plan_code}.name", $order->plan_code);
        $amount = number_format((float) $order->amount_lkr, 2);

        $this->send("ALTRIX POS: \"{$buyer}\" sent a payment of LKR {$amount} for Invoice Studio plan \"{$plan}\". Please log in, check it and approve.", 'plan_order', self::MAX_ORDERS_PER_HOUR, $order->user?->tenant_id);
    }

    private function send(string $message, string $kind, int $maxPerHour, ?int $tenantId): void
    {
        $phones = User::where('is_super_admin', true)
            ->where('is_active', true)
            ->pluck('phone')
            ->map(fn (?string $phone) => SmsService::normalizePhone((string) $phone))
            ->filter()
            ->unique();

        if ($phones->isEmpty() || ! RateLimiter::attempt("super-admin-alert:{$kind}", $maxPerHour, fn () => true, 3600)) {
            return;
        }

        foreach ($phones as $phone) {
            $this->sms->sendFromPlatformTo($phone, $message, $kind, $tenantId);
        }
    }

    private function short(string $name): string
    {
        return Str::limit(Str::squish($name), 40);
    }
}
