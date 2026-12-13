<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'serial_number_id', 'product_id', 'sale_id',
    'customer_id', 'supplier_id', 'user_id', 'claim_no', 'serial_number',
    'customer_name', 'customer_phone', 'fault_description', 'status',
    'resolution_notes', 'replacement_serial', 'purchased_at',
    'warranty_expires_at', 'resolved_at',
])]
class WarrantyClaim extends Model
{
    use BelongsToTenant;

    public const STATUSES = ['received', 'sent_to_supplier', 'repaired', 'replaced', 'rejected', 'closed'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'purchased_at' => 'date',
            'warranty_expires_at' => 'date',
            'resolved_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * @return BelongsTo<Sale, $this>
     */
    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    /**
     * @return BelongsTo<Supplier, $this>
     */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}
