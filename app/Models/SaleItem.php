<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * `allocations` records exactly which batches / serials were consumed, so returns and voids can restore them.
 */
#[Fillable([
    'sale_id', 'product_id', 'product_variant_id', 'name', 'unit_name', 'unit_factor', 'quantity',
    'unit_price', 'cost_price', 'discount', 'line_total', 'allocations', 'note',
])]
class SaleItem extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'name' => 'array',
            'allocations' => 'array',
            'unit_factor' => 'decimal:4',
            'quantity' => 'decimal:3',
            'unit_price' => 'decimal:2',
            'cost_price' => 'decimal:2',
            'discount' => 'decimal:2',
            'line_total' => 'decimal:2',
        ];
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
