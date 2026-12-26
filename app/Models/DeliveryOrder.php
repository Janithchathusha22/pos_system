<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * Order from Uber Eats or PickMe Food. Status flow: new -> accepted -> ready -> done (or rejected / cancelled).
 * `items`: list of {product_id, name, code, quantity, price, note}; price is for one unit, options included.
 */
#[Fillable([
    'tenant_id', 'branch_id', 'platform', 'external_id', 'display_no', 'status', 'customer_name', 'customer_phone',
    'items', 'total', 'note', 'error', 'bill_key', 'sale_id', 'kitchen_order_id', 'handled_by', 'placed_at',
])]
class DeliveryOrder extends Model
{
    use BelongsToTenant;

    protected static function booted(): void
    {
        static::creating(fn (DeliveryOrder $order) => $order->bill_key ??= (string) Str::uuid());
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['items' => 'array', 'total' => 'decimal:2', 'placed_at' => 'datetime'];
    }

    /** Orders typed in by the shop have no id at the platform, so the platform is not called for them. */
    public function isFromUber(): bool
    {
        return $this->platform === DeliveryPlatform::UBER_EATS && $this->external_id !== null;
    }

    /**
     * @return BelongsTo<Sale, $this>
     */
    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }
}
