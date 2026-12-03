<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'product_id', 'grn_id', 'batch_no', 'mfg_date', 'expiry_date',
    'cost_price_per_box', 'mrp_per_box', 'mrp_per_card', 'mrp_per_unit',
    'qty_in_base_units', 'is_active',
])]
class ProductBatch extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'mfg_date' => 'date',
            'expiry_date' => 'date',
            'cost_price_per_box' => 'decimal:2',
            'mrp_per_box' => 'decimal:2',
            'mrp_per_card' => 'decimal:2',
            'mrp_per_unit' => 'decimal:2',
            'qty_in_base_units' => 'decimal:3',
            'is_active' => 'boolean',
        ];
    }

    /**
     * FEFO: valid (strictly non-expired: expiry_date > today), active, in-stock batches ordered earliest-expiry first.
     *
     * @param  Builder<ProductBatch>  $query
     */
    public function scopeFefo(Builder $query): void
    {
        $query->where('is_active', true)
            ->where('qty_in_base_units', '>', 0)
            ->where(fn (Builder $q) => $q->whereNull('expiry_date')->orWhereDate('expiry_date', '>', today()))
            ->orderByRaw('expiry_date is null')
            ->orderBy('expiry_date')
            ->orderBy('id');
    }

    /**
     * Strictly expired batches (expiry_date <= today) with remaining stock.
     *
     * @param  Builder<ProductBatch>  $query
     */
    public function scopeExpired(Builder $query): void
    {
        $query->where('qty_in_base_units', '>', 0)
            ->whereNotNull('expiry_date')
            ->whereDate('expiry_date', '<=', today())
            ->orderBy('expiry_date');
    }

    /**
     * Batches expiring after today and within $days days.
     *
     * @param  Builder<ProductBatch>  $query
     */
    public function scopeExpiringWithin(Builder $query, int $days, int $minDays = 0): void
    {
        $query->where('qty_in_base_units', '>', 0)
            ->whereNotNull('expiry_date')
            ->whereDate('expiry_date', '>', today()->addDays($minDays))
            ->whereDate('expiry_date', '<=', today()->addDays($days))
            ->orderBy('expiry_date');
    }

    public function isExpired(): bool
    {
        return $this->expiry_date !== null && $this->expiry_date->lte(today());
    }

    /**
     * Cost per single base unit derived from cost_price_per_box.
     */
    public function costPerBaseUnit(?Product $product = null): float
    {
        $product ??= $this->product;
        $basePerBox = max(1, (int) ($product?->units_per_card ?: 1) * (int) ($product?->cards_per_box ?: 1));

        return round((float) $this->cost_price_per_box / $basePerBox, 4);
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * @return BelongsTo<Branch, $this>
     */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    /**
     * @return BelongsTo<Grn, $this>
     */
    public function grn(): BelongsTo
    {
        return $this->belongsTo(Grn::class);
    }
}
