<?php

namespace App\Http\Controllers\Salon;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Salon\Concerns\EnsuresSalonTables;
use App\Models\Customer;
use App\Models\SalonAppointment;
use App\Models\SalonStylist;
use App\Services\Salon\SalonBookingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SalonController extends Controller
{
    use EnsuresSalonTables;

    public function index(Request $request): Response
    {
        $this->ensureSalonTables();
        $branchId = $request->user()->branch_id;
        $dateFilter = $request->string('date')->toString();

        $stylists = SalonStylist::withCount([
            'appointments as today_count' => fn ($q) => $q->whereDate('appointment_date', today())->where('status', '!=', 'cancelled'),
        ])
            ->where('branch_id', $branchId)
            ->orderByDesc('is_active')
            ->orderBy('name')
            ->get()
            ->map(fn (SalonStylist $s) => [
                'id' => $s->id,
                'name' => $s->name,
                'phone' => $s->phone,
                'specialty' => $s->specialty,
                'commission_rate' => (float) $s->commission_rate,
                'working_hours' => $s->working_hours,
                'is_active' => $s->is_active,
                'today_count' => $s->today_count,
                'month_commission' => (float) SalonAppointment::where('salon_stylist_id', $s->id)
                    ->whereMonth('appointment_date', now()->month)
                    ->whereYear('appointment_date', now()->year)
                    ->where('status', '!=', 'cancelled')
                    ->sum('commission_amount'),
            ]);

        $appointments = SalonAppointment::with(['stylist:id,name,specialty', 'sale:id,invoice_no'])
            ->where('branch_id', $branchId)
            ->when($dateFilter !== '', fn ($q) => $q->whereDate('appointment_date', $dateFilter))
            ->orderBy('appointment_date', 'desc')
            ->orderBy('start_time')
            ->limit(100)
            ->get()
            ->map(fn (SalonAppointment $a) => [
                'id' => $a->id,
                'booking_no' => $a->booking_no,
                'client_name' => $a->client_name,
                'client_phone' => $a->client_phone,
                'service_name' => $a->service_name,
                'appointment_date' => $a->appointment_date?->toDateString(),
                'start_time' => $a->start_time,
                'end_time' => $a->end_time,
                'duration_minutes' => $a->duration_minutes,
                'price' => (float) $a->price,
                'commission_amount' => (float) $a->commission_amount,
                'status' => $a->status,
                'payment_status' => $a->payment_status,
                'source' => $a->source,
                'notes' => $a->notes,
                'salon_stylist_id' => $a->salon_stylist_id,
                'stylist_name' => $a->stylist?->name,
                'customer_id' => $a->customer_id,
                'sale_id' => $a->sale_id,
                'invoice_no' => $a->sale?->invoice_no,
            ]);

        return Inertia::render('Salon/Index', [
            'stylists' => $stylists,
            'appointments' => $appointments,
            'customers' => Customer::orderBy('name')->limit(100)->get(['id', 'name', 'phone']),
            'stats' => [
                'today_bookings' => SalonAppointment::where('branch_id', $branchId)->whereDate('appointment_date', today())->where('status', '!=', 'cancelled')->count(),
                'in_chair' => SalonAppointment::where('branch_id', $branchId)->whereDate('appointment_date', today())->where('status', 'in_chair')->count(),
                'completed_today' => SalonAppointment::where('branch_id', $branchId)->whereDate('appointment_date', today())->where('status', 'completed')->count(),
                'commissions_month' => (float) SalonAppointment::where('branch_id', $branchId)
                    ->whereMonth('appointment_date', now()->month)
                    ->whereYear('appointment_date', now()->year)
                    ->where('status', '!=', 'cancelled')
                    ->sum('commission_amount'),
            ],
            'filters' => [
                'date' => $dateFilter,
            ],
            'publicBookingUrl' => route('salon.book.show', ['tenant' => $request->user()->tenant_id]),
        ]);
    }

    public function storeStylist(Request $request): RedirectResponse
    {
        $this->ensureSalonTables();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'specialty' => ['nullable', 'string', 'max:120'],
            'commission_rate' => ['required', 'numeric', 'between:0,100'],
            'working_hours' => ['nullable', 'string', 'max:60'],
        ]);

        SalonStylist::create([
            ...$data,
            'branch_id' => $request->user()->branch_id,
            'is_active' => true,
        ]);

        return back()->with('success', __('Stylist profile added.'));
    }

    public function updateStylist(Request $request, SalonStylist $stylist): RedirectResponse
    {
        $this->ensureSalonTables();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'specialty' => ['nullable', 'string', 'max:120'],
            'commission_rate' => ['required', 'numeric', 'between:0,100'],
            'working_hours' => ['nullable', 'string', 'max:60'],
            'is_active' => ['boolean'],
        ]);

        $stylist->update($data);

        return back()->with('success', __('Stylist profile updated.'));
    }

    public function destroyStylist(SalonStylist $stylist): RedirectResponse
    {
        $this->ensureSalonTables();
        $stylist->delete();

        return back()->with('success', __('Stylist removed.'));
    }

    public function storeAppointment(Request $request, SalonBookingService $bookingService): RedirectResponse
    {
        $this->ensureSalonTables();
        $data = $request->validate([
            'salon_stylist_id' => ['nullable', 'integer'],
            'customer_id' => ['nullable', 'integer'],
            'client_name' => ['required', 'string', 'max:120'],
            'client_phone' => ['required', 'string', 'max:32'],
            'service_name' => ['required', 'string', 'max:160'],
            'appointment_date' => ['required', 'date'],
            'start_time' => ['required', 'date_format:H:i'],
            'duration_minutes' => ['required', 'integer', 'between:15,480'],
            'price' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $appointment = $bookingService->book($request->user()->tenant, $request->user()->branch_id, $data, 'counter');

        return back()->with('success', __('Appointment :no booked for :name.', [
            'no' => $appointment->booking_no,
            'name' => $appointment->client_name,
        ]));
    }

    public function updateAppointmentStatus(Request $request, SalonAppointment $appointment): RedirectResponse
    {
        $this->ensureSalonTables();
        $data = $request->validate([
            'status' => ['required', Rule::in(['booked', 'confirmed', 'in_chair', 'completed', 'cancelled'])],
        ]);

        $appointment->update($data);

        return back()->with('success', __('Appointment status updated.'));
    }
}
