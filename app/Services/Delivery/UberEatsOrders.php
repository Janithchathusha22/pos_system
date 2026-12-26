<?php

namespace App\Services\Delivery;

use App\Models\DeliveryConnection;
use App\Models\DeliveryOrder;
use App\Models\DeliveryPlatform;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Turns Uber Eats webhooks into orders on the shop's Online Orders screen.
 */
class UberEatsOrders
{
    public function __construct(private readonly UberEatsClient $uber) {}

    /**
     * Saves the order first and then loads its details, so staff see it even when Uber's API is slow.
     */
    public function receive(string $orderId, string $storeId): void
    {
        $connection = DeliveryConnection::where('platform', DeliveryPlatform::UBER_EATS)
            ->where('external_store_id', $storeId)
            ->where('is_allowed', true)
            ->first();

        if ($connection === null) {
            logger()->warning('Uber Eats order for a store without permission.', ['store_id' => $storeId, 'order_id' => $orderId]);

            return;
        }

        $order = DeliveryOrder::createOrFirst(
            ['platform' => DeliveryPlatform::UBER_EATS, 'external_id' => $orderId],
            [
                'tenant_id' => $connection->tenant_id,
                'branch_id' => $connection->branch_id,
                'display_no' => strtoupper(substr($orderId, -5)),
                'placed_at' => now(),
            ],
        );

        if ($order->items === null) {
            $this->loadDetails($order);
        }
    }

    public function loadDetails(DeliveryOrder $order): void
    {
        $data = $this->uber->order($order->external_id);
        $items = array_map($this->item(...), $data['cart']['items'] ?? []);

        $order->update([
            'display_no' => Str::limit((string) ($data['display_id'] ?? $order->display_no), 40, ''),
            'customer_name' => Str::limit(trim(($data['eater']['first_name'] ?? '').' '.($data['eater']['last_name'] ?? '')), 120, '') ?: null,
            'customer_phone' => Str::limit(trim(($data['eater']['phone'] ?? '').(isset($data['eater']['phone_code']) ? ' #'.$data['eater']['phone_code'] : '')), 40, '') ?: null,
            'items' => $items ?: null,
            // The shop's part of the bill. Uber's own fees are not the shop's sale.
            'total' => round(array_sum(array_map(fn (array $item) => $item['price'] * $item['quantity'], $items)), 2),
            'note' => Str::limit((string) ($data['cart']['special_instructions'] ?? ''), 490) ?: null,
            'placed_at' => isset($data['placed_at']) ? Carbon::parse($data['placed_at'])->utc() : $order->placed_at,
            'error' => null,
        ]);

        if (in_array($data['current_state'] ?? null, ['CANCELED', 'DENIED'], true)) {
            DeliveryOrder::whereKey($order->id)->where('status', 'new')->update(['status' => 'cancelled']);
        }
    }

    /**
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>
     */
    private function item(array $item): array
    {
        $quantity = max(1, (int) ($item['quantity'] ?? 1));
        // Uber sends money in cents. total_price is for the whole line, with the chosen options.
        $lineTotal = ($item['price']['total_price']['amount'] ?? 0) / 100;
        $options = collect($item['selected_modifier_groups'] ?? [])
            ->flatMap(fn (array $group) => $group['selected_items'] ?? [])
            ->map(fn (array $option) => ($option['quantity'] ?? 1) > 1 ? "{$option['quantity']}x {$option['title']}" : $option['title']);

        return [
            'product_id' => null,
            'name' => (string) ($item['title'] ?? 'Item'),
            'code' => $item['external_data'] ?? null,
            'quantity' => $quantity,
            'price' => round($lineTotal / $quantity, 2),
            'note' => $options->push($item['special_instructions'] ?? null)->filter()->implode(', ') ?: null,
        ];
    }
}
