<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'customer_id', 'user_id', 'job_no',
    'customer_name', 'customer_phone', 'device_type', 'device_brand_model',
    'device_serial', 'accessories_received', 'reported_issue', 'diagnosis_notes',
    'status', 'estimated_cost', 'final_cost', 'advance_paid',
    'promised_date', 'completed_at', 'sale_id',
])]
class RepairJob extends Model
{
    use BelongsToTenant;

    public const STATUSES = ['received', 'diagnosing', 'waiting_parts', 'ready', 'collected', 'cancelled'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'estimated_cost' => 'decimal:2',
            'final_cost' => 'decimal:2',
            'advance_paid' => 'decimal:2',
            'promised_date' => 'date',
            'completed_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Customer, $this>
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function technician(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
