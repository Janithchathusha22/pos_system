<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Clinic\Concerns\EnsuresClinicTables;
use App\Http\Controllers\Controller;
use App\Models\ClinicAppointment;
use App\Models\DoctorSession;
use App\Models\Tenant;
use App\Services\Clinic\AppointmentBookingService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ClinicBookingPortalController extends Controller
{
    use EnsuresClinicTables;

    public function show(Tenant $tenant): Response
    {
        abort_unless($tenant->hasFeature('clinic') && $tenant->isSubscriptionActive(), 404);
        $this->ensureClinicTables();

        $sessions = DoctorSession::withoutGlobalScopes()
            ->with('doctor:id,name,specialization,slmc_reg_no')
            ->withCount(['appointments as booked_count' => fn ($q) => $q->where('status', '!=', 'cancelled')])
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', ['scheduled', 'in_progress'])
            ->whereDate('session_date', '>=', today())
            ->orderBy('session_date')
            ->orderBy('start_time')
            ->limit(24)
            ->get()
            ->map(fn (DoctorSession $s) => [
                'id' => $s->id,
                'title' => $s->title,
                'doctor_name' => $s->doctor?->name,
                'specialization' => $s->doctor?->specialization,
                'slmc_reg_no' => $s->doctor?->slmc_reg_no,
                'session_date' => $s->session_date->toDateString(),
                'start_time' => $s->start_time,
                'end_time' => $s->end_time,
                'room_no' => $s->room_no,
                'total_fee' => $s->totalFee(),
                'max_tokens' => $s->max_tokens,
                'remaining_tokens' => max(0, $s->max_tokens - $s->booked_count),
                'next_token' => ((int) ClinicAppointment::withoutGlobalScopes()->where('doctor_session_id', $s->id)->max('token_no')) + 1,
            ]);

        return Inertia::render('Clinic/PublicBooking', [
            'shop' => $tenant->only(['id', 'name', 'phone', 'currency', 'logo_path']),
            'sessions' => $sessions,
            'booking' => session('clinic_booking'),
        ]);
    }

    public function book(Request $request, Tenant $tenant, AppointmentBookingService $bookingService)
    {
        abort_unless($tenant->hasFeature('clinic') && $tenant->isSubscriptionActive(), 404);
        $this->ensureClinicTables();

        $data = $request->validate([
            'doctor_session_id' => ['required', 'integer'],
            'patient_name' => ['required', 'string', 'max:120'],
            'patient_phone' => ['required', 'string', 'max:32'],
            'patient_age' => ['nullable', 'integer', 'between:0,120'],
            'patient_gender' => ['nullable', Rule::in(['male', 'female', 'other'])],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $session = DoctorSession::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($data['doctor_session_id']);

        $appointment = $bookingService->book($tenant, $session->branch_id, $session, $data, 'online');
        $appointment->load('doctor:id,name,specialization');

        return redirect()
            ->route('clinic.book.show', ['tenant' => $tenant->id])
            ->with('clinic_booking', [
                'appointment_no' => $appointment->appointment_no,
                'patient_code' => $appointment->patient_code,
                'patient_name' => $appointment->patient_name,
                'token_no' => $appointment->token_no,
                'appointment_date' => $appointment->appointment_date?->toDateString(),
                'doctor_name' => $appointment->doctor?->name,
                'specialization' => $appointment->doctor?->specialization,
                'session_title' => $session->title,
                'start_time' => $session->start_time,
                'total_fee' => (float) $appointment->total_fee,
            ]);
    }
}
