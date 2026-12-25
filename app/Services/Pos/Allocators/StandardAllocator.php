<?php

namespace App\Services\Pos\Allocators;

use App\Models\Product;
use App\Models\StockLevel;
use App\Services\Manufacturing\ManufacturingService;
use Illuminate\Validation\ValidationException;

/**
 * Plain SKU, weighed item or variant: deducts from the branch stock level.
 * Supports PosAcc-style Auto-Build when an assembly product has `auto_build = true`.
 */
class StandardAllocator implements StockAllocator
{
    public function allocate(Product $product, array $line, float $baseQuantity, int $branchId, bool $allowShortage): array
    {
        if (! $product->track_stock) {
            return [];
        }

        $variantId = $line['variant_id'] ?? null;

        if (! $allowShortage) {
            $available = (float) StockLevel::query()
                ->where('branch_id', $branchId)
                ->where('product_id', $product->id)
                ->where('product_variant_id', $variantId)
                ->value('quantity');

            if ($available + 0.0001 < $baseQuantity && $variantId === null && $product->auto_build && $product->recipeItems()->exists()) {
                $shortfall = ceil(($baseQuantity - max(0, $available)) * 1000) / 1000;
                app(ManufacturingService::class)->build(
                    $product,
                    $shortfall,
                    $branchId,
                    auth()->user(),
                    null,
                    true,
                    'Auto-built during POS checkout',
                );

                $available = (float) StockLevel::query()
                    ->where('branch_id', $branchId)
                    ->where('product_id', $product->id)
                    ->whereNull('product_variant_id')
                    ->value('quantity');
            }

            if ($available + 0.0001 < $baseQuantity) {
                throw ValidationException::withMessages([
                    'items' => __('Insufficient stock for :product (available :available).', [
                        'product' => $product->translated('name'),
                        'available' => rtrim(rtrim(number_format($available, 3, '.', ''), '0'), '.'),
                    ]),
                ]);
            }
        }

        return [['product_id' => $product->id, 'variant_id' => $variantId, 'quantity' => $baseQuantity]];
    }
}
