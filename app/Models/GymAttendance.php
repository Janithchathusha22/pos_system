<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'gym_member_id', 'gym_iot_device_id',
    'check_in_at', 'check_out_at', 'auth_method', 'access_granted', 'denial_reason',
])]
class GymAttendance extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'check_in_at' => 'datetime',
            'check_out_at' => 'datetime',
            'access_granted' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<GymMember, $this>
     */
    public function member(): BelongsTo
    {
        return $this->belongsTo(GymMember::class, 'gym_member_id');
    }

    /**
     * @return BelongsTo<GymIotDevice, $this>
     */
    public function device(): BelongsTo
    {
        return $this->belongsTo(GymIotDevice::class, 'gym_iot_device_id');
    }
}
