<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * A sellable pack size expressed in base units, e.g. Strip = 10 tablets, Box = 100 tablets, Bag = 50 kg.
 */
#[Fillable(['product_id', 'name', 'factor', 'barcode', 'sell_price'])]
class ProductUnit extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['factor' => 'decimal:4', 'sell_price' => 'decimal:2'];
    }
}
