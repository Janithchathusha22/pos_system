<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SerialNumber;
use App\Models\StockBatch;
use App\Models\StockLevel;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CheckoutTest extends TestCase
{
    use RefreshDatabase;

    private User $cashier;

    private Tenant $tenant;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::factory()->create(['features' => ['credit_ledger', 'loyalty']]);
        $this->cashier = User::factory()->forTenant($this->tenant, 'cashier')->create();
        $this->actingAs($this->cashier);
    }

    public function test_checkout_creates_sale_and_deducts_stock(): void
    {
        $product = $this->productWithStock(10);

        $response = $this->postJson(route('pos.sales.store'), $this->payload([
            ['product_id' => $product->id, 'quantity' => 3],
        ], [['method' => 'cash', 'amount' => 500]]));

        $response->assertCreated()
            ->assertJsonPath('sale.total', '300.00')
            ->assertJsonPath('sale.change', '200.00');

        $this->assertSame(7.0, $this->stockOf($product));
        $this->assertDatabaseHas('payments', ['method' => 'cash', 'amount' => 300]);
        $this->assertDatabaseHas('stock_movements', ['product_id' => $product->id, 'type' => 'OUT', 'quantity' => -3]);
    }

    public function test_same_idempotency_key_never_double_charges_or_deducts(): void
    {
        $product = $this->productWithStock(10);
        $payload = $this->payload([['product_id' => $product->id, 'quantity' => 2]], [['method' => 'cash', 'amount' => 200]]);

        $this->postJson(route('pos.sales.store'), $payload)->assertCreated();
        $this->postJson(route('pos.sales.store'), $payload)->assertOk();

        $this->assertSame(1, Sale::count());
        $this->assertSame(8.0, $this->stockOf($product));
    }

    public function test_insufficient_stock_is_rejected(): void
    {
        $product = $this->productWithStock(1);

        $this->postJson(route('pos.sales.store'), $this->payload([
            ['product_id' => $product->id, 'quantity' => 2],
        ], [['method' => 'cash', 'amount' => 200]]))->assertUnprocessable()->assertJsonValidationErrors('items');

        $this->assertSame(0, Sale::count());
    }

    public function test_underpayment_is_rejected(): void
    {
        $product = $this->productWithStock(5);

        $this->postJson(route('pos.sales.store'), $this->payload([
            ['product_id' => $product->id, 'quantity' => 1],
        ], [['method' => 'cash', 'amount' => 50]]))->assertJsonValidationErrors('payments');
    }

    public function test_batch_products_are_sold_first_expiry_first_out_and_skip_expired(): void
    {
        $product = Product::factory()->type('batch')->create(['tenant_id' => $this->tenant->id]);
        $expired = $this->batch($product, 'EXP', now()->subDay(), 50);
        $later = $this->batch($product, 'LATE', now()->addYear(), 50);
        $soon = $this->batch($product, 'SOON', now()->addMonth(), 5);

        $this->postJson(route('pos.sales.store'), $this->payload([
            ['product_id' => $product->id, 'quantity' => 8],
        ], [['method' => 'card', 'amount' => 800]]))->assertCreated();

        $this->assertSame(0.0, (float) $soon->fresh()->quantity);
        $this->assertSame(47.0, (float) $later->fresh()->quantity);
        $this->assertSame(50.0, (float) $expired->fresh()->quantity);
    }

    public function test_serial_products_require_an_in_stock_imei_and_mark_it_sold(): void
    {
        $product = Product::factory()->type('serial')->create(['tenant_id' => $this->tenant->id]);
        app(StockService::class)->receiveGrn(['branch_id' => $this->cashier->branch_id, 'items' => [
            ['product_id' => $product->id, 'quantity' => 0, 'cost_price' => 80, 'serials' => ['351111111111111', '352222222222222']],
        ]], $this->cashier);

        $this->postJson(route('pos.sales.store'), $this->payload([
            ['product_id' => $product->id, 'quantity' => 1, 'serials' => ['359999999999999']],
        ], [['method' => 'cash', 'amount' => 100]]))->assertJsonValidationErrors('items');

        $this->postJson(route('pos.sales.store'), $this->payload([
            ['product_id' => $product->id, 'quantity' => 1, 'serials' => ['351111111111111']],
        ], [['method' => 'cash', 'amount' => 100]]))->assertCreated();

        $this->assertSame('sold', SerialNumber::where('serial', '351111111111111')->value('status'));
        $this->assertSame(1.0, $this->stockOf($product));
    }

    public function test_recipe_items_deduct_their_ingredients(): void
    {
        $rice = $this->productWithStock(10, ['base_unit' => 'kg']);
        $dish = Product::factory()->type('recipe')->create(['tenant_id' => $this->tenant->id, 'sell_price' => 950]);
        $dish->recipeItems()->create(['ingredient_id' => $rice->id, 'quantity' => 0.25]);

        $this->postJson(route('pos.sales.store'), $this->payload([
            ['product_id' => $dish->id, 'quantity' => 4],
        ], [['method' => 'cash', 'amount' => 3800]]))->assertCreated();

        $this->assertSame(9.0, $this->stockOf($rice));
    }

    public function test_unit_conversion_deducts_base_units(): void
    {
        $product = $this->productWithStock(100, ['base_unit' => 'tablet', 'sell_price' => 3]);
        $strip = $product->units()->create(['name' => 'strip', 'factor' => 10, 'sell_price' => 30]);

        $this->postJson(route('pos.sales.store'), $this->payload([
            ['product_id' => $product->id, 'unit_id' => $strip->id, 'quantity' => 2],
        ], [['method' => 'cash', 'amount' => 60]]))->assertCreated()->assertJsonPath('sale.total', '60.00');

        $this->assertSame(80.0, $this->stockOf($product));
    }

    public function test_credit_sale_and_manager_pin_void_restore_balance_and_stock(): void
    {
        $product = $this->productWithStock(10);
        $customer = Customer::create(['name' => 'Nimal', 'credit_limit' => 1000]);
        $manager = User::factory()->forTenant($this->tenant, 'manager')->create(['pin' => '4321']);

        $response = $this->postJson(route('pos.sales.store'), [
            ...$this->payload([['product_id' => $product->id, 'quantity' => 5]], [['method' => 'credit', 'amount' => 500]]),
            'customer_id' => $customer->id,
        ])->assertCreated();

        $this->assertSame('500.00', $customer->fresh()->balance);
        $this->assertSame(5, $customer->fresh()->loyalty_points);

        $saleId = $response->json('sale.id');

        $this->post(route('pos.sales.void', $saleId), ['pin' => '0000', 'reason' => 'Mistake'])->assertSessionHasErrors('pin');
        $this->post(route('pos.sales.void', $saleId), ['pin' => '4321', 'reason' => 'Mistake'])->assertSessionHasNoErrors();

        $sale = Sale::find($saleId);
        $this->assertSame('voided', $sale->status);
        $this->assertSame($manager->id, $sale->voided_by);
        $this->assertSame('0.00', $customer->fresh()->balance);
        $this->assertSame(10.0, $this->stockOf($product));
    }

    public function test_credit_limit_is_enforced_online(): void
    {
        $product = $this->productWithStock(10);
        $customer = Customer::create(['name' => 'Kumar', 'credit_limit' => 100]);

        $this->postJson(route('pos.sales.store'), [
            ...$this->payload([['product_id' => $product->id, 'quantity' => 2]], [['method' => 'credit', 'amount' => 200]]),
            'customer_id' => $customer->id,
        ])->assertJsonValidationErrors('payments');
    }

    public function test_offline_sync_commits_queued_sales_even_with_stock_shortage(): void
    {
        $product = $this->productWithStock(1);
        $first = $this->payload([['product_id' => $product->id, 'quantity' => 3]], [['method' => 'cash', 'amount' => 300]]);
        $second = $this->payload([['product_id' => 999999, 'quantity' => 1]], [['method' => 'cash', 'amount' => 100]]);

        $response = $this->postJson(route('pos.sales.sync'), ['sales' => [
            [...$first, 'offline_ref' => 'OFF-T1-1700000000', 'created_at' => now()->subHour()->toIso8601String()],
            $second,
        ]])->assertOk();

        $this->assertSame('synced', $response->json('results.0.status'));
        $this->assertSame('rejected', $response->json('results.1.status'));
        $this->assertSame(-2.0, $this->stockOf($product));
        $this->assertDatabaseHas('sales', ['offline_ref' => 'OFF-T1-1700000000']);

        $this->postJson(route('pos.sales.sync'), ['sales' => [$first]])->assertOk();
        $this->assertSame(1, Sale::count());
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function productWithStock(float $quantity, array $attributes = []): Product
    {
        $product = Product::factory()->create(['tenant_id' => $this->tenant->id, ...$attributes]);
        app(StockService::class)->adjust($this->cashier->branch_id, $product, null, $quantity, 'ADJUST');

        return $product;
    }

    private function batch(Product $product, string $number, $expiry, float $quantity): StockBatch
    {
        $batch = StockBatch::create([
            'branch_id' => $this->cashier->branch_id,
            'product_id' => $product->id,
            'batch_no' => $number,
            'expiry_date' => $expiry,
            'quantity' => 0,
        ]);
        app(StockService::class)->adjust($this->cashier->branch_id, $product, null, $quantity, 'IN', ['batch_id' => $batch->id]);

        return $batch;
    }

    private function stockOf(Product $product): float
    {
        return (float) StockLevel::where('product_id', $product->id)->sum('quantity');
    }

    /**
     * @param  list<array<string, mixed>>  $items
     * @param  list<array<string, mixed>>  $payments
     * @return array<string, mixed>
     */
    private function payload(array $items, array $payments): array
    {
        return ['idempotency_key' => (string) Str::uuid(), 'items' => $items, 'payments' => $payments];
    }
}
