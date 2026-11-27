<?php

namespace App\Services\Pos\Allocators;

use App\Models\Product;

/**
 * Strategy for validating stock and deciding exactly what a sale line consumes.
 */
interface StockAllocator
{
    /**
     * @param  array{variant_id?: int|null, serials?: list<string>|null}  $line
     * @return list<array{product_id: int, variant_id?: int|null, batch_id?: int|null, serial_id?: int|null, batch_no?: string|null, expiry_date?: string|null, serial?: string|null, quantity: float}>
     */
    public function allocate(Product $product, array $line, float $baseQuantity, int $branchId, bool $allowShortage): array;
}
