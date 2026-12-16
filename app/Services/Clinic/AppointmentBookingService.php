<?php

namespace App\Services\Clinic;

use App\Models\ClinicAppointment;
use App\Models\Customer;
use App\Models\DoctorSession;
use App\Models\Tenant;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AppointmentBookingService
{
    /**
     * Thread-safe sequential token booking for counter & online patient portals.
     *
     * @param  array<string, mixed>  $data
     */
    public function book(Tenant $tenant, int $branchId, DoctorSession $session, array $data, string $source = 'counter'): ClinicAppointment
    {
        return DB::transaction(function () use ($tenant, $branchId, $session, $data, $source): ClinicAppointment {
            $lockedSession = DoctorSession::withoutGlobalScopes()
                ->whereKey($session->id)
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (in_array($lockedSession->status, ['completed', 'cancelled'], true)) {
                throw ValidationException::withMessages([
                    'doctor_session_id' => __('This doctor session is closed for new bookings.'),
                ]);
            }

            $activeCount = ClinicAppointment::withoutGlobalScopes()
                ->where('doctor_session_id', $lockedSession->id)
                ->where('status', '!=', 'cancelled')
                ->count();

            if ($activeCount >= $lockedSession->max_tokens) {
                throw ValidationException::withMessages([
                    'doctor_session_id' => __('All :max channeling tokens for this session are already booked.', ['max' => $lockedSession->max_tokens]),
                ]);
            }

            $phone = trim((string) $data['patient_phone']);
            $name = trim((string) $data['patient_name']);

            $customer = ! empty($data['customer_id'])
                ? Customer::withoutGlobalScopes()->where('tenant_id', $tenant->id)->find($data['customer_id'])
                : Customer::withoutGlobalScopes()->firstOrCreate(
                    ['tenant_id' => $tenant->id, 'phone' => $phone],
                    [
                        'name' => $name,
                        'age' => $data['patient_age'] ?? null,
                        'gender' => $data['patient_gender'] ?? null,
                    ]
                );

            if ($customer === null) {
                $customer = Customer::withoutGlobalScopes()->create([
                    'tenant_id' => $tenant->id,
                    'name' => $name,
                    'phone' => $phone,
                    'age' => $data['patient_age'] ?? null,
                    'gender' => $data['patient_gender'] ?? null,
                ]);
            }

            $nextToken = ((int) ClinicAppointment::withoutGlobalScopes()
                ->where('doctor_session_id', $lockedSession->id)
                ->max('token_no')) + 1;

            $countToday = ClinicAppointment::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->whereDate('created_at', today())
                ->count();

            $patientCode = 'M'.str_pad((string) $customer->id, 4, '0', STR_PAD_LEFT);
            $appointmentNo = 'CHN-'.now()->format('ymd').'-'.str_pad((string) ($countToday + 1), 3, '0', STR_PAD_LEFT);

            return ClinicAppointment::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'branch_id' => $branchId,
                'doctor_session_id' => $lockedSession->id,
                'doctor_id' => $lockedSession->doctor_id,
                'customer_id' => $customer->id,
                'appointment_no' => $appointmentNo,
                'patient_code' => $patientCode,
                'patient_name' => $name,
                'patient_phone' => $phone,
                'patient_age' => $data['patient_age'] ?? $customer->age,
                'patient_gender' => $data['patient_gender'] ?? $customer->gender,
                'appointment_date' => $lockedSession->session_date->toDateString(),
                'token_no' => $nextToken,
                'status' => $source === 'counter' && ! empty($data['check_in_now']) ? 'checked_in' : 'booked',
                'checked_in_at' => $source === 'counter' && ! empty($data['check_in_now']) ? now() : null,
                'payment_status' => 'unpaid',
                'total_fee' => $lockedSession->totalFee(),
                'source' => $source,
                'notes' => $data['notes'] ?? null,
            ]);
        });
    }
}
