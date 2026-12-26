<?php

namespace App\Listeners;

use App\Events\SaleCompleted;
use App\Models\DeliveryPlatform;
use App\Models\Product;
use App\Services\Ops\KitchenService;

/**
 * Hospitality module: quick-service (takeaway / delivery / counter) sales with kitchen items get a KOT
 * automatically. Dine-in tables fire their KOTs from the floor map before billing.
 */
class CreateKitchenTicketForSale
{
    public function __construct(private KitchenService $kitchen) {}

    public function handle(SaleCompleted $event): void
    {
        $sale = $event->sale;

        // Uber Eats and PickMe orders already sent their own ticket when they were accepted.
        if (isset(DeliveryPlatform::NAMES[$sale->order_type]) || $sale->restaurant_table_id !== null || ! $sale->tenant?->hasFeature('kitchen')) {
            return;
        }

        $kitchenProductIds = Product::withoutGlobalScopes()
            ->whereIn('id', $sale->items->pluck('product_id'))
            ->where('send_to_kitchen', true)
            ->pluck('id');

        $items = $sale->items
            ->whereIn('product_id', $kitchenProductIds)
            ->map(fn ($item) => ['name' => $item->name, 'quantity' => (float) $item->quantity, 'note' => $item->note])
            ->values()
            ->all();

        if ($items === []) {
            return;
        }

        $this->kitchen->createTicket($sale->tenant_id, $sale->branch_id, $sale->user_id, null, $sale->order_type, $items, $sale->invoice_no);
    }
}
