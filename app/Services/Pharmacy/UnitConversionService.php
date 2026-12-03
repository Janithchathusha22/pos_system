<?php

namespace App\Services\Pharmacy;

use App\Models\Product;
use App\Models\ProductBatch;

/**
 * Converts between Box, Card/Strip, and Loose Base Units for pharmacy billing & inventory.
 */
class UnitConversionService
{
    /**
     * Number of base units in 1 unit of $unitType ('box' | 'card' | 'unit').
     */
    public function factorFor(Product $product, string $unitType): int
    {
        $unitsPerCard = max(1, (int) ($product->units_per_card ?: 1));
        $cardsPerBox = max(1, (int) ($product->cards_per_box ?: 1));

        return match ($unitType) {
            'box' => $unitsPerCard * $cardsPerBox,
            'card' => $unitsPerCard,
            default => 1,
        };
    }

    /**
     * Converts sold quantity in ($unitType) into base units to deduct from product_batches.
     */
    public function toBaseUnits(Product $product, string $unitType, float $soldQty): float
    {
        return round($soldQty * $this->factorFor($product, $unitType), 3);
    }

    /**
     * Resolves the selling unit price (MRP) for the given batch and unit type.
     */
    public function unitPriceFor(Product $product, ?ProductBatch $batch, string $unitType): float
    {
        $unitsPerCard = max(1, (int) ($product->units_per_card ?: 1));
        $cardsPerBox = max(1, (int) ($product->cards_per_box ?: 1));

        if ($batch !== null) {
            if ($unitType === 'box' && (float) $batch->mrp_per_box > 0) {
                return (float) $batch->mrp_per_box;
            }
            if ($unitType === 'card' && (float) $batch->mrp_per_card > 0) {
                return (float) $batch->mrp_per_card;
            }
            if ($unitType === 'unit' && (float) $batch->mrp_per_unit > 0) {
                return (float) $batch->mrp_per_unit;
            }
            if ((float) $batch->mrp_per_box > 0) {
                return match ($unitType) {
                    'box' => (float) $batch->mrp_per_box,
                    'card' => round((float) $batch->mrp_per_box / $cardsPerBox, 2),
                    default => round((float) $batch->mrp_per_box / ($cardsPerBox * $unitsPerCard), 2),
                };
            }
        }

        $baseSell = (float) $product->sell_price;

        return round($baseSell * $this->factorFor($product, $unitType), 2);
    }

    /**
     * Formats base-unit stock into human-readable Box / Card / Loose breakdown.
     */
    public function formatBreakdown(Product $product, float $baseQty): string
    {
        $qty = (int) floor(max(0, $baseQty));
        $unitsPerCard = max(1, (int) ($product->units_per_card ?: 1));
        $cardsPerBox = max(1, (int) ($product->cards_per_box ?: 1));
        $perBox = $unitsPerCard * $cardsPerBox;
        $baseLabel = $product->base_unit_name ?: $product->base_unit ?: 'unit';

        if ($perBox <= 1) {
            return "{$qty} {$baseLabel}";
        }

        $boxes = intdiv($qty, $perBox);
        $rem = $qty % $perBox;
        $cards = $unitsPerCard > 1 ? intdiv($rem, $unitsPerCard) : 0;
        $loose = $unitsPerCard > 1 ? $rem % $unitsPerCard : $rem;

        $parts = [];
        if ($boxes > 0) {
            $parts[] = "{$boxes} Box";
        }
        if ($cards > 0) {
            $parts[] = "{$cards} Card";
        }
        if ($loose > 0 || $parts === []) {
            $parts[] = "{$loose} {$baseLabel}";
        }

        return implode(' · ', $parts);
    }
}
