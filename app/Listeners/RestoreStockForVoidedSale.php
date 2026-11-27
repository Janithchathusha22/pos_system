<?php

namespace App\Listeners;

use App\Events\SaleVoided;
use App\Services\Inventory\StockService;

class RestoreStockForVoidedSale
{
    public function __construct(private StockService $stock) {}

    public function handle(SaleVoided $event): void
    {
        $allocations = $event->sale->items->flatMap(fn ($item) => $item->allocations ?? [])->values()->all();

        $this->stock->applyAllocations($allocations, $event->sale->branch_id, 1, 'void', $event->sale->id);
    }
}
