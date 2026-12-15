<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'vehicle_id', 'customer_id', 'user_id', 'sale_id',
    'rental_no', 'customer_name', 'customer_phone', 'customer_nic', 'driving_license_no',
    'start_date', 'expected_return_date', 'actual_return_date', 'rental_days',
    'start_odometer_km', 'end_odometer_km', 'km_limit_per_day',
    'daily_rate', 'extra_km_rate', 'extra_km_charge', 'damage_charge',
    'security_deposit', 'advance_paid', 'total_amount', 'status', 'notes',
])]
class VehicleRental extends Model
{
    use BelongsToTenant;

    public const STATUSES = ['reserved', 'active', 'returned', 'cancelled'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'expected_return_date' => 'date',
            'actual_return_date' => 'date',
            'rental_days' => 'integer',
            'start_odometer_km' => 'integer',
            'end_odometer_km' => 'integer',
            'km_limit_per_day' => 'integer',
            'daily_rate' => 'decimal:2',
            'extra_km_rate' => 'decimal:2',
            'extra_km_charge' => 'decimal:2',
            'damage_charge' => 'decimal:2',
            'security_deposit' => 'decimal:2',
            'advance_paid' => 'decimal:2',
            'total_amount' => 'decimal:2',
        ];
    }

    /**
     * @return BelongsTo<Vehicle, $this>
     */
    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    /**
     * @return BelongsTo<Customer, $this>
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /**
     * @return BelongsTo<Sale, $this>
     */
    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }
}
