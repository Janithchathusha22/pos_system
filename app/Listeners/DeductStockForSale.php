<?php

namespace App\Listeners;

use App\Events\SaleCompleted;
use App\Services\Inventory\StockService;

/**
 * Inventory module: applies the batch / IMEI / BOM allocations decided at checkout.
 * Runs inside the checkout transaction so stock and sale are committed atomically.
 */
class DeductStockForSale
{
    public function __construct(private StockService $stock) {}

    public function handle(SaleCompleted $event): void
    {
        $allocations = $event->sale->items->flatMap(fn ($item) => $item->allocations ?? [])->values()->all();

        $this->stock->applyAllocations($allocations, $event->sale->branch_id, -1, 'sale', $event->sale->id);
    }
}
