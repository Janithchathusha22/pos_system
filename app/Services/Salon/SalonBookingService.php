<?php

namespace App\Services\Salon;

use App\Models\Customer;
use App\Models\SalonAppointment;
use App\Models\SalonStylist;
use App\Models\Tenant;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SalonBookingService
{
    /**
     * Thread-safe salon appointment creation with stylist overlap guard & commission calculation.
     *
     * @param  array<string, mixed>  $data
     */
    public function book(Tenant $tenant, int $branchId, array $data, string $source = 'counter'): SalonAppointment
    {
        $duration = max(15, (int) ($data['duration_minutes'] ?? 45));
        $startTime = trim((string) $data['start_time']);
        $endTime = Carbon::createFromFormat('H:i', $startTime)->addMinutes($duration)->format('H:i');
        $date = Carbon::parse($data['appointment_date'])->toDateString();

        return DB::transaction(function () use ($tenant, $branchId, $data, $duration, $startTime, $endTime, $date, $source): SalonAppointment {
            $stylist = null;
            if (! empty($data['salon_stylist_id'])) {
                $stylist = SalonStylist::withoutGlobalScopes()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branchId)
                    ->findOrFail($data['salon_stylist_id']);

                $overlapping = SalonAppointment::withoutGlobalScopes()
                    ->where('salon_stylist_id', $stylist->id)
                    ->whereDate('appointment_date', $date)
                    ->whereNotIn('status', ['cancelled', 'completed'])
                    ->lockForUpdate()
                    ->get();

                foreach ($overlapping as $existing) {
                    if ($startTime < $existing->end_time && $endTime > $existing->start_time) {
                        throw ValidationException::withMessages([
                            'start_time' => __(':stylist is already booked from :start to :end on :date.', [
                                'stylist' => $stylist->name,
                                'start' => $existing->start_time,
                                'end' => $existing->end_time,
                                'date' => $date,
                            ]),
                        ]);
                    }
                }
            }

            $phone = trim((string) $data['client_phone']);
            $name = trim((string) $data['client_name']);

            $customer = ! empty($data['customer_id'])
                ? Customer::withoutGlobalScopes()->where('tenant_id', $tenant->id)->find($data['customer_id'])
                : Customer::withoutGlobalScopes()->firstOrCreate(
                    ['tenant_id' => $tenant->id, 'phone' => $phone],
                    ['name' => $name]
                );

            if ($customer === null) {
                $customer = Customer::withoutGlobalScopes()->create([
                    'tenant_id' => $tenant->id,
                    'name' => $name,
                    'phone' => $phone,
                ]);
            }

            $price = round(max(0, (float) ($data['price'] ?? 0)), 2);
            $commission = $stylist
                ? round($price * ((float) $stylist->commission_rate / 100), 2)
                : 0.0;

            $countToday = SalonAppointment::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->whereDate('created_at', today())
                ->count();

            $bookingNo = 'SLN-'.now()->format('ymd').'-'.str_pad((string) ($countToday + 1), 3, '0', STR_PAD_LEFT);

            return SalonAppointment::withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'branch_id' => $branchId,
                'salon_stylist_id' => $stylist?->id,
                'customer_id' => $customer->id,
                'booking_no' => $bookingNo,
                'client_name' => $name,
                'client_phone' => $phone,
                'service_name' => trim((string) $data['service_name']),
                'appointment_date' => $date,
                'start_time' => $startTime,
                'end_time' => $endTime,
                'duration_minutes' => $duration,
                'price' => $price,
                'commission_amount' => $commission,
                'status' => $data['status'] ?? 'booked',
                'payment_status' => 'unpaid',
                'source' => $source,
                'notes' => $data['notes'] ?? null,
            ]);
        });
    }
}
