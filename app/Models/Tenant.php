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
])]
class Tenant extends Model
{
    /** @use HasFactory<TenantFactory> */
    use HasFactory;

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
        ];
    }

    public function isSubscriptionActive(): bool
    {
        $status = $this->subscription_status ?? 'active';
        if ($status === 'suspended') {
            return false;
        }
        if ($this->subscription_expires_at !== null && $this->subscription_expires_at->lt(today())) {
            return false;
        }

        return true;
    }

    public function hasFeature(string $feature): bool
    {
        return in_array($feature, $this->features ?? [], true);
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
