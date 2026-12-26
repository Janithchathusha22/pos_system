<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MultiShopLoginAndPortalTest extends TestCase
{
    use RefreshDatabase;

    public function test_dedicated_shop_login_portal_renders_locked_shop(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Kandy Agro Hub',
            'industry' => 'agriculture',
            'locale' => 'en',
            'owner_name' => 'Ruwan',
            'email' => 'ruwan@kandyagro.lk',
            'password' => 'password123',
        ]);

        $this->get("/shop/{$owner->tenant_id}/login")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Auth/Login')
                ->where('lockedShop.id', $owner->tenant_id)
                ->where('lockedShop.name', 'Kandy Agro Hub'));
    }

    public function test_login_blocks_wrong_shop_mismatch_and_succeeds_for_matching_shop(): void
    {
        $agroOwner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Kandy Agro Hub',
            'industry' => 'agriculture',
            'locale' => 'en',
            'owner_name' => 'Ruwan',
            'email' => 'ruwan@kandyagro.lk',
            'password' => 'password123',
        ]);

        $vehicleOwner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Galle Auto & Rentals',
            'industry' => 'vehicle',
            'locale' => 'en',
            'owner_name' => 'Kasun',
            'email' => 'kasun@galleauto.lk',
            'password' => 'password123',
        ]);

        // Selecting Galle Auto shop while entering Kandy Agro email must fail validation cleanly
        $this->post('/login', [
            'tenant_id' => $vehicleOwner->tenant_id,
            'email' => $agroOwner->email,
            'password' => 'password123',
        ])->assertSessionHasErrors('email');

        $this->assertGuest();

        // Stale intended URL must not hijack login into another route; redirects cleanly to dashboard
        $this->withSession(['url.intended' => '/computer/pc-builder'])
            ->post('/login', [
                'tenant_id' => $vehicleOwner->tenant_id,
                'email' => $vehicleOwner->email,
                'password' => 'password123',
            ])
            ->assertRedirect(route('dashboard'));

        $this->assertAuthenticatedAs($vehicleOwner);
        $this->assertSame($vehicleOwner->tenant_id, auth()->user()->tenant_id);
    }

    public function test_authenticated_owner_creating_new_shop_cleanly_switches_session_to_new_shop(): void
    {
        $firstOwner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'First Pharmacy',
            'industry' => 'pharmacy',
            'locale' => 'en',
            'owner_name' => 'Dilini',
            'email' => 'dilini@firstpharma.lk',
            'password' => 'password123',
        ]);

        $this->actingAs($firstOwner)
            ->post('/register', [
                'shop_name' => 'Second Rent A Car',
                'industry' => 'vehicle',
                'locale' => 'en',
                'phone' => '0771234567',
                'owner_name' => 'Dilini Vehicle',
                'email' => 'dilini@secondauto.lk',
                'password' => 'password123',
                'password_confirmation' => 'password123',
            ])
            ->assertRedirect(route('dashboard'));

        $newTenant = Tenant::where('name', 'Second Rent A Car')->firstOrFail();
        $this->assertSame($newTenant->id, auth()->user()->tenant_id);
        $this->assertSame('vehicle', auth()->user()->tenant->industry);
    }
}
