<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['tenant_id', 'name', 'phone', 'credit_limit', 'balance', 'loyalty_points'])]
class Customer extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['credit_limit' => 'decimal:2', 'balance' => 'decimal:2', 'loyalty_points' => 'integer'];
    }

    /**
     * @return HasMany<CustomerLedgerEntry, $this>
     */
    public function ledger(): HasMany
    {
        return $this->hasMany(CustomerLedgerEntry::class)->latest('id');
    }
}
