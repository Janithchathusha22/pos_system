<?php

namespace Tests\Feature;

use App\Models\GymAttendance;
use App\Models\GymIotDevice;
use App\Models\GymMember;
use App\Models\GymSchedule;
use App\Models\Product;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class GymSuiteTest extends TestCase
{
    use RefreshDatabase;

    public function test_gym_shop_onboarding_members_schedules_iot_fingerprint_portal_and_pos_renewal(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Iron Pulse Gym',
            'industry' => 'gym',
            'locale' => 'en',
            'owner_name' => 'Chamara',
            'email' => 'chamara@ironpulse.lk',
            'password' => 'password123',
        ]);

        $this->assertTrue($owner->tenant->hasFeature('gym'));

        // 1. Register an Active Member and an Expired Member
        $this->actingAs($owner)
            ->post('/gym/members', [
                'full_name' => 'Kavinda Perera',
                'phone' => '0771234567',
                'plan_name' => 'Monthly',
                'plan_fee' => 5500,
                'plan_days' => 30,
                'membership_start' => today()->toDateString(),
                'membership_expiry' => today()->addDays(30)->toDateString(),
                'biometric_template_id' => 'FP-101',
                'portal_pin' => '4321',
            ])
            ->assertRedirect();

        $this->actingAs($owner)
            ->post('/gym/members', [
                'full_name' => 'Expired Member',
                'phone' => '0779999999',
                'plan_name' => 'Monthly',
                'plan_fee' => 5500,
                'plan_days' => 30,
                'membership_start' => today()->subDays(40)->toDateString(),
                'membership_expiry' => today()->subDays(10)->toDateString(),
                'biometric_template_id' => 'FP-102',
                'portal_pin' => '1234',
            ])
            ->assertRedirect();

        $activeMember = GymMember::where('biometric_template_id', 'FP-101')->firstOrFail();
        $expiredMember = GymMember::where('biometric_template_id', 'FP-102')->firstOrFail();

        // 2. Create Workout Schedule
        $this->actingAs($owner)
            ->post('/gym/schedules', [
                'title' => 'Monday Push Hypertrophy',
                'schedule_type' => 'workout_plan',
                'gym_member_id' => $activeMember->id,
                'trainer_name' => 'Coach Chamara',
                'day_of_week' => 'monday',
                'start_time' => '06:30',
                'end_time' => '07:30',
                'exercises_text' => "Bench Press 4x10\nShoulder Press 3x12",
            ])
            ->assertRedirect();

        $this->assertSame(1, GymSchedule::where('tenant_id', $owner->tenant_id)->count());

        // 3. Register IoT Fingerprint Device & Test Stateless Hardware Webhook
        $this->actingAs($owner)
            ->post('/gym/iot/devices', [
                'name' => 'Main Door ZKTeco',
                'device_type' => 'fingerprint',
                'device_uid' => 'ZK-01',
                'ip_address' => '192.168.1.201',
            ])
            ->assertRedirect();

        $device = GymIotDevice::firstOrFail();

        // Active member -> 200 ACCESS GRANTED + OPEN relay
        $this->postJson('/api/iot/gym/checkin', [
            'biometric_template_id' => 'FP-101',
            'auth_method' => 'fingerprint',
        ], ['X-Device-Token' => $device->api_token])
            ->assertOk()
            ->assertJsonPath('granted', true)
            ->assertJsonPath('door_relay', 'OPEN');

        // Expired member -> 403 ACCESS DENIED + LOCKED relay
        $this->postJson('/api/iot/gym/checkin', [
            'biometric_template_id' => 'FP-102',
            'auth_method' => 'fingerprint',
        ], ['X-Device-Token' => $device->api_token])
            ->assertForbidden()
            ->assertJsonPath('granted', false)
            ->assertJsonPath('door_relay', 'LOCKED');

        $this->assertSame(2, GymAttendance::where('tenant_id', $owner->tenant_id)->count());

        // 4. Test Member Self-Login Portal (/gym/{tenant}/portal)
        $this->post("/gym/{$owner->tenant_id}/portal/login", [
            'identifier' => 'FP-101',
            'pin' => '4321',
        ])->assertRedirect(route('gym.portal.show', $owner->tenant_id));

        // 5. Renew Expired Member in POS -> auto-activates & extends expiry by 30 days
        $serviceProduct = Product::create([
            'tenant_id' => $owner->tenant_id,
            'name' => ['en' => 'Gym Membership Renewal'],
            'sku' => 'GYM-MEM',
            'type' => 'service',
            'base_unit' => 'plan',
            'cost_price' => 0,
            'sell_price' => 5500,
            'track_stock' => false,
        ]);

        $this->actingAs($owner)
            ->postJson('/pos/sales', [
                'idempotency_key' => (string) Str::uuid(),
                'items' => [['product_id' => $serviceProduct->id, 'quantity' => 1, 'price' => 5500]],
                'payments' => [['method' => 'cash', 'amount' => 5500]],
                'gym_member_id' => $expiredMember->id,
            ])
            ->assertCreated();

        $expiredMember->refresh();
        $this->assertSame('active', $expiredMember->status);
        $this->assertSame(today()->addDays(30)->toDateString(), $expiredMember->membership_expiry->toDateString());
    }
}
