<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Doctor;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DoctorController extends Controller
{
    public function index(Request $request): Response
    {
        $search = $request->string('search')->toString();

        $doctors = Doctor::query()
            ->withCount('prescriptions')
            ->when($search, fn ($q) => $q->where(fn ($inner) => $inner
                ->where('name', 'like', "%{$search}%")
                ->orWhere('slmc_reg_no', 'like', "%{$search}%")
                ->orWhere('specialization', 'like', "%{$search}%")))
            ->orderBy('name')
            ->paginate(25)
            ->withQueryString();

        return Inertia::render('Pharmacy/Doctors', [
            'doctors' => $doctors,
            'filters' => $request->only('search'),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'slmc_reg_no' => ['required', 'string', 'max:40'],
            'specialization' => ['nullable', 'string', 'max:120'],
            'hospital' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
        ]);

        Doctor::create($data);

        return back()->with('success', __('Doctor added.'));
    }

    public function update(Request $request, Doctor $doctor): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'slmc_reg_no' => ['required', 'string', 'max:40'],
            'specialization' => ['nullable', 'string', 'max:120'],
            'hospital' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $doctor->update($data);

        return back()->with('success', __('Doctor updated.'));
    }

    public function destroy(Doctor $doctor): RedirectResponse
    {
        $doctor->delete();

        return back()->with('success', __('Doctor removed.'));
    }
}
