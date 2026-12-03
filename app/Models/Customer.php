<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'tenant_id', 'name', 'phone', 'age', 'gender', 'nic_no',
    'allergies', 'chronic_conditions', 'next_refill_date',
    'credit_limit', 'balance', 'loyalty_points',
])]
class Customer extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'age' => 'integer',
            'next_refill_date' => 'date',
            'credit_limit' => 'decimal:2',
            'balance' => 'decimal:2',
            'loyalty_points' => 'integer',
        ];
    }

    /**
     * @return HasMany<CustomerLedgerEntry, $this>
     */
    public function ledger(): HasMany
    {
        return $this->hasMany(CustomerLedgerEntry::class)->latest('id');
    }

    /**
     * @return HasMany<Prescription, $this>
     */
    public function prescriptions(): HasMany
    {
        return $this->hasMany(Prescription::class, 'patient_id')->latest('id');
    }
}
