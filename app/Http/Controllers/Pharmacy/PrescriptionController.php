<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\Prescription;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class PrescriptionController extends Controller
{
    public function index(Request $request): Response
    {
        $search = $request->string('search')->toString();

        $prescriptions = Prescription::query()
            ->with(['patient:id,name,phone,allergies', 'doctor:id,name,slmc_reg_no', 'dispenser:id,name', 'sales:id,prescription_id,invoice_no,total'])
            ->where('branch_id', $request->user()->branch_id)
            ->when($search, fn ($q) => $q->where(fn ($inner) => $inner
                ->where('doctor_name_manual', 'like', "%{$search}%")
                ->orWhere('slmc_no', 'like', "%{$search}%")
                ->orWhereHas('patient', fn ($p) => $p->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"))))
            ->latest()
            ->paginate(25)
            ->withQueryString();

        return Inertia::render('Pharmacy/Prescriptions', [
            'prescriptions' => $prescriptions,
            'patients' => Customer::orderBy('name')->get(['id', 'name', 'phone']),
            'doctors' => Doctor::where('is_active', true)->orderBy('name')->get(['id', 'name', 'slmc_reg_no']),
            'filters' => $request->only('search'),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'patient_id' => ['nullable', 'integer', 'exists:customers,id'],
            'doctor_id' => ['nullable', 'integer', 'exists:doctors,id'],
            'doctor_name_manual' => ['nullable', 'string', 'max:120'],
            'slmc_no' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:500'],
            'image' => ['nullable', 'image', 'max:5120'],
        ]);

        $imagePath = $request->hasFile('image')
            ? Storage::url($request->file('image')->store('prescriptions', 'public'))
            : null;

        $doctor = ! empty($data['doctor_id']) ? Doctor::find($data['doctor_id']) : null;

        Prescription::create([
            'branch_id' => $request->user()->branch_id,
            'patient_id' => $data['patient_id'] ?? null,
            'doctor_id' => $doctor?->id,
            'doctor_name_manual' => $data['doctor_name_manual'] ?: $doctor?->name,
            'slmc_no' => $data['slmc_no'] ?: $doctor?->slmc_reg_no,
            'image_path' => $imagePath,
            'notes' => $data['notes'] ?? null,
            'dispensed_by' => $request->user()->id,
        ]);

        return back()->with('success', __('Prescription recorded.'));
    }

    public function uploadImage(Request $request): JsonResponse
    {
        $request->validate(['image' => ['required', 'image', 'max:5120']]);
        $path = $request->file('image')->store('prescriptions', 'public');

        return response()->json(['image_path' => Storage::url($path)]);
    }
}
