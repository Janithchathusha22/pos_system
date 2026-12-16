<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'salon_stylist_id', 'customer_id', 'sale_id',
    'booking_no', 'client_name', 'client_phone', 'service_name',
    'appointment_date', 'start_time', 'end_time', 'duration_minutes',
    'price', 'commission_amount', 'status', 'payment_status', 'source', 'notes',
])]
class SalonAppointment extends Model
{
    use BelongsToTenant;

    protected function casts(): array
    {
        return [
            'appointment_date' => 'date',
            'duration_minutes' => 'integer',
            'price' => 'decimal:2',
            'commission_amount' => 'decimal:2',
        ];
    }

    public function stylist(): BelongsTo
    {
        return $this->belongsTo(SalonStylist::class, 'salon_stylist_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }
}
