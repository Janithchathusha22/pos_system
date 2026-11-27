<?php

namespace App\Services\Pos\Allocators;

use App\Models\Product;

/**
 * Restaurants: selling a dish deducts its Bill-of-Materials ingredients. Kitchens are
 * never blocked on ingredient shortages; negative balances surface in stock reports.
 */
class RecipeAllocator implements StockAllocator
{
    public function allocate(Product $product, array $line, float $baseQuantity, int $branchId, bool $allowShortage): array
    {
        return $product->recipeItems
            ->map(fn ($item) => [
                'product_id' => $item->ingredient_id,
                'quantity' => round((float) $item->quantity * $baseQuantity, 3),
            ])
            ->values()
            ->all();
    }
}
