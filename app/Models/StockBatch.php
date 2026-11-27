<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['branch_id', 'product_id', 'batch_no', 'mfg_date', 'expiry_date', 'quantity', 'cost_price'])]
class StockBatch extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'mfg_date' => 'date',
            'expiry_date' => 'date',
            'quantity' => 'decimal:3',
            'cost_price' => 'decimal:2',
        ];
    }

    /**
     * First-Expiry-First-Out ordering of sellable (non-expired, in-stock) batches.
     *
     * @param  Builder<StockBatch>  $query
     */
    public function scopeFefo(Builder $query): void
    {
        $query->where('quantity', '>', 0)
            ->where(fn (Builder $q) => $q->whereNull('expiry_date')->orWhereDate('expiry_date', '>=', today()))
            ->orderByRaw('expiry_date is null')
            ->orderBy('expiry_date')
            ->orderBy('id');
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
