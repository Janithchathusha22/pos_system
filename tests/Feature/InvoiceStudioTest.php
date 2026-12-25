<?php

namespace Tests\Feature;

use App\Models\InvoicePlanOrder;
use App\Models\InvoiceSubscription;
use App\Models\StandaloneInvoice;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class InvoiceStudioTest extends TestCase
{
    use RefreshDatabase;

    private function invoicePayload(array $overrides = []): array
    {
        return array_merge([
            'action' => 'issue',
            'profession' => 'photography',
            'locale' => 'en',
            'currency' => 'LKR',
            'issue_date' => now()->toDateString(),
            'due_date' => now()->addDays(7)->toDateString(),
            'event_date' => now()->addDays(14)->toDateString(),
            'event_venue' => 'Cinnamon Grand Colombo',
            'client_name' => 'Nethmi & Kasun',
            'client_phone' => '0771234567',
            'heading' => 'PHOTOGRAPHY INVOICE',
            'template' => 'studio',
            'primary_color' => '#0f172a',
            'header_style' => 'solid',
            'discount_type' => 'fixed',
            'discount_value' => 5000,
            'tax_rate' => 0,
            'advance_paid' => 25000,
            'notes' => 'Deliver within 30 days',
            'terms' => '50% advance non-refundable',
            'items' => [
                ['title' => 'Full Day Wedding Coverage', 'description' => '2 photographers', 'quantity' => 1, 'unit' => 'pkg', 'unit_price' => 65000],
                ['title' => 'Story Album 12x30', 'description' => '40 pages', 'quantity' => 1, 'unit' => 'pcs', 'unit_price' => 35000],
            ],
        ], $overrides);
    }

    public function test_standalone_user_registers_without_shop_and_is_isolated_from_pos(): void
    {
        $response = $this->post('/invoice-studio/register', [
            'name' => 'Kamal Photo',
            'business_name' => 'Kamal Photography Studio',
            'profession' => 'photography',
            'phone' => '0775551234',
            'email' => 'kamal@photo.lk',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);

        $response->assertRedirect(route('invoice-studio.index'));

        $user = User::where('email', 'kamal@photo.lk')->firstOrFail();
        $this->assertNull($user->tenant_id);
        $this->assertNotNull($user->invoiceProfile);
        $this->assertSame('free', $user->invoiceSubscription->plan_code);
        $this->assertSame(3, $user->invoiceSubscription->invoice_limit);

        // Standalone users MUST be blocked/redirected away from POS shop routes
        $this->actingAs($user);
        $this->get('/dashboard')->assertRedirect(route('invoice-studio.index'));
        $this->get('/pos')->assertRedirect(route('invoice-studio.index'));
        $this->get('/settings/shop')->assertRedirect(route('invoice-studio.index'));
        $this->getJson('/dashboard')->assertStatus(403);
    }

    public function test_free_user_gets_unlimited_drafts_and_exactly_three_issued_invoices_even_after_delete(): void
    {
        $user = User::create([
            'tenant_id' => null,
            'name' => 'Freelancer',
            'email' => 'free@studio.lk',
            'password' => 'password123',
            'is_active' => true,
        ]);
        $this->actingAs($user);

        // Drafts do NOT consume credits
        $this->post('/invoice-studio/invoices', $this->invoicePayload(['action' => 'draft']))->assertRedirect();
        $this->post('/invoice-studio/invoices', $this->invoicePayload(['action' => 'draft']))->assertRedirect();
        $this->assertSame(0, $user->invoiceSubscription()->first()->invoices_used);

        // Issue 3 official invoices
        for ($i = 1; $i <= 3; $i++) {
            $this->post('/invoice-studio/invoices', $this->invoicePayload(['client_name' => "Client {$i}"]))
                ->assertRedirect()
                ->assertSessionHasNoErrors();
        }

        $sub = $user->invoiceSubscription()->first();
        $this->assertSame(3, $sub->invoices_used);
        $this->assertSame(3, $sub->lifetime_invoices_issued);

        // Delete one issued invoice — credit MUST NOT be restored
        $first = StandaloneInvoice::where('user_id', $user->id)->where('status', '!=', 'draft')->firstOrFail();
        $this->delete("/invoice-studio/invoices/{$first->id}")->assertRedirect();

        // 4th issued invoice MUST be blocked
        $this->post('/invoice-studio/invoices', $this->invoicePayload(['client_name' => 'Blocked Client']))
            ->assertSessionHasErrors('quota');
    }

    public function test_public_client_link_works_for_issued_and_404_for_drafts(): void
    {
        $user = User::create([
            'tenant_id' => null,
            'name' => 'Designer',
            'email' => 'design@studio.lk',
            'password' => 'password123',
            'is_active' => true,
        ]);
        $this->actingAs($user);

        $this->post('/invoice-studio/invoices', $this->invoicePayload(['action' => 'draft']));
        $draft = StandaloneInvoice::where('user_id', $user->id)->where('status', 'draft')->firstOrFail();

        $this->post('/invoice-studio/invoices', $this->invoicePayload(['action' => 'issue']));
        $issued = StandaloneInvoice::where('user_id', $user->id)->where('status', '!=', 'draft')->firstOrFail();

        $this->assertEquals(95000.00, (float) $issued->total);
        $this->assertEquals(70000.00, (float) $issued->balance_due);
        $this->assertSame('partial', $issued->status);

        auth()->logout();
        $this->get("/i/{$draft->public_token}")->assertNotFound();
        $this->get("/i/{$issued->public_token}")->assertOk();
    }

    public function test_plan_order_and_super_admin_approval_activates_30_day_plan(): void
    {
        $user = User::create([
            'tenant_id' => null,
            'name' => 'Studio Owner',
            'email' => 'paid@studio.lk',
            'password' => 'password123',
            'is_active' => true,
        ]);
        $this->actingAs($user);

        // Exhaust free 3
        for ($i = 1; $i <= 3; $i++) {
            $this->post('/invoice-studio/invoices', $this->invoicePayload());
        }
        $this->post('/invoice-studio/invoices', $this->invoicePayload())->assertSessionHasErrors('quota');

        // Submit Starter 100 (Rs. 500) order with slip image
        $slip = UploadedFile::fake()->image('slip.png', 300, 300);
        $this->post('/invoice-studio/plans/order', [
            'plan_code' => 'starter_100',
            'reference_no' => 'TXN-500-01',
            'note' => 'Commercial bank transfer',
            'slip' => $slip,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $order = InvoicePlanOrder::where('user_id', $user->id)->firstOrFail();
        $this->assertSame('pending', $order->status);
        $this->assertEquals(500.00, (float) $order->amount_lkr);

        // Non-admin cannot approve
        $this->post("/admin/invoice-studio/orders/{$order->id}/approve")->assertForbidden();

        // Super-Admin approves order
        $admin = User::factory()->create(['is_super_admin' => true, 'tenant_id' => null]);
        $this->actingAs($admin);
        $this->get('/admin/invoice-studio')->assertOk();
        $this->post("/admin/invoice-studio/orders/{$order->id}/approve")->assertRedirect()->assertSessionHasNoErrors();

        $order->refresh();
        $this->assertSame('approved', $order->status);

        $sub = InvoiceSubscription::where('user_id', $user->id)->firstOrFail();
        $this->assertSame('starter_100', $sub->plan_code);
        $this->assertSame(100, $sub->invoice_limit);
        $this->assertSame(0, $sub->invoices_used);
        $this->assertNotNull($sub->expires_at);

        // User can now issue again
        $this->actingAs($user);
        $this->post('/invoice-studio/invoices', $this->invoicePayload())->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(1, $sub->fresh()->invoices_used);

        if ($order->slip_path && is_file(public_path(ltrim($order->slip_path, '/')))) {
            unlink(public_path(ltrim($order->slip_path, '/')));
        }
    }

    public function test_expired_30_day_plan_blocks_issue_but_allows_viewing_past_invoices(): void
    {
        $user = User::create([
            'tenant_id' => null,
            'name' => 'Expired User',
            'email' => 'expired@studio.lk',
            'password' => 'password123',
            'is_active' => true,
        ]);
        $this->actingAs($user);

        $this->post('/invoice-studio/invoices', $this->invoicePayload());
        $issued = StandaloneInvoice::where('user_id', $user->id)->firstOrFail();

        $user->invoiceSubscription()->update([
            'plan_code' => 'starter_100',
            'invoice_limit' => 100,
            'expires_at' => now()->subDay(),
        ]);

        // Blocked from issuing new invoice
        $this->post('/invoice-studio/invoices', $this->invoicePayload())->assertSessionHasErrors('quota');

        // Still allowed to view past issued invoice
        $this->get("/invoice-studio/invoices/{$issued->id}")->assertOk();
    }

    public function test_super_admin_manual_controls_and_shop_owner_unlimited_plus_image_upload(): void
    {
        $tenant = Tenant::factory()->create([
            'name' => 'Pro Tech Shop',
            'subscription_status' => 'active',
            'subscription_expires_at' => now()->addDays(20),
        ]);
        $owner = User::factory()->forTenant($tenant, 'owner')->create();
        $this->actingAs($owner);

        // Active POS shop owner gets unlimited Invoice Studio invoices
        for ($i = 1; $i <= 4; $i++) {
            $this->post('/invoice-studio/invoices', $this->invoicePayload())->assertRedirect()->assertSessionHasNoErrors();
        }

        // Shop owner can upload header banner & signature image in Shop Settings
        $header = UploadedFile::fake()->image('banner.png', 600, 180);
        $sig = UploadedFile::fake()->image('sig.png', 200, 80);
        $this->post('/settings/shop/invoice-image', ['type' => 'header', 'image' => $header])->assertRedirect()->assertSessionHasNoErrors();
        $this->post('/settings/shop/invoice-image', ['type' => 'signature', 'image' => $sig])->assertRedirect()->assertSessionHasNoErrors();

        $inv = $tenant->fresh()->invoice_settings;
        $this->assertNotEmpty($inv['header_image_path']);
        $this->assertNotEmpty($inv['signature_image_path']);

        // Updating text settings preserves uploaded image paths
        $this->put('/settings/shop', [
            'name' => 'Pro Tech Shop',
            'default_locale' => 'en',
            'vat_rate' => 0,
            'sscl_rate' => 0,
            'service_charge_rate' => 0,
            'prices_include_tax' => true,
            'receipt_width' => 80,
            'features' => ['computer'],
            'invoice_settings' => [
                'heading' => 'CUSTOM TECH INVOICE',
                'layout' => 'a4',
                'template' => 'studio',
                'header_style' => 'dark',
                'accent_color' => '#4338ca',
                'bank_details' => 'HNB Bank 123456',
            ],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $invAfter = $tenant->fresh()->invoice_settings;
        $this->assertSame($inv['header_image_path'], $invAfter['header_image_path']);
        $this->assertSame($inv['signature_image_path'], $invAfter['signature_image_path']);
        $this->assertSame('studio', $invAfter['template']);

        // Clean up uploaded test files
        foreach ([$inv['header_image_path'], $inv['signature_image_path']] as $rel) {
            $full = public_path(ltrim($rel, '/'));
            if (is_file($full)) {
                unlink($full);
            }
        }
    }
}
