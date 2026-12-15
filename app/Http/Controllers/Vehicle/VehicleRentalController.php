<?php

namespace App\Http\Controllers\Vehicle;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Vehicle;
use App\Models\VehicleRental;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Vehicle Fleet & Rent-a-Car Management (daily rates, deposits, odometer return billing, POS checkout link).
 */
class VehicleRentalController extends Controller
{
    public function index(Request $request): Response
    {
        $branchId = $request->user()->branch_id;
        $hasTables = Schema::hasTable('vehicles') && Schema::hasTable('vehicle_rentals');

        if (! $hasTables) {
            try {
                Artisan::call('migrate', [
                    '--path' => 'database/migrations/2026_12_15_000001_create_vehicle_rental_tables.php',
                    '--force' => true,
                ]);
                $hasTables = Schema::hasTable('vehicles') && Schema::hasTable('vehicle_rentals');
            } catch (\Throwable) {
                $hasTables = false;
            }
        }

        if (! $hasTables) {
            return Inertia::render('Vehicle/Rentals', [
                'vehicles' => [],
                'rentals' => [],
                'customers' => Customer::orderBy('name')->get(['id', 'name', 'phone', 'nic_no']),
                'stats' => ['total_fleet' => 0, 'available' => 0, 'rented' => 0, 'active_rentals' => 0, 'active_deposits' => 0],
                'needsMigration' => true,
            ]);
        }

        $vehicles = Vehicle::query()
            ->where('branch_id', $branchId)
            ->orderByRaw("CASE status WHEN 'available' THEN 0 WHEN 'rented' THEN 1 ELSE 2 END")
            ->orderBy('registration_no')
            ->get()
            ->map(fn (Vehicle $v) => [
                ...$v->only([
                    'id', 'registration_no', 'make_model', 'vehicle_type', 'fuel_type', 'transmission',
                    'color', 'year', 'km_limit_per_day', 'odometer_km', 'status', 'notes',
                ]),
                'daily_rate' => (float) $v->daily_rate,
                'extra_km_rate' => (float) $v->extra_km_rate,
                'deposit_amount' => (float) $v->deposit_amount,
                'insurance_expiry' => $v->insurance_expiry?->toDateString(),
                'revenue_license_expiry' => $v->revenue_license_expiry?->toDateString(),
            ]);

        $rentals = VehicleRental::query()
            ->with(['vehicle:id,registration_no,make_model,vehicle_type,odometer_km', 'sale:id,invoice_no'])
            ->where('branch_id', $branchId)
            ->when($request->string('status')->toString(), fn ($q, $status) => $q->where('status', $status))
            ->when($request->string('search')->toString(), fn ($q, $term) => $q->where(fn ($inner) => $inner
                ->where('rental_no', 'like', "%{$term}%")
                ->orWhere('customer_name', 'like', "%{$term}%")
                ->orWhere('customer_phone', 'like', "%{$term}%")
                ->orWhere('customer_nic', 'like', "%{$term}%")))
            ->latest('id')
            ->limit(100)
            ->get()
            ->map(fn (VehicleRental $r) => [
                ...$r->only([
                    'id', 'rental_no', 'vehicle_id', 'customer_id', 'sale_id',
                    'customer_name', 'customer_phone', 'customer_nic', 'driving_license_no',
                    'rental_days', 'start_odometer_km', 'end_odometer_km', 'km_limit_per_day',
                    'status', 'notes',
                ]),
                'start_date' => $r->start_date?->toDateString(),
                'expected_return_date' => $r->expected_return_date?->toDateString(),
                'actual_return_date' => $r->actual_return_date?->toDateString(),
                'days_remaining' => in_array($r->status, ['active', 'reserved'], true) && $r->expected_return_date
                    ? (int) today()->diffInDays($r->expected_return_date, false)
                    : null,
                'daily_rate' => (float) $r->daily_rate,
                'extra_km_rate' => (float) $r->extra_km_rate,
                'extra_km_charge' => (float) $r->extra_km_charge,
                'damage_charge' => (float) $r->damage_charge,
                'security_deposit' => (float) $r->security_deposit,
                'advance_paid' => (float) $r->advance_paid,
                'total_amount' => (float) $r->total_amount,
                'balance_due' => max(0, round((float) $r->total_amount - (float) $r->advance_paid, 2)),
                'vehicle' => $r->vehicle?->only(['id', 'registration_no', 'make_model', 'vehicle_type', 'odometer_km']),
                'invoice_no' => $r->sale?->invoice_no,
            ]);

        return Inertia::render('Vehicle/Rentals', [
            'vehicles' => $vehicles,
            'rentals' => $rentals,
            'customers' => Customer::orderBy('name')->get(['id', 'name', 'phone', 'nic_no']),
            'filters' => $request->only('status', 'search'),
            'stats' => [
                'total_fleet' => $vehicles->count(),
                'available' => $vehicles->where('status', 'available')->count(),
                'rented' => $vehicles->where('status', 'rented')->count(),
                'active_rentals' => $rentals->whereIn('status', ['active', 'reserved'])->count(),
                'active_deposits' => round((float) $rentals->whereIn('status', ['active', 'reserved'])->sum('security_deposit'), 2),
            ],
            'needsMigration' => false,
        ]);
    }

    public function storeVehicle(Request $request): RedirectResponse
    {
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'registration_no' => ['required', 'string', 'max:32', Rule::unique('vehicles', 'registration_no')->where('tenant_id', $tenantId)],
            'make_model' => ['required', 'string', 'max:120'],
            'vehicle_type' => ['required', Rule::in(Vehicle::TYPES)],
            'fuel_type' => ['required', Rule::in(Vehicle::FUELS)],
            'transmission' => ['required', Rule::in(['auto', 'manual'])],
            'color' => ['nullable', 'string', 'max:40'],
            'year' => ['nullable', 'integer', 'min:1970', 'max:2035'],
            'daily_rate' => ['required', 'numeric', 'min:0'],
            'extra_km_rate' => ['nullable', 'numeric', 'min:0'],
            'km_limit_per_day' => ['nullable', 'integer', 'min:0'],
            'deposit_amount' => ['nullable', 'numeric', 'min:0'],
            'odometer_km' => ['nullable', 'integer', 'min:0'],
            'status' => ['nullable', Rule::in(Vehicle::STATUSES)],
            'insurance_expiry' => ['nullable', 'date'],
            'revenue_license_expiry' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        Vehicle::create([
            ...$data,
            'branch_id' => $request->user()->branch_id,
            'registration_no' => strtoupper(trim($data['registration_no'])),
            'extra_km_rate' => $data['extra_km_rate'] ?? 0,
            'km_limit_per_day' => $data['km_limit_per_day'] ?? 100,
            'deposit_amount' => $data['deposit_amount'] ?? 0,
            'odometer_km' => $data['odometer_km'] ?? 0,
            'status' => $data['status'] ?? 'available',
        ]);

        return back()->with('success', __('Vehicle added to fleet.'));
    }

    public function updateVehicle(Request $request, Vehicle $vehicle): RedirectResponse
    {
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'registration_no' => ['required', 'string', 'max:32', Rule::unique('vehicles', 'registration_no')->where('tenant_id', $tenantId)->ignore($vehicle->id)],
            'make_model' => ['required', 'string', 'max:120'],
            'vehicle_type' => ['required', Rule::in(Vehicle::TYPES)],
            'fuel_type' => ['required', Rule::in(Vehicle::FUELS)],
            'transmission' => ['required', Rule::in(['auto', 'manual'])],
            'color' => ['nullable', 'string', 'max:40'],
            'year' => ['nullable', 'integer', 'min:1970', 'max:2035'],
            'daily_rate' => ['required', 'numeric', 'min:0'],
            'extra_km_rate' => ['nullable', 'numeric', 'min:0'],
            'km_limit_per_day' => ['nullable', 'integer', 'min:0'],
            'deposit_amount' => ['nullable', 'numeric', 'min:0'],
            'odometer_km' => ['nullable', 'integer', 'min:0'],
            'status' => ['required', Rule::in(Vehicle::STATUSES)],
            'insurance_expiry' => ['nullable', 'date'],
            'revenue_license_expiry' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $vehicle->update([
            ...$data,
            'registration_no' => strtoupper(trim($data['registration_no'])),
        ]);

        return back()->with('success', __('Vehicle updated.'));
    }

    public function storeRental(Request $request): RedirectResponse
    {
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'vehicle_id' => ['required', 'integer', Rule::exists('vehicles', 'id')->where('tenant_id', $tenantId)],
            'customer_id' => ['nullable', 'integer', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'customer_name' => ['required', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:32'],
            'customer_nic' => ['nullable', 'string', 'max:32'],
            'driving_license_no' => ['nullable', 'string', 'max:40'],
            'start_date' => ['required', 'date'],
            'expected_return_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'rental_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'start_odometer_km' => ['nullable', 'integer', 'min:0'],
            'daily_rate' => ['required', 'numeric', 'min:0'],
            'extra_km_rate' => ['nullable', 'numeric', 'min:0'],
            'km_limit_per_day' => ['nullable', 'integer', 'min:0'],
            'security_deposit' => ['nullable', 'numeric', 'min:0'],
            'advance_paid' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', Rule::in(['reserved', 'active'])],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        DB::transaction(function () use ($request, $tenantId, $data): void {
            $vehicle = Vehicle::lockForUpdate()->findOrFail($data['vehicle_id']);

            $status = $data['status'] ?? 'active';
            if ($status === 'active' && $vehicle->status !== 'available') {
                throw ValidationException::withMessages([
                    'vehicle_id' => __('This vehicle (:plate) is currently :status and cannot be rented out twice.', [
                        'plate' => $vehicle->registration_no,
                        'status' => $vehicle->status,
                    ]),
                ]);
            }

            $start = Carbon::parse($data['start_date']);
            if (! empty($data['rental_days'])) {
                $days = max(1, (int) $data['rental_days']);
                $end = ! empty($data['expected_return_date'])
                    ? Carbon::parse($data['expected_return_date'])
                    : $start->copy()->addDays($days);
            } else {
                $end = Carbon::parse($data['expected_return_date'] ?? $start->toDateString());
                $days = max(1, (int) $start->diffInDays($end) ?: 1);
            }
            $dailyRate = (float) $data['daily_rate'];
            $total = round($days * $dailyRate, 2);

            $nextSeq = (int) VehicleRental::where('tenant_id', $tenantId)->max('id') + 1;
            $rentalNo = sprintf('RNT-%05d', $nextSeq);
            while (VehicleRental::where('tenant_id', $tenantId)->where('rental_no', $rentalNo)->exists()) {
                $nextSeq++;
                $rentalNo = sprintf('RNT-%05d', $nextSeq);
            }

            VehicleRental::create([
                'branch_id' => $request->user()->branch_id,
                'vehicle_id' => $vehicle->id,
                'customer_id' => $data['customer_id'] ?? null,
                'user_id' => $request->user()->id,
                'rental_no' => $rentalNo,
                'customer_name' => $data['customer_name'],
                'customer_phone' => $data['customer_phone'] ?? null,
                'customer_nic' => $data['customer_nic'] ?? null,
                'driving_license_no' => $data['driving_license_no'] ?? null,
                'start_date' => $start->toDateString(),
                'expected_return_date' => $end->toDateString(),
                'rental_days' => $days,
                'start_odometer_km' => $data['start_odometer_km'] ?? $vehicle->odometer_km,
                'km_limit_per_day' => $data['km_limit_per_day'] ?? $vehicle->km_limit_per_day,
                'daily_rate' => $dailyRate,
                'extra_km_rate' => $data['extra_km_rate'] ?? $vehicle->extra_km_rate,
                'security_deposit' => $data['security_deposit'] ?? $vehicle->deposit_amount,
                'advance_paid' => $data['advance_paid'] ?? 0,
                'total_amount' => $total,
                'status' => $status,
                'notes' => $data['notes'] ?? null,
            ]);

            if ($status === 'active') {
                $vehicle->update([
                    'status' => 'rented',
                    'odometer_km' => max($vehicle->odometer_km, (int) ($data['start_odometer_km'] ?? $vehicle->odometer_km)),
                ]);
            }
        });

        return back()->with('success', __('Vehicle rental agreement created.'));
    }

    public function returnRental(Request $request, VehicleRental $rental): RedirectResponse
    {
        $data = $request->validate([
            'actual_return_date' => ['required', 'date'],
            'end_odometer_km' => ['required', 'integer', 'min:'.$rental->start_odometer_km],
            'damage_charge' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        DB::transaction(function () use ($rental, $data): void {
            $start = Carbon::parse($rental->start_date);
            $actualEnd = Carbon::parse($data['actual_return_date']);
            $days = max(1, (int) $start->diffInDays($actualEnd) ?: 1);

            $drivenKm = max(0, (int) $data['end_odometer_km'] - (int) $rental->start_odometer_km);
            $allowedKm = $days * max(0, (int) $rental->km_limit_per_day);
            $extraKm = $allowedKm > 0 ? max(0, $drivenKm - $allowedKm) : 0;
            $extraKmCharge = round($extraKm * (float) $rental->extra_km_rate, 2);
            $damageCharge = round((float) ($data['damage_charge'] ?? 0), 2);
            $baseCharge = round($days * (float) $rental->daily_rate, 2);
            $totalAmount = round($baseCharge + $extraKmCharge + $damageCharge, 2);

            $rental->update([
                'actual_return_date' => $actualEnd->toDateString(),
                'rental_days' => $days,
                'end_odometer_km' => (int) $data['end_odometer_km'],
                'extra_km_charge' => $extraKmCharge,
                'damage_charge' => $damageCharge,
                'total_amount' => $totalAmount,
                'status' => 'returned',
                'notes' => $data['notes'] ?? $rental->notes,
            ]);

            if ($rental->vehicle) {
                $rental->vehicle->update([
                    'status' => 'available',
                    'odometer_km' => max($rental->vehicle->odometer_km, (int) $data['end_odometer_km']),
                ]);
            }
        });

        return back()->with('success', __('Vehicle returned & final rental total calculated.'));
    }

    public function cancelRental(VehicleRental $rental): RedirectResponse
    {
        DB::transaction(function () use ($rental): void {
            $rental->update(['status' => 'cancelled']);
            if ($rental->vehicle && $rental->vehicle->status === 'rented') {
                $rental->vehicle->update(['status' => 'available']);
            }
        });

        return back()->with('success', __('Rental booking cancelled.'));
    }
}
