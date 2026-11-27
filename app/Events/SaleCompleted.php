<?php

namespace App\Events;

use App\Models\Sale;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Published by the POS module after a sale is persisted. Inventory, credit, loyalty and
 * kitchen modules react to it instead of being called directly (event-driven boundaries).
 */
class SaleCompleted
{
    use Dispatchable, SerializesModels;

    public function __construct(public Sale $sale) {}
}
