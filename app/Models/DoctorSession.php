<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'tenant_id', 'branch_id', 'doctor_id', 'title', 'session_date',
    'start_time', 'end_time', 'room_no', 'doctor_fee', 'clinic_fee',
    'max_tokens', 'status',
])]
class DoctorSession extends Model
{
    use BelongsToTenant;

    protected function casts(): array
    {
        return [
            'session_date' => 'date',
            'doctor_fee' => 'decimal:2',
            'clinic_fee' => 'decimal:2',
            'max_tokens' => 'integer',
        ];
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function appointments(): HasMany
    {
        return $this->hasMany(ClinicAppointment::class)->orderBy('token_no');
    }

    public function totalFee(): float
    {
        return round((float) $this->doctor_fee + (float) $this->clinic_fee, 2);
    }
}
