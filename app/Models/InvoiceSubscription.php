<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'user_id', 'plan_code', 'invoice_limit', 'invoices_used',
    'lifetime_invoices_issued', 'status', 'starts_at', 'expires_at', 'last_order_id',
])]
class InvoiceSubscription extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'invoice_limit' => 'integer',
            'invoices_used' => 'integer',
            'lifetime_invoices_issued' => 'integer',
            'starts_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }

    public function isSuspended(): bool
    {
        return $this->status === 'suspended';
    }

    public function remainingInvoices(): int
    {
        return max(0, (int) $this->invoice_limit - (int) $this->invoices_used);
    }

    public function canIssueInvoice(): bool
    {
        return ! $this->isSuspended() && ! $this->isExpired() && $this->remainingInvoices() > 0;
    }

    public function daysLeft(): ?int
    {
        if ($this->expires_at === null) {
            return null;
        }

        return (int) now()->startOfDay()->diffInDays($this->expires_at->copy()->startOfDay(), false);
    }

    /**
     * @return array<string, mixed>
     */
    public function planMeta(): array
    {
        $plans = config('invoice_plans.plans', []);

        return $plans[$this->plan_code] ?? [
            'code' => $this->plan_code,
            'name' => ucfirst(str_replace('_', ' ', $this->plan_code)),
            'invoice_limit' => $this->invoice_limit,
            'price_lkr' => 0,
        ];
    }
}
