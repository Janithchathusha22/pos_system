<?php

namespace App\Http\Controllers\Gym;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Gym\Concerns\EnsuresGymTables;
use App\Models\GymAttendance;
use App\Models\GymMember;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Gym Member Registry, Payment Reminders (Due Soon / Overdue), Biometric IDs & Membership Renewals.
 */
class GymMemberController extends Controller
{
    use EnsuresGymTables;

    public function index(Request $request): Response
    {
        $this->ensureGymTables();
        $branchId = $request->user()->branch_id;
        $tenantId = $request->user()->tenant_id;

        $members = GymMember::query()
            ->where('branch_id', $branchId)
            ->orderBy('membership_expiry')
            ->get()
            ->map(function (GymMember $m) {
                $daysUntil = $m->membership_expiry ? (int) today()->diffInDays($m->membership_expiry, false) : 0;
                $paymentStatus = $m->status === 'frozen'
                    ? 'frozen'
                    : ($daysUntil < 0 ? 'overdue' : ($daysUntil <= 7 ? 'due_soon' : 'active'));

                return [
                    ...$m->only([
                        'id', 'member_code', 'full_name', 'phone', 'email', 'nic_no', 'gender',
                        'emergency_contact', 'blood_group', 'medical_notes', 'plan_name', 'plan_days',
                        'status', 'biometric_template_id', 'rfid_card_uid', 'notes',
                    ]),
                    'has_pin' => $m->portal_pin !== null,
                    'plan_fee' => (float) $m->plan_fee,
                    'height_cm' => $m->height_cm ? (float) $m->height_cm : null,
                    'weight_kg' => $m->weight_kg ? (float) $m->weight_kg : null,
                    'date_of_birth' => $m->date_of_birth?->toDateString(),
                    'join_date' => $m->join_date?->toDateString(),
                    'membership_start' => $m->membership_start?->toDateString(),
                    'membership_expiry' => $m->membership_expiry?->toDateString(),
                    'next_payment_due' => $m->next_payment_due?->toDateString(),
                    'last_check_in_at' => $m->last_check_in_at?->toIso8601String(),
                    'days_until_expiry' => $daysUntil,
                    'payment_status' => $paymentStatus,
                ];
            });

        $checkinsToday = GymAttendance::where('branch_id', $branchId)
            ->whereDate('check_in_at', today())
            ->where('access_granted', true)
            ->count();

        return Inertia::render('Gym/Members', [
            'members' => $members,
            'plans' => GymMember::PLANS,
            'portalUrl' => url("/gym/{$tenantId}/portal"),
            'stats' => [
                'total_members' => $members->count(),
                'active_count' => $members->where('payment_status', 'active')->count(),
                'due_soon_count' => $members->where('payment_status', 'due_soon')->count(),
                'overdue_count' => $members->where('payment_status', 'overdue')->count(),
                'checkins_today' => $checkinsToday,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->ensureGymTables();
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email', 'max:160'],
            'nic_no' => ['nullable', 'string', 'max:32'],
            'gender' => ['nullable', Rule::in(['male', 'female', 'other'])],
            'date_of_birth' => ['nullable', 'date'],
            'emergency_contact' => ['nullable', 'string', 'max:64'],
            'blood_group' => ['nullable', 'string', 'max:12'],
            'height_cm' => ['nullable', 'numeric', 'min:50', 'max:260'],
            'weight_kg' => ['nullable', 'numeric', 'min:20', 'max:350'],
            'medical_notes' => ['nullable', 'string', 'max:500'],
            'plan_name' => ['required', 'string', 'max:64'],
            'plan_fee' => ['required', 'numeric', 'min:0'],
            'plan_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'membership_start' => ['required', 'date'],
            'membership_expiry' => ['nullable', 'date', 'after_or_equal:membership_start'],
            'biometric_template_id' => ['nullable', 'string', 'max:64'],
            'rfid_card_uid' => ['nullable', 'string', 'max:64'],
            'portal_pin' => ['nullable', 'digits_between:4,6'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $planDays = (int) ($data['plan_days'] ?? (GymMember::PLANS[$data['plan_name']] ?? 30));
        $start = Carbon::parse($data['membership_start']);
        $expiry = ! empty($data['membership_expiry'])
            ? Carbon::parse($data['membership_expiry'])
            : $start->copy()->addDays($planDays);

        $seq = (int) GymMember::where('tenant_id', $tenantId)->max('id') + 1;
        $code = sprintf('GYM-%05d', $seq);
        while (GymMember::where('tenant_id', $tenantId)->where('member_code', $code)->exists()) {
            $seq++;
            $code = sprintf('GYM-%05d', $seq);
        }

        GymMember::create([
            ...$data,
            'branch_id' => $request->user()->branch_id,
            'member_code' => $code,
            'plan_days' => $planDays,
            'join_date' => $start->toDateString(),
            'membership_start' => $start->toDateString(),
            'membership_expiry' => $expiry->toDateString(),
            'next_payment_due' => $expiry->toDateString(),
            'status' => $expiry->lt(today()) ? 'expired' : 'active',
            'portal_pin' => filled($data['portal_pin'] ?? null) ? $data['portal_pin'] : '1234',
        ]);

        return back()->with('success', __('Gym member :code registered.', ['code' => $code]));
    }

    public function update(Request $request, GymMember $member): RedirectResponse
    {
        $this->ensureGymTables();

        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email', 'max:160'],
            'nic_no' => ['nullable', 'string', 'max:32'],
            'gender' => ['nullable', Rule::in(['male', 'female', 'other'])],
            'date_of_birth' => ['nullable', 'date'],
            'emergency_contact' => ['nullable', 'string', 'max:64'],
            'blood_group' => ['nullable', 'string', 'max:12'],
            'height_cm' => ['nullable', 'numeric', 'min:50', 'max:260'],
            'weight_kg' => ['nullable', 'numeric', 'min:20', 'max:350'],
            'medical_notes' => ['nullable', 'string', 'max:500'],
            'plan_name' => ['required', 'string', 'max:64'],
            'plan_fee' => ['required', 'numeric', 'min:0'],
            'plan_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'membership_start' => ['required', 'date'],
            'membership_expiry' => ['required', 'date', 'after_or_equal:membership_start'],
            'status' => ['required', Rule::in(['active', 'frozen', 'expired'])],
            'biometric_template_id' => ['nullable', 'string', 'max:64'],
            'rfid_card_uid' => ['nullable', 'string', 'max:64'],
            'portal_pin' => ['nullable', 'digits_between:4,6'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        if (! filled($data['portal_pin'] ?? null)) {
            unset($data['portal_pin']);
        }

        $member->update([
            ...$data,
            'next_payment_due' => $data['membership_expiry'],
        ]);

        return back()->with('success', __('Member profile updated.'));
    }
}
