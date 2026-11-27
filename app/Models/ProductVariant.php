<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['product_id', 'options', 'sku', 'barcode', 'cost_price', 'sell_price'])]
class ProductVariant extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['options' => 'array', 'cost_price' => 'decimal:2', 'sell_price' => 'decimal:2'];
    }

    public function label(): string
    {
        return implode(' / ', array_values($this->options ?? []));
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
