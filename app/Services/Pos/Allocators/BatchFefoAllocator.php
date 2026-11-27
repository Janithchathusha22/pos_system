<?php

namespace App\Services\Pos\Allocators;

use App\Models\Product;
use App\Models\StockBatch;
use Illuminate\Validation\ValidationException;

/**
 * Pharmacy / perishables: consumes non-expired batches First-Expiry-First-Out.
 */
class BatchFefoAllocator implements StockAllocator
{
    public function allocate(Product $product, array $line, float $baseQuantity, int $branchId, bool $allowShortage): array
    {
        $remaining = $baseQuantity;
        $allocations = [];

        $batches = StockBatch::query()
            ->where('product_id', $product->id)
            ->where('branch_id', $branchId)
            ->fefo()
            ->lockForUpdate()
            ->get();

        foreach ($batches as $batch) {
            if ($remaining <= 0) {
                break;
            }

            $take = min($remaining, (float) $batch->quantity);
            $allocations[] = [
                'product_id' => $product->id,
                'batch_id' => $batch->id,
                'batch_no' => $batch->batch_no,
                'expiry_date' => $batch->expiry_date?->toDateString(),
                'quantity' => $take,
            ];
            $remaining = round($remaining - $take, 3);
        }

        if ($remaining > 0) {
            if (! $allowShortage) {
                throw ValidationException::withMessages([
                    'items' => __('Not enough non-expired batch stock for :product.', ['product' => $product->translated('name')]),
                ]);
            }

            $allocations[] = ['product_id' => $product->id, 'quantity' => $remaining];
        }

        return $allocations;
    }
}
