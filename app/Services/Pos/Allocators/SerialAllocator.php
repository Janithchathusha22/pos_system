<?php

namespace App\Services\Pos\Allocators;

use App\Models\Product;
use App\Models\SerialNumber;
use Illuminate\Validation\ValidationException;

/**
 * Phone shops: one unit = one IMEI / serial, which must be in stock at this branch.
 */
class SerialAllocator implements StockAllocator
{
    public function allocate(Product $product, array $line, float $baseQuantity, int $branchId, bool $allowShortage): array
    {
        $serials = array_values(array_unique(array_filter($line['serials'] ?? [])));

        if (count($serials) !== (int) $baseQuantity || floor($baseQuantity) !== $baseQuantity) {
            throw ValidationException::withMessages([
                'items' => __('Scan exactly :count IMEI / serial number(s) for :product.', [
                    'count' => (int) $baseQuantity,
                    'product' => $product->translated('name'),
                ]),
            ]);
        }

        $found = SerialNumber::query()
            ->where('product_id', $product->id)
            ->where('branch_id', $branchId)
            ->where('status', 'in_stock')
            ->whereIn('serial', $serials)
            ->lockForUpdate()
            ->get()
            ->keyBy('serial');

        $allocations = [];

        foreach ($serials as $serial) {
            $record = $found->get($serial);

            if ($record === null && ! $allowShortage) {
                throw ValidationException::withMessages([
                    'items' => __('IMEI / serial :serial is not in stock.', ['serial' => $serial]),
                ]);
            }

            $allocations[] = [
                'product_id' => $product->id,
                'serial_id' => $record?->id,
                'serial' => $serial,
                'quantity' => 1,
            ];
        }

        return $allocations;
    }
}
