<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'grn_id', 'product_id', 'product_variant_id', 'product_batch_id',
    'quantity', 'paid_qty', 'free_bonus_qty', 'unit_type',
    'cost_price', 'new_sell_price', 'unit_cost', 'mrp', 'mrp_per_card', 'mrp_per_unit',
    'batch_no', 'expiry_date', 'serials',
])]
class GrnItem extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:3',
            'paid_qty' => 'decimal:3',
            'free_bonus_qty' => 'decimal:3',
            'cost_price' => 'decimal:2',
            'new_sell_price' => 'decimal:2',
            'unit_cost' => 'decimal:2',
            'mrp' => 'decimal:2',
            'mrp_per_card' => 'decimal:2',
            'mrp_per_unit' => 'decimal:2',
            'expiry_date' => 'date',
            'serials' => 'array',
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
