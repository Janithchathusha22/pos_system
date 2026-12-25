<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'job_no', 'sale_id', 'customer_id',
    'recipient_name', 'recipient_phone', 'delivery_address',
    'courier_service', 'tracking_no', 'vehicle_or_rider',
    'delivery_charge', 'cod_amount', 'shipping_expense',
    'status', 'dispatched_at', 'delivered_at', 'notes', 'user_id',
])]
class ShippingJob extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'delivery_charge' => 'decimal:2',
            'cod_amount' => 'decimal:2',
            'shipping_expense' => 'decimal:2',
            'dispatched_at' => 'datetime',
            'delivered_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Sale, $this>
     */
    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    /**
     * @return BelongsTo<Branch, $this>
     */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
