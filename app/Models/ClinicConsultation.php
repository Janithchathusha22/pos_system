<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'clinic_appointment_id', 'doctor_id', 'customer_id', 'user_id',
    'consultation_no', 'patient_code', 'patient_name', 'vitals_json', 'symptoms',
    'diagnosis', 'medications_json', 'lab_notes', 'follow_up_date', 'consulted_at',
])]
class ClinicConsultation extends Model
{
    use BelongsToTenant;

    protected function casts(): array
    {
        return [
            'vitals_json' => 'array',
            'medications_json' => 'array',
            'follow_up_date' => 'date',
            'consulted_at' => 'datetime',
        ];
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(ClinicAppointment::class, 'clinic_appointment_id');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
