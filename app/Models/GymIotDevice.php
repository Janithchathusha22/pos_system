<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'tenant_id', 'branch_id', 'name', 'device_type', 'device_uid',
    'ip_address', 'api_token', 'status', 'last_ping_at', 'meta',
])]
class GymIotDevice extends Model
{
    use BelongsToTenant;

    public const TYPES = ['fingerprint', 'rfid', 'face_id', 'turnstile', 'qr_kiosk'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'last_ping_at' => 'datetime',
            'meta' => 'array',
        ];
    }

    /**
     * @return HasMany<GymAttendance, $this>
     */
    public function attendances(): HasMany
    {
        return $this->hasMany(GymAttendance::class);
    }
}
