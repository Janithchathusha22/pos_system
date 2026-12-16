<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable([
    'tenant_id', 'branch_id', 'doctor_session_id', 'doctor_id', 'customer_id', 'sale_id',
    'appointment_no', 'patient_code', 'patient_name', 'patient_phone', 'patient_age',
    'patient_gender', 'appointment_date', 'token_no', 'status', 'payment_status',
    'total_fee', 'source', 'notes', 'checked_in_at',
])]
class ClinicAppointment extends Model
{
    use BelongsToTenant;

    protected function casts(): array
    {
        return [
            'patient_age' => 'integer',
            'token_no' => 'integer',
            'appointment_date' => 'date',
            'total_fee' => 'decimal:2',
            'checked_in_at' => 'datetime',
        ];
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(DoctorSession::class, 'doctor_session_id');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function consultation(): HasOne
    {
        return $this->hasOne(ClinicConsultation::class);
    }
}
