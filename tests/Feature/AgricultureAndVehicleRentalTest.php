<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleRental;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AgricultureAndVehicleRentalTest extends TestCase
{
    use RefreshDatabase;

    public function test_can_create_agriculture_shop_with_agro_features_and_categories(): void
    {
        $response = $this->post('/register', [
            'shop_name' => 'Rajarata Agro Center',
            'industry' => 'agriculture',
            'locale' => 'si',
            'phone' => '0771122334',
            'owner_name' => 'Saman Kumara',
            'email' => 'saman@rajarataagro.lk',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);

        $response->assertRedirect(route('dashboard'));

        $tenant = Tenant::where('name', 'Rajarata Agro Center')->firstOrFail();
        $this->assertSame('agriculture', $tenant->industry);
        $this->assertTrue($tenant->hasFeature('batches'));
        $this->assertTrue($tenant->hasFeature('weighed_items'));
        $this->assertTrue($tenant->hasFeature('multi_unit'));
        $this->assertTrue($tenant->hasFeature('credit_ledger'));
        $this->assertTrue($tenant->hasFeature('wholesale_price'));
    }

    public function test_vehicle_shop_rental_lifecycle_return_and_pos_checkout_linking(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Lanka Auto & Rent-a-Car',
            'industry' => 'vehicle',
            'locale' => 'en',
            'owner_name' => 'Nimal Perera',
            'email' => 'nimal@lankaauto.lk',
            'password' => 'password123',
        ]);

        $this->assertTrue($owner->tenant->hasFeature('vehicle_rental'));

        // 1. Add Vehicle to Fleet (supports cab, bus, three_wheeler, tractor, etc.)
        $this->actingAs($owner)
            ->post('/vehicle/fleet', [
                'registration_no' => 'WP CAB-4582',
                'make_model' => 'Toyota Hilux Cab',
                'vehicle_type' => 'cab',
                'fuel_type' => 'diesel',
                'transmission' => 'auto',
                'daily_rate' => 9500,
                'extra_km_rate' => 100,
                'km_limit_per_day' => 100,
                'deposit_amount' => 25000,
                'odometer_km' => 50000,
            ])
            ->assertRedirect();

        $vehicle = Vehicle::where('registration_no', 'WP CAB-4582')->firstOrFail();
        $this->assertSame('available', $vehicle->status);

        // 2. Create Rental Agreement using explicit rental_days (auto-computes expected_return_date & marks vehicle rented)
        $this->actingAs($owner)
            ->post('/vehicle/rentals', [
                'vehicle_id' => $vehicle->id,
                'customer_name' => 'Kasun Silva',
                'customer_phone' => '0779988776',
                'customer_nic' => '199512345678',
                'driving_license_no' => 'B9081234',
                'start_date' => '2026-12-15',
                'rental_days' => 2,
                'start_odometer_km' => 50000,
                'daily_rate' => 9500,
                'extra_km_rate' => 100,
                'km_limit_per_day' => 100,
                'security_deposit' => 25000,
                'advance_paid' => 5000,
                'status' => 'active',
            ])
            ->assertRedirect();

        $vehicle->refresh();
        $rental = VehicleRental::firstOrFail();
        $this->assertSame('rented', $vehicle->status);
        $this->assertSame('RNT-00001', $rental->rental_no);
        $this->assertSame(2, $rental->rental_days);
        $this->assertEquals(19000.00, (float) $rental->total_amount);

        // 3. Return Vehicle with 50 extra KM (250 driven vs 200 allowed) + 1000 cleaning/damage
        $this->actingAs($owner)
            ->post("/vehicle/rentals/{$rental->id}/return", [
                'actual_return_date' => '2026-12-17',
                'end_odometer_km' => 50250,
                'damage_charge' => 1000,
            ])
            ->assertRedirect();

        $vehicle->refresh();
        $rental->refresh();
        $this->assertSame('available', $vehicle->status);
        $this->assertSame(50250, $vehicle->odometer_km);
        $this->assertSame('returned', $rental->status);
        $this->assertEquals(5000.00, (float) $rental->extra_km_charge);
        $this->assertEquals(25000.00, (float) $rental->total_amount);

        // 4. Bill Rental Balance in POS and verify auto-link to sale_id
        $serviceProduct = Product::create([
            'tenant_id' => $owner->tenant_id,
            'name' => ['en' => 'Vehicle Rental Charge'],
            'sku' => 'SRV-RENT',
            'type' => 'service',
            'base_unit' => 'job',
            'cost_price' => 0,
            'sell_price' => 9500,
            'track_stock' => false,
        ]);

        $this->actingAs($owner)
            ->postJson('/pos/sales', [
                'idempotency_key' => (string) Str::uuid(),
                'items' => [['product_id' => $serviceProduct->id, 'quantity' => 1, 'price' => 20000]],
                'payments' => [['method' => 'cash', 'amount' => 20000]],
                'vehicle_rental_id' => $rental->id,
            ])
            ->assertCreated();

        $rental->refresh();
        $this->assertNotNull($rental->sale_id);
    }
}
