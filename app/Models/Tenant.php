<?php

namespace App\Models;

use Database\Factories\TenantFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'name', 'industry', 'plan', 'subscription_status', 'subscription_expires_at',
    'features', 'default_locale', 'currency', 'vat_rate', 'sscl_rate',
    'service_charge_rate', 'prices_include_tax', 'receipt_header', 'receipt_footer',
    'phone', 'vat_number', 'pharmacy_license_no', 'receipt_width', 'logo_path', 'invoice_settings',
    'blocked_features', 'monthly_fee', 'subscription_starts_at',
])]
class Tenant extends Model
{
    /** @use HasFactory<TenantFactory> */
    use HasFactory;

    /** Sign-ups the super admin has not approved. */
    public const NOT_APPROVED = ['pending', 'rejected'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'features' => 'array',
            'receipt_header' => 'array',
            'receipt_footer' => 'array',
            'invoice_settings' => 'array',
            'vat_rate' => 'decimal:2',
            'sscl_rate' => 'decimal:2',
            'service_charge_rate' => 'decimal:2',
            'prices_include_tax' => 'boolean',
            'receipt_width' => 'integer',
            'subscription_expires_at' => 'date',
            'subscription_starts_at' => 'date',
            'blocked_features' => 'array',
            'monthly_fee' => 'decimal:2',
        ];
    }

    public function isNotApproved(): bool
    {
        return in_array($this->subscription_status, self::NOT_APPROVED, true);
    }

    public function isSubscriptionActive(): bool
    {
        $status = $this->subscription_status ?? 'active';
        if ($status === 'suspended' || $this->isNotApproved()) {
            return false;
        }
        if ($this->subscription_expires_at !== null && $this->subscription_expires_at->lt(today())) {
            return false;
        }

        return true;
    }

    public function hasFeature(string $feature): bool
    {
        return in_array($feature, $this->effectiveFeatures(), true);
    }

    /**
     * Features turned on for the shop, without those the super admin blocked.
     *
     * @return list<string>
     */
    public function effectiveFeatures(): array
    {
        return array_values(array_diff($this->features ?? [], $this->blocked_features ?? []));
    }

    /**
     * URL prefixes of general modules the super admin blocked.
     *
     * @return list<string>
     */
    public function blockedPaths(): array
    {
        return collect(config('industries.modules', []))
            ->only($this->blocked_features ?? [])
            ->flatMap(fn (array $module) => $module['paths'])
            ->values()
            ->all();
    }

    /**
     * Whole days until the end date (0 = ends today, negative = ended), or null when unlimited.
     */
    public function subscriptionDaysLeft(): ?int
    {
        return $this->subscription_expires_at === null
            ? null
            : (int) today()->diffInDays($this->subscription_expires_at, false);
    }

    /**
     * @return HasMany<Branch, $this>
     */
    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class);
    }

    /**
     * @return HasMany<User, $this>
     */
    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
