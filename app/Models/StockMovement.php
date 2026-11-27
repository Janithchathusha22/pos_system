<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Immutable stock ledger row (IN, OUT, ADJUST, TRANSFER).
 */
#[Fillable([
    'tenant_id', 'branch_id', 'product_id', 'product_variant_id', 'stock_batch_id', 'user_id',
    'type', 'quantity', 'balance_after', 'reference_type', 'reference_id', 'note',
])]
class StockMovement extends Model
{
    use BelongsToTenant;

    public const UPDATED_AT = null;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['quantity' => 'decimal:3', 'balance_after' => 'decimal:3'];
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
