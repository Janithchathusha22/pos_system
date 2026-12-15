<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'tenant_id', 'branch_id', 'registration_no', 'make_model', 'vehicle_type',
    'fuel_type', 'transmission', 'color', 'year', 'daily_rate', 'extra_km_rate',
    'km_limit_per_day', 'deposit_amount', 'odometer_km', 'status',
    'insurance_expiry', 'revenue_license_expiry', 'notes',
])]
class Vehicle extends Model
{
    use BelongsToTenant;

    public const TYPES = ['car', 'suv', 'van', 'cab', 'bike', 'three_wheeler', 'lorry', 'bus', 'tractor', 'other'];

    public const FUELS = ['petrol', 'diesel', 'hybrid', 'electric'];

    public const STATUSES = ['available', 'rented', 'maintenance'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'daily_rate' => 'decimal:2',
            'extra_km_rate' => 'decimal:2',
            'deposit_amount' => 'decimal:2',
            'year' => 'integer',
            'km_limit_per_day' => 'integer',
            'odometer_km' => 'integer',
            'insurance_expiry' => 'date',
            'revenue_license_expiry' => 'date',
        ];
    }

    /**
     * @return HasMany<VehicleRental, $this>
     */
    public function rentals(): HasMany
    {
        return $this->hasMany(VehicleRental::class);
    }
}
