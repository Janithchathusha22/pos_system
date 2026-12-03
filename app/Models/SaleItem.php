<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * `allocations` records exactly which batches / serials were consumed, so returns and voids can restore them.
 */
#[Fillable([
    'sale_id', 'product_id', 'product_variant_id', 'product_batch_id', 'name',
    'unit_name', 'sold_unit_type', 'unit_factor', 'quantity', 'sold_qty', 'deducted_base_qty',
    'unit_price', 'cost_price', 'discount', 'line_total', 'allocations', 'dosage_instruction_json', 'note',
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
            'dosage_instruction_json' => 'array',
            'unit_factor' => 'decimal:4',
            'quantity' => 'decimal:3',
            'sold_qty' => 'decimal:3',
            'deducted_base_qty' => 'decimal:3',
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

    /**
     * @return BelongsTo<ProductBatch, $this>
     */
    public function batch(): BelongsTo
    {
        return $this->belongsTo(ProductBatch::class, 'product_batch_id');
    }
}
