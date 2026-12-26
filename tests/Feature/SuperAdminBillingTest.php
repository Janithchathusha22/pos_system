<?php

namespace Tests\Feature;

use App\Models\SmsGateway;
use App\Models\SmsMessage;
use App\Models\SubscriptionPayment;
use App\Models\Tenant;
use App\Models\TenantNotice;
use App\Models\User;
use App\Services\Sms\SuperAdminAlert;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SuperAdminBillingTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Tenant $shop;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
        $this->travelTo('2027-01-10 06:00:00');
        $this->admin = User::factory()->create(['is_super_admin' => true]);
        $this->shop = Tenant::factory()->create(['phone' => '077 123 4567', 'monthly_fee' => 2500, 'subscription_status' => 'active']);
        $this->owner = User::factory()->forTenant($this->shop)->create();
    }

    private function platformGateway(): void
    {
        SmsGateway::create(['provider' => 'notify_lk', 'sender_id' => 'ALTRIX', 'credentials' => ['user_id' => '10', 'api_key' => 'platform-key']]);
    }

    private function endsIn(int $days): void
    {
        $this->shop->update(['subscription_expires_at' => today()->addDays($days)]);
    }

    public function test_only_super_admin_can_open_or_use_the_panel(): void
    {
        $this->app['env'] = 'local'; // Shop owners used to get in on local installs.

        $this->actingAs($this->owner)->get('/admin/shops')->assertForbidden();
        $this->get('/admin/sms')->assertForbidden();
        $this->get('/admin/invoice-studio')->assertForbidden();
        $this->app['env'] = 'testing';
        $this->post("/admin/shops/{$this->shop->id}/paid", ['months' => 1, 'amount' => 0, 'expected_end' => null])->assertForbidden();
        $this->assertSame(0, SubscriptionPayment::count());

        $this->actingAs($this->admin)->get('/admin/shops')->assertOk();
        $this->get('/admin/sms')->assertOk();
        $this->get('/dashboard')->assertRedirect(route('admin.shops.index'));
    }

    public function test_super_admin_creates_account_with_thirty_day_subscription(): void
    {
        $this->actingAs($this->admin)->post('/admin/shops', [
            'shop_name' => 'New Shop', 'industry' => 'grocery', 'locale' => 'en', 'phone' => '0771112223',
            'owner_name' => 'Nimal', 'email' => 'nimal@new.lk', 'password' => 'secret-pass-1',
            'monthly_fee' => 3000, 'starts_at' => '2027-01-10',
        ])->assertSessionHasNoErrors();

        $owner = User::where('email', 'nimal@new.lk')->firstOrFail();
        $this->assertSame('2027-02-09', $owner->tenant->subscription_expires_at->toDateString());
        $this->assertAuthenticatedAs($this->admin);
        $this->actingAs($owner)->get('/dashboard')->assertOk();
    }

    public function test_paid_button_reactivates_and_double_click_does_not_add_two_months(): void
    {
        $this->endsIn(-2);
        $this->actingAs($this->owner)->get('/dashboard')->assertRedirect(route('subscription.expired'));

        $payload = ['months' => 1, 'amount' => 2500, 'expected_end' => '2027-01-08'];
        $this->actingAs($this->admin)->post("/admin/shops/{$this->shop->id}/paid", $payload)->assertSessionHasNoErrors();
        $this->post("/admin/shops/{$this->shop->id}/paid", $payload)->assertSessionHasErrors('months');

        $this->assertSame(1, SubscriptionPayment::count());
        $this->assertSame('2027-02-09', $this->shop->fresh()->subscription_expires_at->toDateString());
        $this->actingAs($this->owner->fresh())->get('/dashboard')->assertOk();
    }

    public function test_early_payment_is_added_after_the_current_end_date(): void
    {
        $this->endsIn(5);
        $this->actingAs($this->admin)->post("/admin/shops/{$this->shop->id}/paid", [
            'months' => 1, 'amount' => 2500, 'expected_end' => '2027-01-15',
        ])->assertSessionHasNoErrors();

        $this->assertSame('2027-02-14', $this->shop->fresh()->subscription_expires_at->toDateString());
    }

    public function test_reminders_go_out_once_at_five_days_three_days_and_after_the_end(): void
    {
        $this->platformGateway();
        Http::fake(['app.notify.lk/*' => Http::response(['status' => 'success', 'data' => 'Sent'])]);
        $this->endsIn(6);

        $sentPerDay = [];
        for ($day = 6; $day >= -5; $day--) {
            $before = SmsMessage::count();
            $this->artisan('subscriptions:process')->assertSuccessful();
            $this->artisan('subscriptions:process')->assertSuccessful();
            $sentPerDay[$day] = SmsMessage::count() - $before;
            $this->travel(1)->days();
        }

        $this->assertSame([5 => 1, 3 => 1, -1 => 1], array_filter($sentPerDay));
        $this->assertSame(['5_days', '3_days', 'expired'], SmsMessage::orderBy('id')->pluck('kind')->all());
        $this->assertSame('expired', $this->shop->fresh()->subscription_status);
        Http::assertSent(fn (Request $request) => $request['to'] === '94771234567'
            && $request['api_key'] === 'platform-key'
            && str_contains($request['message'], '5 days left'));
    }

    public function test_failed_reminder_is_retried_at_most_three_times(): void
    {
        $this->platformGateway();
        Http::fake(['app.notify.lk/*' => Http::response(['status' => 'error', 'message' => 'Low balance'])]);
        $this->endsIn(5);

        foreach (range(1, 5) as $ignored) {
            $this->artisan('subscriptions:process');
        }

        $this->assertSame(3, SmsMessage::where('status', 'failed')->where('error', 'Low balance')->count());
    }

    public function test_deactivated_and_unlimited_shops_get_no_reminder(): void
    {
        $this->platformGateway();
        $this->artisan('subscriptions:process');
        $this->endsIn(3);
        $this->shop->update(['subscription_status' => 'suspended']);
        $this->artisan('subscriptions:process');

        $this->assertSame(0, SmsMessage::count());
    }

    public function test_removed_functions_are_blocked_and_owner_cannot_turn_them_back_on(): void
    {
        $this->actingAs($this->admin)->put("/admin/shops/{$this->shop->id}/permissions", [
            'permissions' => ['reports' => 'blocked', 'credit_ledger' => 'blocked', 'loyalty' => 'on'],
        ])->assertSessionHasNoErrors();

        $shop = $this->shop->fresh();
        $this->assertFalse($shop->hasFeature('credit_ledger'));
        $this->assertTrue($shop->hasFeature('loyalty'));
        $this->assertTrue($shop->hasFeature('multi_unit'));

        $owner = $this->owner->fresh();
        $this->actingAs($owner)->get('/reports/daily-sales')->assertRedirect(route('dashboard'));
        $this->getJson('/reports/daily-sales')->assertForbidden();
        $this->get('/pos/customers')->assertOk();

        $this->put('/settings/shop', [
            'name' => 'Shop', 'default_locale' => 'en', 'vat_rate' => 0, 'sscl_rate' => 0, 'service_charge_rate' => 0,
            'receipt_width' => 80, 'features' => ['credit_ledger', 'multi_unit'],
        ])->assertSessionHasNoErrors();
        $this->assertFalse($this->shop->fresh()->hasFeature('credit_ledger'));

        $this->actingAs($this->admin)->put("/admin/shops/{$this->shop->id}/permissions", [
            'permissions' => ['reports' => 'on', 'credit_ledger' => 'on'],
        ]);
        $this->assertTrue($this->shop->fresh()->hasFeature('credit_ledger'));
        $this->actingAs($this->owner->fresh())->get('/reports/daily-sales')->assertOk();
    }

    public function test_warning_is_shown_to_the_shop_and_only_that_shop_can_close_it(): void
    {
        $this->platformGateway();
        Http::fake(['app.notify.lk/*' => Http::response(['status' => 'success'])]);
        $this->actingAs($this->admin)->post("/admin/shops/{$this->shop->id}/warning", ['message' => 'Please pay', 'send_sms' => true])
            ->assertSessionHas('success');
        Http::assertSentCount(1);

        $this->actingAs($this->owner)->get('/dashboard')->assertInertia(fn ($page) => $page->where('notices.0.message', 'Please pay'));

        $notice = TenantNotice::firstOrFail();
        $other = User::factory()->forTenant()->create();
        $this->actingAs($other)->post("/settings/notices/{$notice->id}/dismiss")->assertNotFound();
        $this->actingAs($this->owner)->post("/settings/notices/{$notice->id}/dismiss")->assertRedirect();
        $this->assertNotNull($notice->fresh()->dismissed_at);
    }

    public function test_shop_sends_through_its_own_gateway_and_keys_stay_secret(): void
    {
        $this->platformGateway();
        Http::fake(['app.text.lk/*' => Http::response(['status' => 'success'])]);

        $this->actingAs($this->owner)->put('/settings/sms', ['provider' => 'text_lk', 'sender_id' => 'MyShop', 'api_key' => 'shop-secret'])
            ->assertSessionHasNoErrors();
        // Saving again without a key keeps the old one.
        $this->put('/settings/sms', ['provider' => 'text_lk', 'sender_id' => 'MyShop2'])->assertSessionHasNoErrors();
        $this->post('/settings/sms/send', ['to' => '0712223334', 'message' => 'Hello'])->assertSessionHas('success');

        Http::assertSent(fn (Request $request) => $request->hasHeader('Authorization', 'Bearer shop-secret')
            && $request['recipient'] === '94712223334' && $request['sender_id'] === 'MyShop2');
        $this->assertStringNotContainsString('shop-secret', (string) $this->get('/settings/sms')->getContent());
        $this->assertStringNotContainsString('shop-secret', (string) DB::table('sms_gateways')->where('tenant_id', $this->shop->id)->value('credentials'));

        // Changing provider needs that provider's key; the old key is not reused.
        $this->put('/settings/sms', ['provider' => 'notify_lk', 'user_id' => '1', 'sender_id' => 'X'])->assertSessionHasErrors('api_key');
    }

    public function test_only_super_admin_can_set_a_custom_gateway(): void
    {
        Http::fake(['sms.example.com/*' => Http::response('OK')]);
        $custom = ['provider' => 'custom', 'url' => 'https://sms.example.com/send', 'to_param' => 'phone', 'message_param' => 'text'];

        $this->actingAs($this->owner)->put('/settings/sms', $custom)->assertSessionHasErrors('provider');
        $this->actingAs($this->admin)->put("/admin/shops/{$this->shop->id}/sms-gateway", $custom)->assertSessionHasNoErrors();
        $this->get('/admin/shops')->assertOk();

        $this->actingAs($this->owner)->post('/settings/sms/send', ['to' => '0712223334', 'message' => 'Hi'])->assertSessionHas('success');
        Http::assertSent(fn (Request $request) => $request['phone'] === '94712223334' && $request['text'] === 'Hi');
    }

    public function test_sms_failure_is_reported_without_a_gateway(): void
    {
        $this->actingAs($this->owner)->post('/settings/sms/send', ['to' => '0712223334', 'message' => 'Hi'])->assertSessionHas('error');
        $this->assertSame('failed', SmsMessage::firstOrFail()->status);
    }

    private function signUp(): User
    {
        $this->post('/register', [
            'shop_name' => 'Public Shop', 'industry' => 'grocery', 'locale' => 'en', 'phone' => '0779998887',
            'owner_name' => 'Kamal', 'email' => 'kamal@public.lk', 'password' => 'secret-pass-1', 'password_confirmation' => 'secret-pass-1',
        ])->assertSessionHasNoErrors();

        return User::where('email', 'kamal@public.lk')->firstOrFail();
    }

    public function test_public_sign_up_is_locked_until_super_admin_approves(): void
    {
        $owner = $this->signUp();
        $url = "/admin/shops/{$owner->tenant_id}";

        $this->assertSame('pending', $owner->tenant->subscription_status);
        $this->actingAs($owner)->get('/dashboard')->assertRedirect(route('subscription.expired'));
        $this->getJson('/pos/catalog')->assertStatus(402);
        $this->get('/subscription/expired')->assertOk();
        $this->post("{$url}/approve", [])->assertForbidden();

        // Payment or date changes must not open a shop that was never approved.
        $this->actingAs($this->admin)->post("{$url}/paid", ['months' => 1, 'amount' => 0, 'expected_end' => null])->assertStatus(409);
        $this->put($url, ['extend_days' => 30])->assertStatus(409);

        $approval = ['monthly_fee' => 2000, 'starts_at' => '2027-01-10', 'ends_at' => '2027-02-09'];
        $this->post("{$url}/approve", $approval)->assertSessionHasNoErrors()->assertSessionHas('success');
        $this->post("{$url}/approve", $approval)->assertSessionHas('error');

        $shop = $owner->tenant->fresh();
        $this->assertSame('active', $shop->subscription_status);
        $this->assertSame('2027-02-09', $shop->subscription_expires_at->toDateString());
        $this->actingAs($owner->fresh())->get('/dashboard')->assertOk();
        $this->get('/subscription/expired')->assertRedirect(route('dashboard'));
    }

    public function test_rejected_sign_up_stays_locked_and_active_shop_cannot_be_rejected(): void
    {
        $owner = $this->signUp();
        $this->actingAs($this->admin)->post("/admin/shops/{$owner->tenant_id}/reject")->assertSessionHas('success');
        $this->post("/admin/shops/{$this->shop->id}/reject")->assertSessionHas('error');

        $this->assertSame('active', $this->shop->fresh()->subscription_status);
        $this->actingAs($owner->fresh())->get('/dashboard')->assertRedirect(route('subscription.expired'));
    }

    public function test_public_sign_up_needs_a_mobile_number(): void
    {
        $this->post('/register', ['phone' => '0112345678'])->assertSessionHasErrors('phone');
    }

    public function test_every_active_super_admin_gets_an_sms_for_a_new_sign_up(): void
    {
        $this->platformGateway();
        Http::fake(['app.notify.lk/*' => Http::response(['status' => 'success'])]);
        $this->admin->update(['phone' => '0711111111']);
        User::factory()->create(['is_super_admin' => true, 'phone' => '072 222 2222']);
        User::factory()->create(['is_super_admin' => true, 'phone' => '0733333333', 'is_active' => false]);
        User::factory()->create(['is_super_admin' => true]);
        User::factory()->create(['phone' => '0744444444']);

        $this->signUp();

        $sent = SmsMessage::where('kind', 'signup')->where('status', 'sent')->orderBy('recipient')->get();
        $this->assertSame(['94711111111', '94722222222'], $sent->pluck('recipient')->all());
        $this->assertStringContainsString('Public Shop', $sent->first()->message);
    }

    public function test_sign_up_works_when_the_alert_fails_and_alerts_are_limited(): void
    {
        $this->platformGateway();
        $this->admin->update(['phone' => '0711111111']);
        Http::fake(['app.notify.lk/*' => Http::failedConnection()]);
        $owner = $this->signUp();
        $this->assertSame('failed', SmsMessage::firstOrFail()->status);

        foreach (range(1, 15) as $ignored) {
            app(SuperAdminAlert::class)->signUp($owner->tenant);
        }
        $this->assertSame(SuperAdminAlert::MAX_SIGN_UPS_PER_HOUR, SmsMessage::count());
    }

    public function test_super_admin_manages_other_super_admins(): void
    {
        $new = ['name' => 'Second', 'email' => 'Second@Pos.lk', 'phone' => '0712223334', 'password' => 'long-password-1'];
        $this->actingAs($this->owner)->post('/admin/admins', $new)->assertForbidden();
        $this->actingAs($this->admin)->post('/admin/admins', $new)->assertSessionHasNoErrors();

        $second = User::where('email', 'second@pos.lk')->firstOrFail();
        $this->assertTrue($second->isSuperAdmin());
        $this->actingAs($second)->get('/admin/admins')->assertOk();

        // Nobody can lock themselves out, and shop users cannot be edited here.
        $self = ['name' => 'Second', 'email' => 'second@pos.lk', 'is_active' => false];
        $this->put("/admin/admins/{$second->id}", $self)->assertSessionHasErrors('is_active');
        $this->put("/admin/admins/{$this->owner->id}", $self)->assertNotFound();

        $this->actingAs($this->admin)->put("/admin/admins/{$second->id}", $self)->assertSessionHasNoErrors();
        $this->actingAs($second->fresh())->get('/admin/shops')->assertForbidden();
        $this->assertTrue(password_verify('long-password-1', $second->fresh()->password));
    }
}
