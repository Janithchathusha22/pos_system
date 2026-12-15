<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\SaleItem;
use App\Models\StockLevel;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class QuickInvoiceEntryTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private User $cashier;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::factory()->create(['industry' => 'computer', 'features' => ['computer', 'serials']]);
        $this->cashier = User::factory()->forTenant($this->tenant, 'cashier')->create();
        $this->actingAs($this->cashier);
    }

    public function test_custom_keyboard_typed_invoice_succeeds_even_with_zero_products(): void
    {
        $this->assertSame(0, Product::where('tenant_id', $this->tenant->id)->count());

        $response = $this->postJson(route('pos.sales.store'), [
            'idempotency_key' => (string) Str::uuid(),
            'items' => [
                [
                    'product_id' => null,
                    'custom_name' => 'Laptop Cleaning & Thermal Paste',
                    'quantity' => 2,
                    'price' => 2500,
                ],
            ],
            'payments' => [
                ['method' => 'cash', 'amount' => 5000],
            ],
            'locale' => 'en',
        ]);

        $response->assertCreated()
            ->assertJsonPath('sale.total', '5000.00');

        $item = SaleItem::firstOrFail();
        $this->assertSame('Laptop Cleaning & Thermal Paste', $item->name['en']);
        $this->assertSame('5000.00', (string) $item->line_total);

        $miscProduct = Product::withoutGlobalScopes()
            ->where('tenant_id', $this->tenant->id)
            ->where('sku', 'MISC-ITEM')
            ->firstOrFail();

        $this->assertFalse($miscProduct->is_active);
        $this->assertFalse($miscProduct->track_stock);
    }

    public function test_mixed_cart_with_catalog_product_and_custom_typed_line_succeeds(): void
    {
        $cable = Product::factory()->create([
            'tenant_id' => $this->tenant->id,
            'sell_price' => 1200,
            'track_stock' => true,
        ]);
        StockLevel::create([
            'tenant_id' => $this->tenant->id,
            'branch_id' => $this->cashier->branch_id,
            'product_id' => $cable->id,
            'quantity' => 5,
        ]);

        $response = $this->postJson(route('pos.sales.store'), [
            'idempotency_key' => (string) Str::uuid(),
            'items' => [
                [
                    'product_id' => $cable->id,
                    'quantity' => 1,
                ],
                [
                    'product_id' => null,
                    'custom_name' => 'On-Site Setup Fee',
                    'quantity' => 1,
                    'price' => 800,
                ],
            ],
            'payments' => [
                ['method' => 'cash', 'amount' => 2000],
            ],
            'locale' => 'en',
        ]);

        $response->assertCreated()
            ->assertJsonPath('sale.total', '2000.00');

        $this->assertSame(2, SaleItem::count());
        $this->assertDatabaseHas('stock_levels', [
            'product_id' => $cable->id,
            'branch_id' => $this->cashier->branch_id,
            'quantity' => 4,
        ]);
    }

    public function test_item_without_product_id_or_custom_name_is_rejected(): void
    {
        $response = $this->postJson(route('pos.sales.store'), [
            'idempotency_key' => (string) Str::uuid(),
            'items' => [
                [
                    'product_id' => null,
                    'custom_name' => null,
                    'quantity' => 1,
                    'price' => 500,
                ],
            ],
            'payments' => [
                ['method' => 'cash', 'amount' => 500],
            ],
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.product_id', 'items.0.custom_name']);
    }
}
