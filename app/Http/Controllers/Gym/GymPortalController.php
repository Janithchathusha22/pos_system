<?php

namespace App\Http\Controllers\Gym;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Gym\Concerns\EnsuresGymTables;
use App\Models\GymAttendance;
use App\Models\GymMember;
use App\Models\GymSchedule;
use App\Models\Tenant;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Dedicated Gym Member Self-Login Portal (`/gym/{tenant}/portal`).
 * Members log in with Member Code / Phone + PIN (or Fingerprint ID) to view their
 * payment due status, personal workout schedules, group classes, and IoT attendance.
 */
class GymPortalController extends Controller
{
    use EnsuresGymTables;

    public function show(Request $request, Tenant $tenant): Response
    {
        $this->ensureGymTables();
        $sessionKey = "gym_portal_member:{$tenant->id}";
        $memberId = $request->session()->get($sessionKey);
        $member = $memberId
            ? GymMember::withoutGlobalScopes()->where('tenant_id', $tenant->id)->find($memberId)
            : null;

        $schedules = [];
        $attendances = [];
        $memberPayload = null;

        if ($member) {
            $daysLeft = $member->membership_expiry ? (int) today()->diffInDays($member->membership_expiry, false) : 0;
            $bmi = ($member->height_cm && $member->weight_kg && (float) $member->height_cm > 0)
                ? round((float) $member->weight_kg / pow((float) $member->height_cm / 100, 2), 1)
                : null;

            $memberPayload = [
                ...$member->only([
                    'id', 'member_code', 'full_name', 'phone', 'plan_name', 'status',
                    'biometric_template_id', 'rfid_card_uid', 'blood_group',
                ]),
                'plan_fee' => (float) $member->plan_fee,
                'height_cm' => $member->height_cm ? (float) $member->height_cm : null,
                'weight_kg' => $member->weight_kg ? (float) $member->weight_kg : null,
                'bmi' => $bmi,
                'membership_expiry' => $member->membership_expiry?->toDateString(),
                'next_payment_due' => $member->next_payment_due?->toDateString(),
                'days_until_expiry' => $daysLeft,
            ];

            $schedules = GymSchedule::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->where('is_active', true)
                ->where(fn ($q) => $q->whereNull('gym_member_id')->orWhere('gym_member_id', $member->id))
                ->orderBy('day_of_week')
                ->orderBy('start_time')
                ->get(['id', 'gym_member_id', 'title', 'schedule_type', 'trainer_name', 'day_of_week', 'start_time', 'end_time', 'exercises_json']);

            $attendances = GymAttendance::withoutGlobalScopes()
                ->with('device:id,name')
                ->where('gym_member_id', $member->id)
                ->latest('check_in_at')
                ->limit(15)
                ->get()
                ->map(fn (GymAttendance $a) => [
                    'id' => $a->id,
                    'check_in_at' => $a->check_in_at?->toIso8601String(),
                    'auth_method' => $a->auth_method,
                    'access_granted' => (bool) $a->access_granted,
                    'denial_reason' => $a->denial_reason,
                    'device_name' => $a->device?->name ?? 'Front Desk',
                ]);
        }

        return Inertia::render('Gym/Portal', [
            'gym' => $tenant->only(['id', 'name', 'phone', 'currency']),
            'member' => $memberPayload,
            'schedules' => $schedules,
            'attendances' => $attendances,
        ]);
    }

    public function login(Request $request, Tenant $tenant): RedirectResponse
    {
        $this->ensureGymTables();
        $data = $request->validate([
            'identifier' => ['required', 'string', 'max:64'],
            'pin' => ['required', 'string', 'min:4', 'max:10'],
        ]);

        $id = trim($data['identifier']);

        $member = GymMember::withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where(function ($q) use ($id) {
                $q->where('member_code', strtoupper($id))
                    ->orWhere('phone', $id)
                    ->orWhere('biometric_template_id', $id);
            })
            ->first();

        if (! $member || ! $member->pinMatches(trim($data['pin']))) {
            throw ValidationException::withMessages([
                'identifier' => __('Invalid Member Code / Phone / Fingerprint ID or PIN.'),
            ]);
        }

        $request->session()->put("gym_portal_member:{$tenant->id}", $member->id);

        return redirect()->route('gym.portal.show', $tenant);
    }

    public function logout(Request $request, Tenant $tenant): RedirectResponse
    {
        $request->session()->forget("gym_portal_member:{$tenant->id}");

        return redirect()->route('gym.portal.show', $tenant);
    }
}
