<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Clinic\Concerns\EnsuresClinicTables;
use App\Http\Controllers\Controller;
use App\Models\ClinicAppointment;
use App\Models\ClinicConsultation;
use App\Models\Customer;
use App\Models\Doctor;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ClinicConsultationController extends Controller
{
    use EnsuresClinicTables;

    public function index(Request $request): Response
    {
        $this->ensureClinicTables();
        $branchId = $request->user()->branch_id;

        $consultations = ClinicConsultation::with(['doctor:id,name,specialization,slmc_reg_no', 'appointment:id,appointment_no,token_no'])
            ->where('branch_id', $branchId)
            ->latest('consulted_at')
            ->limit(60)
            ->get()
            ->map(fn (ClinicConsultation $c) => [
                'id' => $c->id,
                'consultation_no' => $c->consultation_no,
                'patient_code' => $c->patient_code,
                'patient_name' => $c->patient_name,
                'doctor_name' => $c->doctor?->name,
                'specialization' => $c->doctor?->specialization,
                'slmc_reg_no' => $c->doctor?->slmc_reg_no,
                'appointment_no' => $c->appointment?->appointment_no,
                'token_no' => $c->appointment?->token_no,
                'vitals' => $c->vitals_json ?? [],
                'symptoms' => $c->symptoms,
                'diagnosis' => $c->diagnosis,
                'medications' => $c->medications_json ?? [],
                'lab_notes' => $c->lab_notes,
                'follow_up_date' => $c->follow_up_date?->toDateString(),
                'consulted_at' => $c->consulted_at?->toIso8601String(),
            ]);

        $activeAppointments = ClinicAppointment::with('doctor:id,name')
            ->where('branch_id', $branchId)
            ->whereDate('appointment_date', today())
            ->whereIn('status', ['booked', 'checked_in', 'in_consultation'])
            ->orderBy('token_no')
            ->get()
            ->map(fn (ClinicAppointment $a) => [
                'id' => $a->id,
                'token_no' => $a->token_no,
                'appointment_no' => $a->appointment_no,
                'patient_code' => $a->patient_code,
                'patient_name' => $a->patient_name,
                'customer_id' => $a->customer_id,
                'doctor_id' => $a->doctor_id,
                'doctor_name' => $a->doctor?->name,
            ]);

        return Inertia::render('Clinic/Consultations', [
            'consultations' => $consultations,
            'activeAppointments' => $activeAppointments,
            'doctors' => Doctor::where('is_active', true)->orderBy('name')->get(['id', 'name', 'specialization']),
            'patients' => Customer::orderBy('name')->limit(100)->get(['id', 'name', 'phone']),
            'preselectAppointmentId' => $request->integer('appointment') ?: null,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->ensureClinicTables();
        $data = $request->validate([
            'clinic_appointment_id' => ['nullable', 'integer'],
            'doctor_id' => ['required', 'integer', 'exists:doctors,id'],
            'customer_id' => ['nullable', 'integer'],
            'patient_name' => ['required', 'string', 'max:120'],
            'vitals' => ['nullable', 'array'],
            'vitals.bp' => ['nullable', 'string', 'max:20'],
            'vitals.temp_c' => ['nullable', 'string', 'max:12'],
            'vitals.pulse' => ['nullable', 'string', 'max:12'],
            'vitals.weight_kg' => ['nullable', 'string', 'max:12'],
            'symptoms' => ['nullable', 'string', 'max:600'],
            'diagnosis' => ['required', 'string', 'max:600'],
            'medications' => ['nullable', 'array'],
            'medications.*.name' => ['required_with:medications', 'string', 'max:120'],
            'medications.*.dosage' => ['nullable', 'string', 'max:80'],
            'medications.*.duration' => ['nullable', 'string', 'max:40'],
            'lab_notes' => ['nullable', 'string', 'max:600'],
            'follow_up_date' => ['nullable', 'date'],
        ]);

        $user = $request->user();
        $appointment = ! empty($data['clinic_appointment_id'])
            ? ClinicAppointment::where('branch_id', $user->branch_id)->find($data['clinic_appointment_id'])
            : null;

        $count = ClinicConsultation::where('tenant_id', $user->tenant_id)->count();
        $consultNo = 'CNS-'.str_pad((string) ($count + 1), 4, '0', STR_PAD_LEFT);
        $customerId = $appointment?->customer_id ?? ($data['customer_id'] ?? null);
        $patientCode = $appointment?->patient_code ?? ($customerId ? 'M'.str_pad((string) $customerId, 4, '0', STR_PAD_LEFT) : null);

        ClinicConsultation::create([
            'branch_id' => $user->branch_id,
            'clinic_appointment_id' => $appointment?->id,
            'doctor_id' => $data['doctor_id'],
            'customer_id' => $customerId,
            'user_id' => $user->id,
            'consultation_no' => $consultNo,
            'patient_code' => $patientCode,
            'patient_name' => $data['patient_name'],
            'vitals_json' => $data['vitals'] ?? [],
            'symptoms' => $data['symptoms'] ?? null,
            'diagnosis' => $data['diagnosis'],
            'medications_json' => array_values(array_filter($data['medications'] ?? [], fn ($m) => ! empty($m['name']))),
            'lab_notes' => $data['lab_notes'] ?? null,
            'follow_up_date' => $data['follow_up_date'] ?? null,
            'consulted_at' => now(),
        ]);

        if ($appointment !== null && $appointment->status !== 'completed') {
            $appointment->update(['status' => 'completed']);
        }

        return back()->with('success', __('Consultation :no recorded.', ['no' => $consultNo]));
    }
}
