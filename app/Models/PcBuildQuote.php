<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'customer_id', 'user_id', 'quote_no',
    'customer_name', 'customer_phone', 'build_title', 'items',
    'estimated_wattage', 'compatibility_notes', 'subtotal', 'assembly_fee',
    'discount', 'total', 'status', 'valid_until', 'converted_sale_id', 'notes',
])]
class PcBuildQuote extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'items' => 'array',
            'compatibility_notes' => 'array',
            'estimated_wattage' => 'integer',
            'subtotal' => 'decimal:2',
            'assembly_fee' => 'decimal:2',
            'discount' => 'decimal:2',
            'total' => 'decimal:2',
            'valid_until' => 'date',
        ];
    }

    /**
     * @return BelongsTo<Customer, $this>
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
