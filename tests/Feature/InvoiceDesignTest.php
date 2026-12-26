<?php

namespace Tests\Feature;

use App\Models\BankAccount;
use App\Models\InvoiceDesign;
use App\Models\InvoiceDesignGrant;
use App\Models\InvoiceDesignOrder;
use App\Models\SmsGateway;
use App\Models\SmsMessage;
use App\Models\StandaloneInvoice;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class InvoiceDesignTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Tenant $shop;

    private User $owner;

    private User $studioUser;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        $this->admin = User::factory()->create(['is_super_admin' => true]);
        $this->shop = Tenant::factory()->create(['logo_path' => '/uploads/my-logo.png', 'subscription_status' => 'active', 'subscription_expires_at' => today()->addMonth()]);
        $this->owner = $this->ownerOf($this->shop);
        $this->studioUser = User::factory()->create(['tenant_id' => null]);
    }

    private function ownerOf(Tenant $tenant): User
    {
        return User::factory()->forTenant($tenant, 'owner')->create();
    }

    /**
     * @return array<string, mixed>
     */
    private function config(array $overrides = []): array
    {
        return [
            ...array_map(fn (array $values) => $values[0], InvoiceDesign::OPTIONS),
            'primary' => '#aa1122', 'text' => '#111111', 'paper' => '#ffffff',
            'pad_top' => 40, 'pad_bottom' => 40, 'pad_side' => 32,
            'logo_watermark' => false, 'footer_band' => true, 'allow_color' => true,
            ...$overrides,
        ];
    }

    private function design(array $overrides = []): InvoiceDesign
    {
        return InvoiceDesign::create(['name' => 'Red Wave', 'price_lkr' => 1500, 'config' => $this->config(), 'is_published' => true, ...$overrides]);
    }

    private function payload(array $overrides = []): array
    {
        return ['name' => 'Red Wave', 'price_lkr' => 1500, 'is_published' => true, 'is_private' => false, 'config' => $this->config(), ...$overrides];
    }

    private function invoicePayload(string $template): array
    {
        return [
            'action' => 'issue', 'profession' => 'general', 'locale' => 'en', 'currency' => 'LKR',
            'issue_date' => now()->toDateString(), 'client_name' => 'Customer', 'heading' => 'INVOICE',
            'template' => $template, 'primary_color' => '#0f172a', 'header_style' => 'solid', 'discount_type' => 'fixed',
            'items' => [['title' => 'Work', 'quantity' => 1, 'unit' => 'job', 'unit_price' => 1000]],
        ];
    }

    public function test_only_super_admin_can_design_and_review(): void
    {
        $design = $this->design();
        $order = InvoiceDesignOrder::create(['invoice_design_id' => $design->id, 'user_id' => $this->owner->id, 'tenant_id' => $this->shop->id, 'amount_lkr' => 1500]);

        foreach ([$this->owner, $this->studioUser] as $user) {
            $this->actingAs($user);
            $this->get('/admin/invoice-designs')->assertForbidden();
            $this->get("/admin/invoice-designs/{$design->id}/edit")->assertForbidden();
            $this->post('/admin/invoice-designs', $this->payload())->assertForbidden();
            $this->post("/admin/invoice-designs/{$design->id}", $this->payload(['price_lkr' => 0]))->assertForbidden();
            $this->post("/admin/design-orders/{$order->id}/approve")->assertForbidden();
            $this->get("/admin/design-orders/{$order->id}/slip")->assertForbidden();
        }

        $this->assertSame('pending', $order->fresh()->status);
        $this->actingAs($this->admin)->get('/admin/invoice-designs')->assertOk();
        $this->get('/admin/invoice-designs/create')->assertOk();
        $this->get("/admin/invoice-designs/{$design->id}/edit")->assertOk();
    }

    public function test_super_admin_creates_and_changes_a_design(): void
    {
        // Browsers send file forms as text, so numbers and yes/no arrive as strings.
        $this->actingAs($this->admin)->post('/admin/invoice-designs', $this->payload([
            'is_published' => '1', 'is_private' => '0', 'config' => $this->config(['pad_top' => '120', 'footer_band' => '0', 'junk' => 'x']),
        ]))->assertSessionHasNoErrors();

        $design = InvoiceDesign::sole();
        $this->assertSame(120, $design->config['pad_top']);
        $this->assertFalse($design->config['footer_band']);
        $this->assertArrayNotHasKey('junk', $design->config);
        $this->assertSame($this->admin->id, $design->created_by);

        $this->post("/admin/invoice-designs/{$design->id}", $this->payload(['name' => 'Blue Wave']))->assertSessionHasNoErrors();
        $this->assertSame('Blue Wave', $design->fresh()->name);
    }

    public function test_unsafe_design_values_are_refused(): void
    {
        $this->actingAs($this->admin)->post('/admin/invoice-designs', $this->payload([
            'config' => $this->config(['primary' => 'red;background:url(x)', 'header' => 'unknown', 'pad_top' => 9000]),
            'background' => UploadedFile::fake()->create('art.svg', 5, 'image/svg+xml'),
        ]))->assertSessionHasErrors(['config.primary', 'config.header', 'config.pad_top', 'background']);

        $this->post('/admin/invoice-designs', $this->payload(['is_private' => true]))->assertSessionHasErrors('assigned_to');
        $this->post('/admin/invoice-designs', $this->payload(['is_private' => true, 'assigned_to' => "user:{$this->owner->id}"]))->assertSessionHasErrors('assigned_to');
        $this->assertSame(0, InvoiceDesign::count());
    }

    public function test_shop_buys_a_design_and_uses_it_with_its_own_logo(): void
    {
        $design = $this->design();
        $template = ['receipt_width' => 80, 'invoice_settings' => ['layout' => 'a4', 'template' => $design->key()]];

        $this->actingAs($this->owner)->get('/invoice-designs')->assertInertia(fn (Assert $page) => $page
            ->component('InvoiceDesigns/Store')->has('mine', 0)->has('forSale', 1)
            ->where('branding.logo_path', '/uploads/my-logo.png'));

        // Not paid yet: cannot be used in any way.
        $this->post("/invoice-designs/{$design->id}/use")->assertNotFound();
        $this->put('/settings/invoice-customizer', $template)->assertSessionHasErrors('invoice_settings.template');
        $this->post("/invoice-designs/{$design->id}/order")->assertSessionHasErrors('reference_no');

        $this->post("/invoice-designs/{$design->id}/order", ['slip' => UploadedFile::fake()->image('slip.png')])->assertSessionHasNoErrors();
        $this->post("/invoice-designs/{$design->id}/order", ['reference_no' => 'again'])->assertSessionHasErrors('reference_no');
        $order = InvoiceDesignOrder::sole();
        $this->assertSame('1500.00', $order->amount_lkr);
        Storage::disk('local')->assertExists($order->slip_path);
        $this->post("/invoice-designs/{$design->id}/use")->assertNotFound();

        $this->actingAs($this->admin)->get("/admin/design-orders/{$order->id}/slip")->assertOk();
        $this->post("/admin/design-orders/{$order->id}/approve")->assertSessionHas('success');
        $this->post("/admin/design-orders/{$order->id}/reject")->assertSessionHas('error');
        $this->assertSame('approved', $order->fresh()->status);

        $this->actingAs($this->owner->fresh())->post("/invoice-designs/{$design->id}/use")->assertSessionHas('success');
        $this->get('/invoice-designs')->assertInertia(fn (Assert $page) => $page
            ->has('mine', 1)->has('forSale', 0)->where('current', $design->key())
            ->where('tenant.logo_path', '/uploads/my-logo.png')
            ->where('tenant.invoice_settings.accent_color', '#aa1122')
            ->where('tenant.invoice_settings.design.primary', '#aa1122'));
        $this->put('/settings/invoice-customizer', $template)->assertSessionHasNoErrors();
        $this->assertArrayNotHasKey('design', $this->shop->fresh()->invoice_settings);

        // The purchase belongs to this shop only.
        $other = $this->ownerOf(Tenant::factory()->create(['subscription_status' => 'active', 'subscription_expires_at' => today()->addMonth()]));
        $this->actingAs($other)->post("/invoice-designs/{$design->id}/use")->assertNotFound();
    }

    public function test_rejected_payment_gives_nothing_and_can_be_sent_again(): void
    {
        $design = $this->design();
        $this->actingAs($this->studioUser)->post("/invoice-designs/{$design->id}/order", ['reference_no' => 'TX1'])->assertSessionHasNoErrors();
        $this->actingAs($this->admin)->post('/admin/design-orders/'.InvoiceDesignOrder::sole()->id.'/reject', ['admin_note' => 'No money received']);

        $this->assertSame(0, InvoiceDesignGrant::count());
        $this->actingAs($this->studioUser)->get('/invoice-designs')->assertInertia(fn (Assert $page) => $page
            ->where('forSale.0.last_order.status', 'rejected')->where('forSale.0.last_order.admin_note', 'No money received'));
        $this->post("/invoice-designs/{$design->id}/order", ['reference_no' => 'TX2'])->assertSessionHasNoErrors();
        $this->assertSame(1, InvoiceDesignOrder::where('status', 'pending')->count());
    }

    public function test_studio_user_keeps_the_design_on_issued_invoices(): void
    {
        $design = $this->design(['price_lkr' => 0]);
        $this->actingAs($this->studioUser);
        $this->post('/invoice-studio/invoices', $this->invoicePayload($design->key()))->assertSessionHasErrors('template');

        $this->post("/invoice-designs/{$design->id}/order")->assertSessionHas('success');
        $this->post("/invoice-designs/{$design->id}/use")->assertSessionHas('success');
        $this->assertSame($design->key(), $this->studioUser->invoiceProfile()->sole()->template);
        $this->assertSame('#aa1122', $this->studioUser->invoiceProfile()->sole()->primary_color);
        $this->post('/invoice-studio/invoices', $this->invoicePayload($design->key()))->assertSessionHasNoErrors();

        $invoice = StandaloneInvoice::sole();
        $design->update(['config' => $this->config(['primary' => '#00ff00']), 'is_published' => false]);
        $this->assertSame('#aa1122', $invoice->branding_snapshot['design']['primary']);

        $this->put("/invoice-studio/invoices/{$invoice->id}", $this->invoicePayload($design->key()))->assertSessionHasNoErrors();
        $this->assertSame('#aa1122', $invoice->fresh()->branding_snapshot['design']['primary']);

        auth()->logout();
        $this->get("/i/{$invoice->public_token}")->assertInertia(fn (Assert $page) => $page->where('branding.design.primary', '#aa1122'));
    }

    public function test_private_design_is_visible_and_usable_only_for_the_chosen_user(): void
    {
        $this->actingAs($this->admin)->post('/admin/invoice-designs', $this->payload([
            'name' => 'Secret Shop Design', 'is_private' => true, 'assigned_to' => "shop:{$this->shop->id}",
        ]))->assertSessionHasNoErrors();
        $design = InvoiceDesign::sole();

        $this->actingAs($this->owner)->get('/invoice-designs')->assertInertia(fn (Assert $page) => $page->has('mine', 1)->has('forSale', 0));
        $this->post("/invoice-designs/{$design->id}/use")->assertSessionHas('success');

        $otherOwner = $this->ownerOf(Tenant::factory()->create(['subscription_status' => 'active', 'subscription_expires_at' => today()->addMonth()]));
        foreach ([$otherOwner, $this->studioUser] as $stranger) {
            $this->flushSession(); // Drops the owner's success message, which names the design.
            $this->actingAs($stranger)->get('/invoice-designs')->assertOk()->assertDontSee('Secret Shop Design');
            $this->post("/invoice-designs/{$design->id}/order", ['reference_no' => 'TX'])->assertNotFound();
            $this->post("/invoice-designs/{$design->id}/use")->assertNotFound();
        }
        $this->get('/invoice-studio/branding')->assertOk()->assertDontSee('Secret Shop Design');
        $this->post('/invoice-studio/invoices', $this->invoicePayload($design->key()))->assertSessionHasErrors('template');
        $this->actingAs($otherOwner)->get('/settings/invoice-customizer')->assertOk()->assertDontSee('Secret Shop Design');

        // Moved to a studio user: the shop loses it, the studio user gets it.
        $this->actingAs($this->admin)->post("/admin/invoice-designs/{$design->id}", $this->payload([
            'name' => 'Secret Shop Design', 'is_private' => true, 'assigned_to' => "user:{$this->studioUser->id}",
        ]))->assertSessionHasNoErrors();
        $this->actingAs($this->owner->fresh())->get('/invoice-designs')->assertDontSee('Secret Shop Design');
        $this->actingAs($this->studioUser)->get('/invoice-designs')->assertInertia(fn (Assert $page) => $page->has('mine', 1));
    }

    public function test_unpublished_design_is_hidden_and_staff_cannot_buy(): void
    {
        $draft = $this->design(['is_published' => false]);
        $this->actingAs($this->owner)->get('/invoice-designs')->assertInertia(fn (Assert $page) => $page->has('forSale', 0));
        $this->post("/invoice-designs/{$draft->id}/order", ['reference_no' => 'TX'])->assertNotFound();

        $cashier = User::factory()->forTenant($this->shop, 'cashier')->create();
        $this->actingAs($cashier)->get('/invoice-designs')->assertForbidden();
        $this->post('/invoice-designs/'.$this->design()->id.'/order', ['reference_no' => 'TX'])->assertForbidden();
    }

    public function test_guests_and_unapproved_shops_cannot_open_the_store(): void
    {
        $this->get('/invoice-designs')->assertRedirect('/login');

        $waiting = $this->ownerOf(Tenant::factory()->create(['subscription_status' => 'pending']));
        $this->actingAs($waiting)->get('/invoice-designs')->assertRedirect();
    }

    public function test_super_admins_get_an_sms_when_a_payment_is_sent(): void
    {
        Http::preventStrayRequests();
        Http::fake(['app.notify.lk/*' => Http::response(['status' => 'success'])]);
        SmsGateway::create(['provider' => 'notify_lk', 'sender_id' => 'ALTRIX', 'credentials' => ['user_id' => '10', 'api_key' => 'key']]);
        $this->admin->update(['phone' => '0711111111']);
        User::factory()->create(['is_super_admin' => true, 'phone' => '0722222222']);

        $this->actingAs($this->owner);
        $this->post('/invoice-designs/'.$this->design(['price_lkr' => 0])->id.'/order');
        $this->assertSame(0, SmsMessage::count());

        $this->post('/invoice-designs/'.$this->design()->id.'/order', ['slip' => UploadedFile::fake()->image('slip.png')])->assertSessionHas('success');
        $sent = SmsMessage::where('kind', 'design_order')->where('status', 'sent')->orderBy('recipient')->get();
        $this->assertSame(['94711111111', '94722222222'], $sent->pluck('recipient')->all());
        $this->assertStringContainsString($this->shop->name, $sent->first()->message);
        $this->assertStringContainsString('LKR 1,500.00', $sent->first()->message);
    }

    public function test_super_admins_get_an_sms_for_a_plan_payment(): void
    {
        Http::preventStrayRequests();
        Http::fake(['app.notify.lk/*' => Http::response(['status' => 'success'])]);
        SmsGateway::create(['provider' => 'notify_lk', 'sender_id' => 'ALTRIX', 'credentials' => ['user_id' => '10', 'api_key' => 'key']]);
        $this->admin->update(['phone' => '0711111111']);

        $this->actingAs($this->studioUser)->post('/invoice-studio/plans/order', ['plan_code' => 'starter_100', 'reference_no' => 'TX', 'note' => ''])->assertSessionHas('success');

        $sms = SmsMessage::where('kind', 'plan_order')->sole();
        $this->assertSame(['94711111111', 'sent'], [$sms->recipient, $sms->status]);
        $this->assertStringContainsString(config('invoice_plans.plans.starter_100.name'), $sms->message);
        $this->assertStringContainsString('LKR '.number_format(config('invoice_plans.plans.starter_100.price_lkr'), 2), $sms->message);
    }

    public function test_payment_is_saved_when_the_sms_fails(): void
    {
        Http::fake(['app.notify.lk/*' => Http::failedConnection()]);
        SmsGateway::create(['provider' => 'notify_lk', 'sender_id' => 'ALTRIX', 'credentials' => ['user_id' => '10', 'api_key' => 'key']]);
        $this->admin->update(['phone' => '0711111111']);

        $this->actingAs($this->owner)->post('/invoice-designs/'.$this->design()->id.'/order', ['reference_no' => 'TX'])->assertSessionHas('success');
        $this->assertSame(1, InvoiceDesignOrder::count());

        $this->actingAs($this->studioUser)->post('/invoice-studio/plans/order', ['plan_code' => 'starter_100', 'reference_no' => 'TX', 'note' => ''])->assertSessionHas('success');
        $this->assertDatabaseCount('invoice_plan_orders', 1);
    }

    public function test_super_admin_changes_publishes_and_unpublishes_the_bank_account(): void
    {
        config(['invoice_plans.bank_payment.account_number' => null]);
        $details = ['bank_name' => 'Test Bank', 'branch' => 'Kandy', 'account_name' => 'Test Owner', 'account_number' => '1000 2000'];
        $sees = fn (bool $available, ?string $number) => $this->actingAs($this->studioUser)->get('/invoice-designs')
            ->assertInertia(fn (Assert $page) => $page->where('bankPayment.available', $available)->where('bankPayment.account_number', $number));

        $this->actingAs($this->owner)->get('/admin/bank-account')->assertForbidden();
        $this->put('/admin/bank-account', $details)->assertForbidden();
        $this->post('/admin/bank-account/publish', ['is_published' => true])->assertForbidden();
        $sees(false, null);

        $this->actingAs($this->admin)->get('/admin/bank-account')->assertOk();
        $this->put('/admin/bank-account', ['account_number' => 'abc'] + $details)->assertSessionHasErrors('account_number');
        $this->put('/admin/bank-account', $details)->assertSessionHasNoErrors();
        $sees(false, null);

        $this->actingAs($this->admin)->post('/admin/bank-account/publish', ['is_published' => true])->assertSessionHas('success');
        $sees(true, '1000 2000');
        $this->get('/invoice-studio/plans')->assertInertia(fn (Assert $page) => $page->where('bankPayment.account_number', '1000 2000'));

        $this->actingAs($this->admin)->put('/admin/bank-account', ['account_number' => '3000'] + $details)->assertSessionHasNoErrors();
        $sees(true, '3000');
        $this->assertSame(1, BankAccount::count());
        $this->assertSame($this->admin->id, BankAccount::sole()->updated_by);

        $this->actingAs($this->admin)->post('/admin/bank-account/publish', ['is_published' => false]);
        $sees(false, null);
        $this->get('/invoice-designs')->assertDontSee('Test Bank');
    }
}
