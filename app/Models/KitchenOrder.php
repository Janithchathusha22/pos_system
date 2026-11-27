<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Kitchen Order Ticket (KOT). Status flow: pending -> cooking -> ready -> served.
 */
#[Fillable(['tenant_id', 'branch_id', 'restaurant_table_id', 'user_id', 'kot_no', 'order_type', 'status', 'items', 'ready_at'])]
class KitchenOrder extends Model
{
    use BelongsToTenant;

    public const STATUSES = ['pending', 'cooking', 'ready', 'served'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['items' => 'array', 'ready_at' => 'datetime'];
    }

    /**
     * @return BelongsTo<RestaurantTable, $this>
     */
    public function table(): BelongsTo
    {
        return $this->belongsTo(RestaurantTable::class, 'restaurant_table_id');
    }
}
