<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TenancyTest extends TestCase
{
    use RefreshDatabase;

    public function test_onboarding_with_a_preset_configures_features_categories_and_owner(): void
    {
        $this->post(route('register'), [
            'shop_name' => 'Colombo Kitchen',
            'industry' => 'restaurant',
            'locale' => 'si',
            'phone' => '0771234567',
            'owner_name' => 'Owner',
            'email' => 'owner@example.com',
            'password' => 'secret-pass',
            'password_confirmation' => 'secret-pass',
        ])->assertRedirect(route('dashboard'));

        $tenant = Tenant::firstOrFail();
        $owner = User::where('email', 'owner@example.com')->firstOrFail();

        $this->assertTrue($tenant->hasFeature('kitchen'));
        $this->assertTrue($tenant->hasFeature('tables'));
        $this->assertFalse($tenant->hasFeature('serials'));
        $this->assertSame('10.00', $tenant->service_charge_rate);
        $this->assertTrue($owner->hasRole('owner'));
        $this->assertSame(3, Category::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count());
        $this->assertAuthenticatedAs($owner);
    }

    public function test_a_tenant_can_never_read_another_tenants_data(): void
    {
        $ownerA = User::factory()->forTenant(null, 'owner')->create();
        $ownerB = User::factory()->forTenant(null, 'owner')->create();
        $productB = Product::factory()->create(['tenant_id' => $ownerB->tenant_id]);
        Product::factory()->create(['tenant_id' => $ownerA->tenant_id]);

        $this->actingAs($ownerA);

        $this->get(route('inventory.products.edit', $productB))->assertNotFound();
        $this->assertSame(1, Product::count());

        $catalogIds = collect($this->getJson(route('pos.catalog'))->json('products'))->pluck('id');
        $this->assertNotContains($productB->id, $catalogIds);
    }

    public function test_disabled_industry_modules_are_not_reachable(): void
    {
        $grocer = User::factory()->forTenant(Tenant::factory()->industry('grocery')->create(), 'owner')->create();

        $this->actingAs($grocer)->get(route('ops.tables.index'))->assertNotFound();
    }

    public function test_cashiers_cannot_manage_inventory(): void
    {
        $cashier = User::factory()->forTenant(null, 'cashier')->create();

        $this->actingAs($cashier)->get(route('inventory.products.index'))->assertForbidden();
    }

    public function test_translation_endpoint_serves_sinhala_and_tamil_dictionaries(): void
    {
        $this->getJson(route('translations', 'si'))->assertOk()->assertJsonPath('translations.Products', 'භාණ්ඩ');
        $this->getJson(route('translations', 'ta'))->assertOk()->assertJsonPath('translations.Products', 'பொருட்கள்');
        $this->getJson(route('translations', 'fr'))->assertNotFound();
    }
}
