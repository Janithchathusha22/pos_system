<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CashierShortcutsAndHubTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private User $owner;

    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::factory()->create(['industry' => 'retail', 'features' => ['credit_ledger']]);
        $this->owner = User::factory()->forTenant($this->tenant, 'owner')->create(['pin' => '1234']);
        $this->cashier = User::factory()->forTenant($this->tenant, 'cashier')->create([
            'branch_id' => $this->owner->branch_id,
            'pin' => '5678',
        ]);
    }

    public function test_authenticated_owner_can_access_create_shop_register_page(): void
    {
        $this->actingAs($this->owner)
            ->get('/register')
            ->assertOk();
    }

    public function test_cashiers_hub_renders_full_team_for_owner_and_self_only_for_cashier(): void
    {
        $this->actingAs($this->owner)
            ->get('/pos/cashiers')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Pos/Cashiers')
                ->where('canManage', true)
                ->has('cashiers', 2));

        $this->actingAs($this->cashier)
            ->get('/pos/cashiers')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Pos/Cashiers')
                ->where('canManage', false)
                ->has('cashiers', 1)
                ->where('cashiers.0.id', $this->cashier->id));
    }

    public function test_quick_customer_creation_returns_201_and_persists_customer(): void
    {
        $response = $this->actingAs($this->cashier)
            ->postJson('/pos/customers/quick', [
                'name' => 'Nuwan Jayawardena',
                'phone' => '0771234567',
                'credit_limit' => 25000,
            ]);

        $response->assertCreated()
            ->assertJsonPath('customer.name', 'Nuwan Jayawardena')
            ->assertJsonPath('customer.phone', '0771234567');

        $this->assertDatabaseHas('customers', [
            'tenant_id' => $this->tenant->id,
            'name' => 'Nuwan Jayawardena',
        ]);
    }

    public function test_no_sale_cash_drawer_kick_records_audit_log(): void
    {
        $this->actingAs($this->cashier)
            ->postJson('/pos/drawer')
            ->assertOk()
            ->assertJsonPath('user', $this->cashier->name);

        $this->assertTrue(
            AuditLog::where('tenant_id', $this->tenant->id)
                ->where('action', 'drawer.opened_no_sale')
                ->where('user_id', $this->cashier->id)
                ->exists()
        );
    }

    public function test_counter_lock_unlock_validates_cashier_or_manager_pin(): void
    {
        $this->actingAs($this->cashier)
            ->postJson('/pos/unlock', ['pin' => '9999'])
            ->assertStatus(422);

        $this->actingAs($this->cashier)
            ->postJson('/pos/unlock', ['pin' => '5678'])
            ->assertOk()
            ->assertJsonPath('unlocked_by', $this->cashier->name);

        $this->actingAs($this->cashier)
            ->postJson('/pos/unlock', ['pin' => '1234'])
            ->assertOk()
            ->assertJsonPath('unlocked_by', $this->owner->name);
    }

    public function test_reprint_last_sale_returns_404_when_empty_and_200_with_receipt_after_sale(): void
    {
        $this->actingAs($this->cashier)
            ->getJson('/pos/last-sale')
            ->assertStatus(404);

        $product = Product::factory()->create(['tenant_id' => $this->tenant->id, 'sell_price' => 450]);
        app(StockService::class)->adjust($this->cashier->branch_id, $product, null, 10, 'ADJUST');

        $this->actingAs($this->cashier)
            ->postJson('/pos/sales', [
                'idempotency_key' => (string) Str::uuid(),
                'items' => [['product_id' => $product->id, 'quantity' => 2]],
                'payments' => [['method' => 'cash', 'amount' => 900]],
            ])
            ->assertCreated();

        $this->actingAs($this->cashier)
            ->getJson('/pos/last-sale')
            ->assertOk()
            ->assertJsonPath('receipt.total', '900.00');
    }
}
