<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Hash;

#[Fillable([
    'tenant_id', 'branch_id', 'customer_id', 'member_code', 'full_name', 'phone', 'email', 'nic_no',
    'gender', 'date_of_birth', 'emergency_contact', 'blood_group', 'height_cm', 'weight_kg', 'medical_notes',
    'plan_name', 'plan_fee', 'plan_days', 'join_date', 'membership_start', 'membership_expiry',
    'next_payment_due', 'status', 'biometric_template_id', 'rfid_card_uid', 'portal_pin', 'last_check_in_at', 'notes',
])]
#[Hidden(['portal_pin'])]
class GymMember extends Model
{
    use BelongsToTenant;

    public const PLANS = [
        'Monthly' => 30,
        'Quarterly (3 Months)' => 90,
        'Half-Yearly (6 Months)' => 180,
        'Annual (1 Year)' => 365,
        'Personal Training' => 30,
        'Day Pass' => 1,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date',
            'join_date' => 'date',
            'membership_start' => 'date',
            'membership_expiry' => 'date',
            'next_payment_due' => 'date',
            'last_check_in_at' => 'datetime',
            'plan_fee' => 'decimal:2',
            'plan_days' => 'integer',
            'height_cm' => 'decimal:1',
            'weight_kg' => 'decimal:1',
            'portal_pin' => 'hashed',
        ];
    }

    public function pinMatches(string $pin): bool
    {
        return $this->portal_pin !== null && Hash::check($pin, $this->portal_pin);
    }

    public function isExpired(): bool
    {
        return $this->membership_expiry !== null && $this->membership_expiry->lt(today());
    }

    /**
     * @return BelongsTo<Customer, $this>
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /**
     * @return HasMany<GymSchedule, $this>
     */
    public function schedules(): HasMany
    {
        return $this->hasMany(GymSchedule::class);
    }

    /**
     * @return HasMany<GymAttendance, $this>
     */
    public function attendances(): HasMany
    {
        return $this->hasMany(GymAttendance::class);
    }
}
