<?php

namespace App\Http\Controllers\Gym;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Gym\Concerns\EnsuresGymTables;
use App\Models\GymAttendance;
use App\Models\GymIotDevice;
use App\Models\GymMember;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Gym IoT Fingerprint / RFID / Turnstile Device Registry & Real-Time Attendance Webhook API.
 */
class GymIotController extends Controller
{
    use EnsuresGymTables;

    public function index(Request $request): Response
    {
        $this->ensureGymTables();
        $branchId = $request->user()->branch_id;

        $devices = GymIotDevice::where('branch_id', $branchId)
            ->orderBy('name')
            ->get()
            ->map(fn (GymIotDevice $d) => [
                ...$d->only(['id', 'name', 'device_type', 'device_uid', 'ip_address', 'api_token', 'status']),
                'last_ping_at' => $d->last_ping_at?->toIso8601String(),
            ]);

        $attendances = GymAttendance::with(['member:id,member_code,full_name,plan_name,membership_expiry', 'device:id,name,device_type'])
            ->where('branch_id', $branchId)
            ->latest('check_in_at')
            ->limit(60)
            ->get()
            ->map(fn (GymAttendance $a) => [
                'id' => $a->id,
                'check_in_at' => $a->check_in_at?->toIso8601String(),
                'auth_method' => $a->auth_method,
                'access_granted' => (bool) $a->access_granted,
                'denial_reason' => $a->denial_reason,
                'member_code' => $a->member?->member_code,
                'member_name' => $a->member?->full_name,
                'plan_name' => $a->member?->plan_name,
                'device_name' => $a->device?->name ?? 'Manual / Kiosk',
            ]);

        return Inertia::render('Gym/IotDevices', [
            'devices' => $devices,
            'attendances' => $attendances,
            'webhookUrl' => url('/api/iot/gym/checkin'),
            'deviceTypes' => GymIotDevice::TYPES,
        ]);
    }

    public function storeDevice(Request $request): RedirectResponse
    {
        $this->ensureGymTables();
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'device_type' => ['required', Rule::in(GymIotDevice::TYPES)],
            'device_uid' => ['required', 'string', 'max:64', Rule::unique('gym_iot_devices', 'device_uid')->where('tenant_id', $tenantId)],
            'ip_address' => ['nullable', 'string', 'max:64'],
        ]);

        GymIotDevice::create([
            ...$data,
            'branch_id' => $request->user()->branch_id,
            'api_token' => 'iot_'.Str::random(48),
            'status' => 'online',
            'last_ping_at' => now(),
        ]);

        return back()->with('success', __('IoT biometric device registered.'));
    }

    public function destroyDevice(GymIotDevice $device): RedirectResponse
    {
        $this->ensureGymTables();
        $device->delete();

        return back()->with('success', __('IoT device removed.'));
    }

    /**
     * Authenticated browser simulator for testing Fingerprint / RFID door access.
     */
    public function simulateCheckin(Request $request): JsonResponse
    {
        $this->ensureGymTables();
        $data = $request->validate([
            'identifier' => ['required', 'string', 'max:64'],
            'auth_method' => ['required', Rule::in(['fingerprint', 'rfid', 'face_id', 'qr', 'manual'])],
            'device_id' => ['nullable', 'integer'],
        ]);

        $tenantId = $request->user()->tenant_id;
        $branchId = $request->user()->branch_id;
        $device = ! empty($data['device_id']) ? GymIotDevice::where('branch_id', $branchId)->find($data['device_id']) : null;

        return $this->processCheckin($tenantId, $branchId, $device, trim($data['identifier']), $data['auth_method']);
    }

    /**
     * Public stateless hardware webhook (`POST /api/iot/gym/checkin`) for ZKTeco / eSSL / ESP32 fingerprint & RFID readers.
     * Authenticated via `X-Device-Token` header or `api_token` field.
     */
    public function webhookCheckin(Request $request): JsonResponse
    {
        $this->ensureGymTables();
        $token = $request->header('X-Device-Token') ?: $request->string('api_token')->toString();

        if (! $token) {
            return response()->json(['granted' => false, 'door_relay' => 'LOCKED', 'reason' => 'Missing X-Device-Token header.'], 401);
        }

        $device = GymIotDevice::withoutGlobalScopes()->where('api_token', $token)->first();

        if (! $device) {
            return response()->json(['granted' => false, 'door_relay' => 'LOCKED', 'reason' => 'Invalid device token.'], 401);
        }

        $identifier = trim((string) (
            $request->input('biometric_template_id')
            ?? $request->input('rfid_card_uid')
            ?? $request->input('member_code')
            ?? $request->input('identifier')
            ?? ''
        ));

        if ($identifier === '') {
            return response()->json(['granted' => false, 'door_relay' => 'LOCKED', 'reason' => 'No biometric_template_id, rfid_card_uid, or member_code provided.'], 422);
        }

        $method = $request->string('auth_method')->toString() ?: $device->device_type;

        return $this->processCheckin($device->tenant_id, $device->branch_id, $device, $identifier, $method);
    }

    private function processCheckin(int $tenantId, int $branchId, ?GymIotDevice $device, string $identifier, string $authMethod): JsonResponse
    {
        if ($device) {
            $device->update(['status' => 'online', 'last_ping_at' => now()]);
        }

        $member = GymMember::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where(function ($q) use ($identifier) {
                $q->where('biometric_template_id', $identifier)
                    ->orWhere('rfid_card_uid', $identifier)
                    ->orWhere('member_code', strtoupper($identifier));
            })
            ->first();

        if (! $member) {
            return response()->json([
                'granted' => false,
                'door_relay' => 'LOCKED',
                'reason' => "Unknown fingerprint / RFID / member ID: {$identifier}",
            ], 404);
        }

        $granted = true;
        $reason = null;

        if ($member->status === 'frozen') {
            $granted = false;
            $reason = 'Membership is frozen — contact front desk.';
        } elseif ($member->isExpired() || $member->status === 'expired') {
            $granted = false;
            $reason = 'Membership expired — payment due ('.$member->membership_expiry?->toDateString().').';
        }

        GymAttendance::withoutGlobalScopes()->create([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'gym_member_id' => $member->id,
            'gym_iot_device_id' => $device?->id,
            'check_in_at' => now(),
            'auth_method' => $authMethod,
            'access_granted' => $granted,
            'denial_reason' => $reason,
        ]);

        if ($granted) {
            $member->update(['last_check_in_at' => now()]);
        }

        $daysLeft = $member->membership_expiry ? (int) today()->diffInDays($member->membership_expiry, false) : 0;

        return response()->json([
            'granted' => $granted,
            'door_relay' => $granted ? 'OPEN' : 'LOCKED',
            'reason' => $reason,
            'member' => [
                'id' => $member->id,
                'member_code' => $member->member_code,
                'full_name' => $member->full_name,
                'plan_name' => $member->plan_name,
                'membership_expiry' => $member->membership_expiry?->toDateString(),
                'days_left' => $daysLeft,
            ],
        ], $granted ? 200 : 403);
    }
}
