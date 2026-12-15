<?php

namespace Tests\Feature;

use App\Models\GymMember;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductionSaasAndOpsTest extends TestCase
{
    use RefreshDatabase;

    public function test_forgot_and_reset_password_pages_render_for_guests(): void
    {
        $this->get('/forgot-password')->assertOk();
        $this->get('/reset-password/sample-token?email=owner@example.com')->assertOk();
    }

    public function test_subscription_lock_blocks_expired_shop_until_super_admin_renews(): void
    {
        $superAdmin = User::factory()->create(['is_super_admin' => true]);
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Locked Agro Shop',
            'industry' => 'agriculture',
            'locale' => 'en',
            'owner_name' => 'Sunil',
            'email' => 'sunil@lockedagro.lk',
            'password' => 'password123',
        ]);

        $owner->tenant->update([
            'subscription_status' => 'suspended',
            'subscription_expires_at' => today()->subDay(),
        ]);

        // Suspended shop cannot open Dashboard or POS; redirected to expired lock page
        $this->actingAs($owner)
            ->get('/dashboard')
            ->assertRedirect(route('subscription.expired'));

        // Super-Admin extends subscription by 30 days
        $this->actingAs($superAdmin)
            ->put("/admin/shops/{$owner->tenant_id}", ['extend_days' => 30])
            ->assertRedirect();

        $owner->tenant->refresh();
        $this->assertTrue($owner->tenant->isSubscriptionActive());
        $this->assertSame('active', $owner->tenant->subscription_status);

        $this->actingAs($owner)
            ->get('/dashboard')
            ->assertOk();
    }

    public function test_vehicle_double_booking_is_rejected_and_dashboard_shows_vehicle_and_gym_ops(): void
    {
        $vehicleOwner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Colombo Fleet Rentals',
            'industry' => 'vehicle',
            'locale' => 'en',
            'owner_name' => 'Kasun',
            'email' => 'kasun@colombofleet.lk',
            'password' => 'password123',
        ]);

        $vehicle = Vehicle::create([
            'tenant_id' => $vehicleOwner->tenant_id,
            'branch_id' => $vehicleOwner->branch_id,
            'registration_no' => 'WP CAA-1001',
            'make_model' => 'Toyota Prius',
            'vehicle_type' => 'car',
            'fuel_type' => 'hybrid',
            'transmission' => 'auto',
            'daily_rate' => 9000,
            'status' => 'rented',
        ]);

        // Attempting to rent out an already 'rented' vehicle must fail validation
        $this->actingAs($vehicleOwner)
            ->post('/vehicle/rentals', [
                'vehicle_id' => $vehicle->id,
                'customer_name' => 'Second Driver',
                'start_date' => today()->toDateString(),
                'rental_days' => 2,
                'daily_rate' => 9000,
                'status' => 'active',
            ])
            ->assertSessionHasErrors('vehicle_id');

        $this->actingAs($vehicleOwner)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->where('vehicleOps.rented', 1));

        // Gym Dashboard ops check
        $gymOwner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Peak Fitness',
            'industry' => 'gym',
            'locale' => 'en',
            'owner_name' => 'Niroshan',
            'email' => 'niroshan@peakfit.lk',
            'password' => 'password123',
        ]);

        GymMember::create([
            'tenant_id' => $gymOwner->tenant_id,
            'branch_id' => $gymOwner->branch_id,
            'member_code' => 'GYM-00001',
            'full_name' => 'Overdue Member',
            'plan_name' => 'Monthly',
            'plan_fee' => 5500,
            'plan_days' => 30,
            'join_date' => today()->subDays(40),
            'membership_start' => today()->subDays(40),
            'membership_expiry' => today()->subDays(5),
            'next_payment_due' => today()->subDays(5),
            'status' => 'active',
        ]);

        $this->actingAs($gymOwner)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn ($page) => $page->where('gymOps.overdue_members', 1));

        // 1-Click Backup JSON includes Gym & Vehicle keys
        $backup = $this->actingAs($gymOwner)
            ->get('/settings/backup?format=json')
            ->assertOk();

        $json = json_decode($backup->streamedContent(), true);
        $this->assertArrayHasKey('gym_members', $json);
        $this->assertArrayHasKey('vehicles', $json);
    }
}
