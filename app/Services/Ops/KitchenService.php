<?php

namespace App\Services\Ops;

use App\Models\KitchenOrder;

class KitchenService
{
    /**
     * @param  list<array{name: array<string, string>, quantity: float, note?: string|null}>  $items
     */
    public function createTicket(int $tenantId, int $branchId, ?int $userId, ?int $tableId, string $orderType, array $items, ?string $reference = null): KitchenOrder
    {
        $countToday = KitchenOrder::withoutGlobalScopes()
            ->where('branch_id', $branchId)
            ->whereDate('created_at', today())
            ->count();

        return KitchenOrder::create([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'restaurant_table_id' => $tableId,
            'user_id' => $userId,
            'kot_no' => 'KOT-'.str_pad((string) ($countToday + 1), 3, '0', STR_PAD_LEFT).($reference ? " ({$reference})" : ''),
            'order_type' => $orderType,
            'items' => $items,
        ]);
    }
}
