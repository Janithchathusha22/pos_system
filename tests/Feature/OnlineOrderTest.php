<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\DeliveryConnection;
use App\Models\DeliveryOrder;
use App\Models\DeliveryPlatform;
use App\Models\KitchenOrder;
use App\Models\Product;
use App\Models\Sale;
use App\Models\StockLevel;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class OnlineOrderTest extends TestCase
{
    use RefreshDatabase;

    private const ORDER = '153dd7f1-339d-4619-940c-418943c14636';

    private const STORE = '89dd9741-66b5-4bb4-b216-a813f3b21b4f';

    private Tenant $shop;

    private User $cashier;

    private Product $kottu;

    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
        $this->shop = Tenant::factory()->create([
            'features' => ['kitchen', 'service_charge'], 'vat_rate' => 18, 'service_charge_rate' => 10, 'prices_include_tax' => false,
            'subscription_status' => 'active', 'subscription_expires_at' => today()->addMonth(),
        ]);
        $this->cashier = User::factory()->forTenant($this->shop, 'cashier')->create();
        $this->kottu = Product::factory()->create(['tenant_id' => $this->shop->id, 'sku' => 'KOT-1', 'name' => ['en' => 'Cheese Kottu'], 'send_to_kitchen' => true, 'sell_price' => 900]);
        DeliveryPlatform::create(['platform' => 'uber_eats', 'environment' => 'production', 'is_enabled' => true, 'credentials' => ['client_id' => 'app', 'client_secret' => 'top-secret']]);
    }

    private function allow(string $platform, ?string $storeId = null): DeliveryConnection
    {
        return DeliveryConnection::create(['tenant_id' => $this->shop->id, 'branch_id' => $this->cashier->branch_id, 'platform' => $platform, 'external_store_id' => $storeId]);
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function fakeUber(array $overrides = [], int $answerStatus = 204): void
    {
        $money = fn (int $amount) => ['amount' => $amount, 'currency_code' => 'LKR', 'formatted_amount' => ''];
        Http::fake([
            'auth.uber.com/*' => Http::response(['access_token' => 'token-1', 'expires_in' => 2592000]),
            'api.uber.com/v1/eats/orders/*' => Http::response('', $answerStatus),
            'api.uber.com/v2/eats/order/*' => Http::response([
                'id' => self::ORDER, 'display_id' => 'C1463', 'current_state' => 'CREATED', 'placed_at' => now()->toIso8601String(),
                'eater' => ['first_name' => 'Nimal', 'phone' => '+94 11 000', 'phone_code' => '123'],
                'cart' => ['items' => [
                    [
                        'title' => 'Kottu (Cheese)', 'external_data' => 'kot-1', 'quantity' => 2, 'special_instructions' => 'less oil',
                        'price' => ['unit_price' => $money(110000), 'total_price' => $money(220000)],
                        'selected_modifier_groups' => [['title' => 'Size', 'selected_items' => [['title' => 'Large', 'quantity' => 1]]]],
                    ],
                    ['title' => 'Unknown Drink', 'external_data' => '', 'quantity' => 1, 'price' => ['total_price' => $money(30000)], 'selected_modifier_groups' => null],
                ]],
                'payment' => ['charges' => ['total' => $money(290000)]],
                ...$overrides,
            ]),
        ]);
    }

    private function webhook(string $event = 'orders.notification', string $store = self::STORE, string $secret = 'top-secret', string $order = self::ORDER): TestResponse
    {
        $body = json_encode(['event_type' => $event, 'event_id' => 'e1', 'meta' => ['resource_id' => $order, 'status' => 'pos', 'user_id' => $store]]);

        return $this->call('POST', '/api/webhooks/uber-eats', server: [
            'CONTENT_TYPE' => 'application/json', 'HTTP_X_UBER_SIGNATURE' => hash_hmac('sha256', $body, $secret),
        ], content: $body);
    }

    private function manualPayload(array $overrides = []): array
    {
        return [
            'platform' => 'pickme', 'display_no' => 'PM-77', 'customer_name' => 'Sunil',
            'items' => [
                ['product_id' => $this->kottu->id, 'name' => 'Cheese Kottu', 'quantity' => 2, 'price' => 1000],
                ['name' => 'Special Rice', 'quantity' => 1, 'price' => 500, 'note' => 'no onions'],
            ],
            ...$overrides,
        ];
    }

    public function test_uber_order_appears_and_accepting_makes_kitchen_ticket_and_bill(): void
    {
        $this->allow('uber_eats', self::STORE);
        StockLevel::create(['tenant_id' => $this->shop->id, 'branch_id' => $this->cashier->branch_id, 'product_id' => $this->kottu->id, 'quantity' => 10]);
        $this->fakeUber();

        $this->webhook()->assertOk()->assertContent('');
        $this->webhook()->assertOk(); // Uber may send the same order twice.

        $order = DeliveryOrder::sole();
        $this->assertSame(['new', 'C1463', '2500.00', 'Nimal'], [$order->status, $order->display_no, $order->total, $order->customer_name]);
        $this->assertSame('Large, less oil', $order->items[0]['note']);
        $this->assertEquals(1100, $order->items[0]['price']);

        $this->actingAs($this->cashier)->getJson('/online-orders/count')->assertExactJson(['new' => 1]);
        $this->get('/online-orders')->assertInertia(fn (Assert $page) => $page->has('orders', 1)->where('deliveryPlatforms', ['uber_eats']));
        $this->post("/online-orders/{$order->id}/accept")->assertSessionHas('success');
        $this->post("/online-orders/{$order->id}/accept")->assertSessionHas('error');

        Http::assertSent(fn (Request $request) => $request->url() === 'https://api.uber.com/v1/eats/orders/'.self::ORDER.'/accept_pos_order'
            && $request->hasHeader('Authorization', 'Bearer token-1') && $request['reason'] !== '');

        $sale = Sale::with('items', 'payments')->sole();
        // The customer paid 2,500 to Uber, so the bill has no extra tax or service charge on top.
        $this->assertSame(['2500.00', '0.00', 'uber_eats'], [$sale->total, $sale->service_charge, $sale->order_type]);
        $this->assertSame('uber_eats', $sale->payments->sole()->method);
        $this->assertSame($this->kottu->id, $sale->items[0]->product_id);
        $this->assertSame('Unknown Drink', $sale->items[1]->name['en']);
        $this->assertEquals(8, StockLevel::where('product_id', $this->kottu->id)->sole()->quantity);

        $ticket = KitchenOrder::sole();
        $this->assertCount(2, $ticket->items);
        $this->assertSame('uber_eats', $ticket->order_type);

        $this->post("/online-orders/{$order->id}/status", ['status' => 'ready']);
        $this->post("/online-orders/{$order->id}/status", ['status' => 'done']);
        $this->assertSame('done', $order->fresh()->status);
    }

    public function test_webhook_refuses_wrong_signatures_and_ignores_shops_without_permission(): void
    {
        $this->fakeUber();
        $connection = $this->allow('uber_eats', self::STORE);

        $this->webhook(secret: 'wrong')->assertUnauthorized();
        $this->postJson('/api/webhooks/uber-eats', [])->assertUnauthorized();
        $this->webhook(store: '00000000-0000-0000-0000-000000000000')->assertOk();
        $this->webhook(order: '../../admin')->assertOk();
        $connection->update(['is_allowed' => false]);
        $this->webhook()->assertOk();
        $this->assertSame(0, DeliveryOrder::count());

        $connection->update(['is_allowed' => true]);
        DeliveryPlatform::uberEats()->update(['is_enabled' => false]);
        $this->webhook()->assertNotFound();
        $this->assertSame(0, DeliveryOrder::count());
    }

    public function test_order_is_kept_and_loaded_again_when_uber_details_fail(): void
    {
        $this->allow('uber_eats', self::STORE);
        Http::fake(['auth.uber.com/*' => Http::response(['access_token' => 't', 'expires_in' => 9999]), 'api.uber.com/*' => Http::sequence()->push('', 503)->push('', 503)->push([
            'display_id' => 'C1463', 'cart' => ['items' => [['title' => 'Tea', 'quantity' => 1, 'price' => ['total_price' => ['amount' => 5000]]]]],
        ])]);

        $this->webhook()->assertStatus(500); // Makes Uber send it again.
        $order = DeliveryOrder::sole();
        $this->assertNull($order->items);

        $this->actingAs($this->cashier)->post("/online-orders/{$order->id}/accept")->assertSessionHas('error');
        $this->assertSame('new', $order->fresh()->status);

        auth()->logout();
        $this->webhook()->assertOk();
        $this->assertSame('50.00', $order->fresh()->total);
    }

    public function test_order_stays_new_when_uber_does_not_take_the_answer(): void
    {
        $this->allow('uber_eats', self::STORE);
        $this->fakeUber(answerStatus: 500);
        $this->webhook();
        $order = DeliveryOrder::sole();

        $this->actingAs($this->cashier)->post("/online-orders/{$order->id}/accept")->assertSessionHas('error');
        $this->post("/online-orders/{$order->id}/reject", ['reason' => 'CAPACITY'])->assertSessionHas('error');

        $this->assertSame('new', $order->fresh()->status);
        $this->assertSame([0, 0], [Sale::count(), KitchenOrder::count()]);
    }

    public function test_order_already_accepted_on_the_uber_tablet_can_still_be_billed(): void
    {
        $this->allow('uber_eats', self::STORE);
        $this->fakeUber(['current_state' => 'ACCEPTED'], answerStatus: 409);
        $this->webhook();

        $this->actingAs($this->cashier)->post('/online-orders/'.DeliveryOrder::sole()->id.'/accept')->assertSessionHas('success');
        $this->assertSame(1, Sale::count());
    }

    public function test_rejecting_tells_uber_the_reason(): void
    {
        $this->allow('uber_eats', self::STORE);
        $this->fakeUber();
        $this->webhook();
        $order = DeliveryOrder::sole();

        $this->actingAs($this->cashier)->post("/online-orders/{$order->id}/reject", ['reason' => 'HACK'])->assertSessionHasErrors('reason');
        $this->post("/online-orders/{$order->id}/reject", ['reason' => 'ITEM_AVAILABILITY'])->assertSessionHas('success');

        Http::assertSent(fn (Request $request) => str_ends_with($request->url(), '/deny_pos_order') && $request['reason']['code'] === 'ITEM_AVAILABILITY');
        $this->assertSame(['rejected', 0], [$order->fresh()->status, Sale::count()]);
    }

    public function test_cancelled_order_leaves_the_kitchen_and_keeps_the_bill_for_a_manager(): void
    {
        $this->allow('uber_eats', self::STORE);
        $this->fakeUber();
        $this->webhook();
        $order = DeliveryOrder::sole();
        $this->actingAs($this->cashier)->post("/online-orders/{$order->id}/accept");
        auth()->logout();

        $this->webhook('orders.cancel')->assertOk();

        $this->assertSame('cancelled', $order->fresh()->status);
        $this->assertSame('served', KitchenOrder::sole()->status);
        $this->assertSame('completed', Sale::sole()->status);
        $this->actingAs($this->cashier)->post("/online-orders/{$order->id}/status", ['status' => 'ready'])->assertSessionHas('error');
        $this->assertSame('cancelled', $order->fresh()->status);
    }

    public function test_pickme_order_is_typed_in_and_goes_to_kitchen_and_sales(): void
    {
        $this->allow('pickme');
        $this->actingAs($this->cashier)->post('/online-orders', $this->manualPayload())->assertSessionHasNoErrors()->assertSessionHas('success');

        $order = DeliveryOrder::sole();
        $this->assertSame(['accepted', '2500.00'], [$order->status, $order->total]);
        $this->assertSame(['2500.00', 'pickme'], [$order->sale->total, $order->sale->order_type]);
        $this->assertCount(2, KitchenOrder::sole()->items);
        Http::assertNothingSent();

        $this->post('/online-orders', $this->manualPayload())->assertSessionHasErrors('display_no');
        $this->post('/online-orders', $this->manualPayload(['platform' => 'uber_eats', 'display_no' => 'X']))->assertSessionHasErrors('platform');
        $this->assertSame(1, Sale::count());
    }

    public function test_prescription_medicine_cannot_be_sold_through_an_online_order(): void
    {
        $this->allow('pickme');
        $this->kottu->update(['requires_prescription' => true]);

        $this->actingAs($this->cashier)->post('/online-orders', $this->manualPayload())->assertSessionHasErrors('items');
        $this->assertSame([0, 0, 0], [DeliveryOrder::count(), Sale::count(), KitchenOrder::count()]);
    }

    public function test_shops_without_permission_and_other_branches_have_no_access(): void
    {
        $this->allow('pickme');
        $this->actingAs($this->cashier)->post('/online-orders', $this->manualPayload());
        $order = DeliveryOrder::sole();

        $stranger = User::factory()->forTenant(Tenant::factory()->create(['subscription_status' => 'active', 'subscription_expires_at' => today()->addMonth()]))->create();
        $this->actingAs($stranger)->get('/online-orders')->assertForbidden();
        $this->post('/online-orders', $this->manualPayload())->assertForbidden();
        $this->post("/online-orders/{$order->id}/status", ['status' => 'ready'])->assertNotFound();
        $this->getJson('/online-orders/count')->assertExactJson(['new' => 0]);

        $otherBranch = Branch::withoutGlobalScopes()->create(['tenant_id' => $this->shop->id, 'name' => 'Kandy', 'code' => 'KDY']);
        $colleague = User::factory()->forTenant($this->shop, 'cashier')->create(['branch_id' => $otherBranch->id]);
        $this->actingAs($colleague)->get('/online-orders')->assertForbidden();
        $this->post("/online-orders/{$order->id}/status", ['status' => 'ready'])->assertNotFound();

        DeliveryConnection::withoutGlobalScopes()->update(['is_allowed' => false]);
        $this->actingAs($this->cashier)->get('/online-orders')->assertForbidden();
        $this->post("/online-orders/{$order->id}/status", ['status' => 'ready'])->assertForbidden();
        $this->assertSame('accepted', $order->fresh()->status);
    }

    public function test_only_super_admin_changes_keys_and_permissions(): void
    {
        $owner = User::factory()->forTenant($this->shop)->create();
        $permission = ['platform' => 'uber_eats', 'branch_id' => $owner->branch_id, 'external_store_id' => self::STORE];
        $keys = ['client_id' => 'app', 'client_secret' => '', 'environment' => 'production', 'is_enabled' => true];

        $this->actingAs($owner)->get('/admin/delivery')->assertForbidden();
        $this->put('/admin/delivery/uber', $keys)->assertForbidden();
        $this->post('/admin/delivery/connections', $permission)->assertForbidden();

        $this->actingAs(User::factory()->create(['is_super_admin' => true]));
        $this->get('/admin/delivery')->assertOk()->assertDontSee('top-secret');
        $this->put('/admin/delivery/uber', $keys)->assertSessionHasNoErrors();
        $this->assertSame('top-secret', DeliveryPlatform::uberEats()->credentials['client_secret']);
        $this->put('/admin/delivery/uber', ['client_id' => 'other-app'] + $keys)->assertSessionHasErrors('client_secret');

        $this->post('/admin/delivery/connections', $permission)->assertSessionHasNoErrors();
        $this->post('/admin/delivery/connections', $permission)->assertSessionHasErrors(['branch_id', 'external_store_id']);
        $connection = DeliveryConnection::sole();
        $this->assertSame($this->shop->id, $connection->tenant_id);
        $this->put("/admin/delivery/connections/{$connection->id}", ['external_store_id' => 'not-an-id'])->assertSessionHasErrors('external_store_id');
        $this->put("/admin/delivery/connections/{$connection->id}", ['is_allowed' => false])->assertSessionHasNoErrors();
        $this->assertSame([false, self::STORE], [$connection->fresh()->is_allowed, $connection->fresh()->external_store_id]);
    }

    public function test_wrong_uber_keys_are_reported(): void
    {
        Http::fake(['auth.uber.com/*' => Http::sequence()->push(['error' => 'invalid_client'], 401)->push(['access_token' => 'ok', 'expires_in' => 3600])]);

        $this->actingAs(User::factory()->create(['is_super_admin' => true]));
        $this->post('/admin/delivery/uber/test')->assertSessionHas('error');
        $this->post('/admin/delivery/uber/test')->assertSessionHas('success');
    }
}
