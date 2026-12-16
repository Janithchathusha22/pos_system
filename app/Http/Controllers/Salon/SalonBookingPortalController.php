<?php

namespace App\Http\Controllers\Salon;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Salon\Concerns\EnsuresSalonTables;
use App\Models\SalonStylist;
use App\Models\Tenant;
use App\Services\Salon\SalonBookingService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SalonBookingPortalController extends Controller
{
    use EnsuresSalonTables;

    public function show(Tenant $tenant): Response
    {
        abort_unless($tenant->hasFeature('salon') && $tenant->isSubscriptionActive(), 404);
        $this->ensureSalonTables();

        $stylists = SalonStylist::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'branch_id', 'name', 'specialty', 'working_hours']);

        return Inertia::render('Salon/PublicBooking', [
            'shop' => $tenant->only(['id', 'name', 'phone', 'currency', 'logo_path']),
            'stylists' => $stylists,
            'services' => [
                ['name' => 'Executive Haircut & Styling', 'duration_minutes' => 45, 'price' => 1800],
                ['name' => 'Hair Coloring & Highlights', 'duration_minutes' => 90, 'price' => 6500],
                ['name' => 'Gold Glow Facial & Cleanup', 'duration_minutes' => 60, 'price' => 4500],
                ['name' => 'Keratin Hair Smoothing Treatment', 'duration_minutes' => 120, 'price' => 12000],
                ['name' => 'Beard Trim & Hot Towel Shave', 'duration_minutes' => 30, 'price' => 1200],
                ['name' => 'Bridal / Party Dressing & Makeup', 'duration_minutes' => 120, 'price' => 15000],
            ],
            'booking' => session('salon_booking'),
        ]);
    }

    public function book(Request $request, Tenant $tenant, SalonBookingService $bookingService)
    {
        abort_unless($tenant->hasFeature('salon') && $tenant->isSubscriptionActive(), 404);
        $this->ensureSalonTables();

        $data = $request->validate([
            'salon_stylist_id' => ['nullable', 'integer'],
            'client_name' => ['required', 'string', 'max:120'],
            'client_phone' => ['required', 'string', 'max:32'],
            'service_name' => ['required', 'string', 'max:160'],
            'appointment_date' => ['required', 'date', 'after_or_equal:today'],
            'start_time' => ['required', 'date_format:H:i'],
            'duration_minutes' => ['nullable', 'integer', 'between:15,480'],
            'price' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $branchId = $tenant->branches()->orderBy('id')->value('id') ?? 1;
        if (! empty($data['salon_stylist_id'])) {
            $stylistBranch = SalonStylist::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->whereKey($data['salon_stylist_id'])
                ->value('branch_id');
            if ($stylistBranch) {
                $branchId = $stylistBranch;
            }
        }

        $appointment = $bookingService->book($tenant, $branchId, [
            ...$data,
            'duration_minutes' => $data['duration_minutes'] ?? 45,
            'price' => $data['price'] ?? 0,
        ], 'online');

        $appointment->load('stylist:id,name');

        return redirect()
            ->route('salon.book.show', ['tenant' => $tenant->id])
            ->with('salon_booking', [
                'booking_no' => $appointment->booking_no,
                'client_name' => $appointment->client_name,
                'service_name' => $appointment->service_name,
                'stylist_name' => $appointment->stylist?->name ?? 'Any Available Stylist',
                'appointment_date' => $appointment->appointment_date?->toDateString(),
                'start_time' => $appointment->start_time,
                'end_time' => $appointment->end_time,
                'price' => (float) $appointment->price,
            ]);
    }
}
