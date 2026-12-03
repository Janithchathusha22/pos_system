<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['tenant_id', 'name', 'company_name', 'phone', 'email', 'address', 'credit_days', 'balance_due'])]
class Supplier extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'credit_days' => 'integer',
            'balance_due' => 'decimal:2',
        ];
    }

    /**
     * @return HasMany<Grn, $this>
     */
    public function grns(): HasMany
    {
        return $this->hasMany(Grn::class)->latest('id');
    }

    /**
     * @return HasMany<SupplierReturn, $this>
     */
    public function returns(): HasMany
    {
        return $this->hasMany(SupplierReturn::class)->latest('id');
    }
}
