<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Clinic\Concerns\EnsuresClinicTables;
use App\Http\Controllers\Controller;
use App\Models\ClinicAppointment;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\DoctorSession;
use App\Services\Clinic\AppointmentBookingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ClinicChannelingController extends Controller
{
    use EnsuresClinicTables;

    public function index(Request $request): Response
    {
        $this->ensureClinicTables();
        $branchId = $request->user()->branch_id;
        $dateFilter = $request->string('date')->toString() ?: today()->toDateString();

        $sessions = DoctorSession::with('doctor:id,name,specialization,slmc_reg_no')
            ->withCount(['appointments as booked_count' => fn ($q) => $q->where('status', '!=', 'cancelled')])
            ->where('branch_id', $branchId)
            ->whereDate('session_date', '>=', today()->subDays(1))
            ->orderBy('session_date')
            ->orderBy('start_time')
            ->limit(20)
            ->get()
            ->map(fn (DoctorSession $s) => [
                'id' => $s->id,
                'doctor_id' => $s->doctor_id,
                'doctor_name' => $s->doctor?->name,
                'specialization' => $s->doctor?->specialization,
                'slmc_reg_no' => $s->doctor?->slmc_reg_no,
                'title' => $s->title,
                'session_date' => $s->session_date->toDateString(),
                'start_time' => $s->start_time,
                'end_time' => $s->end_time,
                'room_no' => $s->room_no,
                'doctor_fee' => (float) $s->doctor_fee,
                'clinic_fee' => (float) $s->clinic_fee,
                'total_fee' => $s->totalFee(),
                'max_tokens' => $s->max_tokens,
                'booked_count' => $s->booked_count,
                'status' => $s->status,
            ]);

        $appointments = ClinicAppointment::with([
            'doctor:id,name,specialization,slmc_reg_no',
            'session:id,title,start_time,end_time,room_no',
            'sale:id,invoice_no',
        ])
            ->where('branch_id', $branchId)
            ->when($request->filled('date'), fn ($q) => $q->whereDate('appointment_date', $dateFilter))
            ->orderBy('appointment_date', 'desc')
            ->orderBy('token_no')
            ->limit(80)
            ->get()
            ->map(fn (ClinicAppointment $a) => [
                'id' => $a->id,
                'appointment_no' => $a->appointment_no,
                'patient_code' => $a->patient_code,
                'patient_name' => $a->patient_name,
                'patient_phone' => $a->patient_phone,
                'patient_age' => $a->patient_age,
                'patient_gender' => $a->patient_gender,
                'appointment_date' => $a->appointment_date?->toDateString(),
                'token_no' => $a->token_no,
                'status' => $a->status,
                'payment_status' => $a->payment_status,
                'total_fee' => (float) $a->total_fee,
                'source' => $a->source,
                'notes' => $a->notes,
                'doctor_id' => $a->doctor_id,
                'doctor_name' => $a->doctor?->name,
                'specialization' => $a->doctor?->specialization,
                'session_title' => $a->session?->title,
                'session_time' => $a->session ? "{$a->session->start_time}–{$a->session->end_time}" : null,
                'room_no' => $a->session?->room_no,
                'customer_id' => $a->customer_id,
                'sale_id' => $a->sale_id,
                'invoice_no' => $a->sale?->invoice_no,
            ]);

        return Inertia::render('Clinic/Channeling', [
            'sessions' => $sessions,
            'appointments' => $appointments,
            'doctors' => Doctor::where('is_active', true)->orderBy('name')->get(['id', 'name', 'specialization', 'slmc_reg_no', 'phone']),
            'patients' => Customer::orderBy('name')->limit(100)->get(['id', 'name', 'phone', 'age', 'gender']),
            'stats' => [
                'today_bookings' => ClinicAppointment::where('branch_id', $branchId)->whereDate('appointment_date', today())->where('status', '!=', 'cancelled')->count(),
                'waiting' => ClinicAppointment::where('branch_id', $branchId)->whereDate('appointment_date', today())->whereIn('status', ['booked', 'checked_in'])->count(),
                'with_doctor' => ClinicAppointment::where('branch_id', $branchId)->whereDate('appointment_date', today())->where('status', 'in_consultation')->count(),
                'completed_today' => ClinicAppointment::where('branch_id', $branchId)->whereDate('appointment_date', today())->where('status', 'completed')->count(),
            ],
            'filters' => [
                'date' => $request->string('date')->toString(),
            ],
            'publicBookingUrl' => route('clinic.book.show', ['tenant' => $request->user()->tenant_id]),
        ]);
    }

    public function storeDoctor(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'slmc_reg_no' => ['required', 'string', 'max:40'],
            'specialization' => ['nullable', 'string', 'max:100'],
            'hospital' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
        ]);

        Doctor::create([...$data, 'is_active' => true]);

        return back()->with('success', __('Doctor profile added.'));
    }

    public function storeSession(Request $request): RedirectResponse
    {
        $this->ensureClinicTables();
        $data = $request->validate([
            'doctor_id' => ['required', 'integer', 'exists:doctors,id'],
            'title' => ['required', 'string', 'max:140'],
            'session_date' => ['required', 'date'],
            'start_time' => ['required', 'string', 'max:10'],
            'end_time' => ['required', 'string', 'max:10'],
            'room_no' => ['nullable', 'string', 'max:40'],
            'doctor_fee' => ['required', 'numeric', 'min:0'],
            'clinic_fee' => ['required', 'numeric', 'min:0'],
            'max_tokens' => ['required', 'integer', 'min:1', 'max:200'],
        ]);

        DoctorSession::create([
            ...$data,
            'branch_id' => $request->user()->branch_id,
            'status' => 'scheduled',
        ]);

        return back()->with('success', __('Doctor channeling session scheduled.'));
    }

    public function updateSessionStatus(Request $request, DoctorSession $session): RedirectResponse
    {
        $this->ensureClinicTables();
        $data = $request->validate([
            'status' => ['required', Rule::in(['scheduled', 'in_progress', 'completed', 'cancelled'])],
        ]);

        $session->update($data);

        return back()->with('success', __('Session status updated.'));
    }

    public function storeAppointment(Request $request, AppointmentBookingService $bookingService): RedirectResponse
    {
        $this->ensureClinicTables();
        $data = $request->validate([
            'doctor_session_id' => ['required', 'integer'],
            'customer_id' => ['nullable', 'integer'],
            'patient_name' => ['required', 'string', 'max:120'],
            'patient_phone' => ['required', 'string', 'max:32'],
            'patient_age' => ['nullable', 'integer', 'between:0,120'],
            'patient_gender' => ['nullable', Rule::in(['male', 'female', 'other'])],
            'check_in_now' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $session = DoctorSession::where('branch_id', $request->user()->branch_id)->findOrFail($data['doctor_session_id']);
        $appointment = $bookingService->book($request->user()->tenant, $request->user()->branch_id, $session, $data, 'counter');

        return back()->with('success', __('Booked Token #:token for :name.', [
            'token' => $appointment->token_no,
            'name' => $appointment->patient_name,
        ]));
    }

    public function updateAppointmentStatus(Request $request, ClinicAppointment $appointment): RedirectResponse
    {
        $this->ensureClinicTables();
        $data = $request->validate([
            'status' => ['required', Rule::in(['booked', 'checked_in', 'in_consultation', 'completed', 'cancelled'])],
        ]);

        $updates = ['status' => $data['status']];
        if ($data['status'] === 'checked_in' && $appointment->checked_in_at === null) {
            $updates['checked_in_at'] = now();
        }

        $appointment->update($updates);

        return back()->with('success', __('Appointment status updated.'));
    }
}
