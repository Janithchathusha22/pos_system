<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Traits\HasRoles;

#[Fillable(['tenant_id', 'branch_id', 'name', 'email', 'locale', 'password', 'pin', 'is_active', 'is_super_admin', 'phone'])]
#[Hidden(['password', 'remember_token', 'pin'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasRoles, Notifiable;

    public const ROLES = ['owner', 'manager', 'cashier', 'chef', 'receptionist'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'pin' => 'hashed',
            'is_active' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<Tenant, $this>
     */
    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    /**
     * @return BelongsTo<Branch, $this>
     */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function isManager(): bool
    {
        return $this->hasAnyRole(['owner', 'manager']);
    }

    public function pinMatches(string $pin): bool
    {
        return $this->pin !== null && Hash::check($pin, $this->pin);
    }

    public function isSuperAdmin(): bool
    {
        return (bool) ($this->is_super_admin ?? false);
    }

    public function hasActivePosShop(): bool
    {
        return $this->tenant_id !== null
            && $this->tenant !== null
            && $this->tenant->isSubscriptionActive();
    }

    /**
     * @return HasOne<InvoiceProfile, $this>
     */
    public function invoiceProfile(): HasOne
    {
        return $this->hasOne(InvoiceProfile::class);
    }

    /**
     * @return HasOne<InvoiceSubscription, $this>
     */
    public function invoiceSubscription(): HasOne
    {
        return $this->hasOne(InvoiceSubscription::class);
    }

    /**
     * @return HasMany<InvoicePlanOrder, $this>
     */
    public function invoicePlanOrders(): HasMany
    {
        return $this->hasMany(InvoicePlanOrder::class);
    }

    /**
     * @return HasMany<StandaloneInvoice, $this>
     */
    public function standaloneInvoices(): HasMany
    {
        return $this->hasMany(StandaloneInvoice::class);
    }
}
