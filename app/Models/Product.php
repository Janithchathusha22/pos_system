<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use App\Models\Concerns\HasTranslations;
use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

#[Fillable([
    'tenant_id', 'category_id', 'name', 'brand_name', 'generic_name', 'strength', 'dosage_form',
    'rack_location', 'drug_schedule', 'requires_prescription', 'sku', 'barcode', 'type',
    'base_unit', 'base_unit_name', 'units_per_card', 'cards_per_box', 'allow_loose_selling',
    'cost_price', 'assembly_overhead_cost', 'sell_price', 'wholesale_price', 'track_stock', 'is_taxable',
    'send_to_kitchen', 'auto_build', 'reorder_level', 'warranty_months', 'meta', 'is_active',
])]
class Product extends Model
{
    /** @use HasFactory<ProductFactory> */
    use BelongsToTenant, HasFactory, HasTranslations;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'name' => 'array',
            'meta' => 'array',
            'cost_price' => 'decimal:2',
            'assembly_overhead_cost' => 'decimal:2',
            'sell_price' => 'decimal:2',
            'wholesale_price' => 'decimal:2',
            'reorder_level' => 'decimal:3',
            'units_per_card' => 'integer',
            'cards_per_box' => 'integer',
            'requires_prescription' => 'boolean',
            'allow_loose_selling' => 'boolean',
            'track_stock' => 'boolean',
            'is_taxable' => 'boolean',
            'send_to_kitchen' => 'boolean',
            'auto_build' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Product $product): void {
            $product->search_text = mb_strtolower(implode(' ', array_filter([
                ...array_values($product->name ?? []),
                $product->brand_name,
                $product->generic_name,
                $product->strength,
                $product->rack_location,
                $product->sku,
                $product->barcode,
            ])));
        });
    }

    /**
     * Trilingual search (EN/SI/TA), SKU or barcode. Uses the pg_trgm GIN index on PostgreSQL.
     *
     * @param  Builder<Product>  $query
     */
    public function scopeSearch(Builder $query, ?string $term): void
    {
        if (blank($term)) {
            return;
        }

        $term = mb_strtolower(trim($term));
        $operator = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';

        $query->where(function (Builder $inner) use ($term, $operator): void {
            $inner->where('search_text', $operator, '%'.$term.'%')
                ->orWhere('barcode', $term)
                ->orWhereHas('variants', fn (Builder $variant) => $variant->where('barcode', $term))
                ->orWhereHas('units', fn (Builder $unit) => $unit->where('barcode', $term));
        });
    }

    /**
     * @return BelongsTo<Category, $this>
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    /**
     * @return HasMany<ProductUnit, $this>
     */
    public function units(): HasMany
    {
        return $this->hasMany(ProductUnit::class);
    }

    /**
     * @return HasMany<ProductVariant, $this>
     */
    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    /**
     * @return HasMany<StockLevel, $this>
     */
    public function stockLevels(): HasMany
    {
        return $this->hasMany(StockLevel::class);
    }

    /**
     * @return HasMany<StockBatch, $this>
     */
    public function batches(): HasMany
    {
        return $this->hasMany(StockBatch::class);
    }

    /**
     * @return HasMany<ProductBatch, $this>
     */
    public function productBatches(): HasMany
    {
        return $this->hasMany(ProductBatch::class);
    }

    public function baseUnitsPerBox(): int
    {
        return max(1, (int) ($this->units_per_card ?: 1) * (int) ($this->cards_per_box ?: 1));
    }

    /**
     * @return HasMany<SerialNumber, $this>
     */
    public function serials(): HasMany
    {
        return $this->hasMany(SerialNumber::class);
    }

    /**
     * @return HasMany<RecipeItem, $this>
     */
    public function recipeItems(): HasMany
    {
        return $this->hasMany(RecipeItem::class);
    }
}
