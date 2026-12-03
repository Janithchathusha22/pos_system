<?php

namespace App\Services\Pharmacy;

use App\Models\Product;
use App\Models\ProductBatch;
use Illuminate\Validation\ValidationException;

/**
 * Enforces FEFO (First Expired, First Out) and hard-blocks expired batches (expiry_date <= today).
 */
class FefoBatchService
{
    /**
     * Resolves and locks the batch(es) to deduct for a pharmacy sale line.
     *
     * @return array{primary_batch: ProductBatch, allocations: list<array<string, mixed>>, effective_cost_per_base: float}
     */
    public function allocateForSale(Product $product, int $branchId, float $baseQty, ?int $requestedBatchId = null, bool $allowShortage = false): array
    {
        if ($requestedBatchId !== null) {
            $batch = ProductBatch::query()
                ->whereKey($requestedBatchId)
                ->where('branch_id', $branchId)
                ->where('product_id', $product->id)
                ->lockForUpdate()
                ->first();

            if ($batch === null) {
                throw ValidationException::withMessages([
                    'items' => __('Selected batch was not found for :product.', ['product' => $product->translated('name')]),
                ]);
            }

            if ($batch->isExpired()) {
                throw ValidationException::withMessages([
                    'items' => __('EXPIRED STOCK BLOCKED: Batch :batch of :product expired on :date and cannot be billed.', [
                        'batch' => $batch->batch_no,
                        'product' => $product->translated('name'),
                        'date' => $batch->expiry_date?->toDateString(),
                    ]),
                ]);
            }

            if (! $allowShortage && (float) $batch->qty_in_base_units + 0.0001 < $baseQty) {
                throw ValidationException::withMessages([
                    'items' => __('Insufficient stock in Batch :batch for :product (available: :avail).', [
                        'batch' => $batch->batch_no,
                        'product' => $product->translated('name'),
                        'avail' => (float) $batch->qty_in_base_units,
                    ]),
                ]);
            }

            return [
                'primary_batch' => $batch,
                'allocations' => [[
                    'product_id' => $product->id,
                    'product_batch_id' => $batch->id,
                    'batch_no' => $batch->batch_no,
                    'expiry_date' => $batch->expiry_date?->toDateString(),
                    'quantity' => $baseQty,
                ]],
                'effective_cost_per_base' => $batch->costPerBaseUnit($product),
            ];
        }

        // FEFO auto-selection across strictly non-expired active batches
        $batches = ProductBatch::query()
            ->where('branch_id', $branchId)
            ->where('product_id', $product->id)
            ->fefo()
            ->lockForUpdate()
            ->get();

        if ($batches->isEmpty()) {
            $hasExpired = ProductBatch::query()
                ->where('branch_id', $branchId)
                ->where('product_id', $product->id)
                ->expired()
                ->exists();

            throw ValidationException::withMessages([
                'items' => $hasExpired
                    ? __('EXPIRED STOCK BLOCKED: Only expired batches remain for :product.', ['product' => $product->translated('name')])
                    : __('No valid in-stock batch available for :product.', ['product' => $product->translated('name')]),
            ]);
        }

        $remaining = $baseQty;
        $allocations = [];
        $weightedCost = 0.0;

        foreach ($batches as $batch) {
            if ($remaining <= 0) {
                break;
            }

            $take = min($remaining, (float) $batch->qty_in_base_units);
            $allocations[] = [
                'product_id' => $product->id,
                'product_batch_id' => $batch->id,
                'batch_no' => $batch->batch_no,
                'expiry_date' => $batch->expiry_date?->toDateString(),
                'quantity' => round($take, 3),
            ];
            $weightedCost += $take * $batch->costPerBaseUnit($product);
            $remaining = round($remaining - $take, 3);
        }

        if ($remaining > 0 && ! $allowShortage) {
            throw ValidationException::withMessages([
                'items' => __('Not enough non-expired stock for :product (short by :short).', [
                    'product' => $product->translated('name'),
                    'short' => $remaining,
                ]),
            ]);
        }

        return [
            'primary_batch' => $batches->first(),
            'allocations' => $allocations,
            'effective_cost_per_base' => $baseQty > 0 ? round($weightedCost / $baseQty, 4) : 0.0,
        ];
    }
}
