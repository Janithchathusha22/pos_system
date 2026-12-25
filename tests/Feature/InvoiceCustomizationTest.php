<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InvoiceCustomizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_can_customize_invoice_heading_layout_and_terms(): void
    {
        $tenant = Tenant::factory()->create([
            'name' => 'Macbook Pro Studio',
            'industry' => 'computer',
            'features' => ['computer', 'serials'],
        ]);
        $owner = User::factory()->forTenant($tenant, 'owner')->create();
        $this->actingAs($owner);

        $response = $this->put(route('settings.shop.update'), [
            'name' => 'Macbook Pro Studio',
            'phone' => '0783356601',
            'vat_number' => 'VAT-998877',
            'default_locale' => 'en',
            'vat_rate' => 0,
            'sscl_rate' => 0,
            'service_charge_rate' => 0,
            'prices_include_tax' => true,
            'receipt_width' => 80,
            'receipt_header' => ['en' => 'MACBOOK PRO STUDIO', 'si' => '', 'ta' => ''],
            'receipt_footer' => ['en' => 'Thank you for choosing us!', 'si' => '', 'ta' => ''],
            'features' => ['computer', 'serials'],
            'invoice_settings' => [
                'heading' => 'OFFICIAL HARDWARE & REPAIR INVOICE',
                'subheading' => 'Apple, Gaming PC & Workstation Specialists',
                'address' => 'No. 42, Galle Road, Colombo 03',
                'email' => 'billing@macbookstudio.lk',
                'layout' => 'a4',
                'accent_color' => '#0f172a',
                'terms' => 'Warranty valid only with intact seal and original invoice.',
                'show_logo' => true,
                'show_cashier' => true,
                'show_customer' => true,
                'show_signature' => true,
            ],
        ]);

        $response->assertRedirect();
        $response->assertSessionHasNoErrors();

        $fresh = $tenant->fresh();
        $this->assertSame('OFFICIAL HARDWARE & REPAIR INVOICE', $fresh->invoice_settings['heading']);
        $this->assertSame('a4', $fresh->invoice_settings['layout']);
        $this->assertSame('#0f172a', $fresh->invoice_settings['accent_color']);
        $this->assertTrue($fresh->invoice_settings['show_signature']);
    }

    public function test_invalid_invoice_layout_is_rejected(): void
    {
        $tenant = Tenant::factory()->create();
        $owner = User::factory()->forTenant($tenant, 'owner')->create();
        $this->actingAs($owner);

        $response = $this->put(route('settings.shop.update'), [
            'name' => $tenant->name,
            'default_locale' => 'en',
            'vat_rate' => 0,
            'sscl_rate' => 0,
            'service_charge_rate' => 0,
            'prices_include_tax' => true,
            'receipt_width' => 80,
            'features' => ['pos'],
            'invoice_settings' => [
                'layout' => 'invalid_paper_size',
            ],
        ]);

        $response->assertSessionHasErrors('invoice_settings.layout');
    }

    public function test_dedicated_shop_invoice_customizer_page_saves_header_theme_and_preserves_images(): void
    {
        $tenant = Tenant::factory()->create([
            'name' => 'Apex Mobile & Tech',
            'industry' => 'computer',
            'features' => ['computer', 'serials'],
            'invoice_settings' => [
                'header_image_path' => '/uploads/invoices/existing-banner.png',
                'signature_image_path' => '/uploads/invoices/existing-sig.png',
            ],
        ]);
        $owner = User::factory()->forTenant($tenant, 'owner')->create();

        $this->actingAs($owner)
            ->get('/settings/invoice-customizer')
            ->assertOk();

        $this->actingAs($owner)
            ->put('/settings/invoice-customizer', [
                'receipt_width' => 80,
                'receipt_header' => ['en' => 'APEX MOBILE PRO', 'si' => 'ඇපෙක්ස් මොබයිල්', 'ta' => ''],
                'receipt_footer' => ['en' => 'Thank you for visiting!', 'si' => '', 'ta' => ''],
                'invoice_settings' => [
                    'heading' => 'CUSTOM SHOP INVOICE',
                    'subheading' => 'Official Warranty & Sales',
                    'address' => 'No. 10, Kandy Road',
                    'email' => 'hello@apex.lk',
                    'layout' => 'a4',
                    'template' => 'bold',
                    'header_style' => 'dark',
                    'accent_color' => '#4338ca',
                    'bank_details' => 'Sampath Bank · 1002345678',
                    'terms' => '1 year warranty with bill.',
                    'show_logo' => true,
                    'show_header_image' => true,
                    'show_bank_details' => true,
                    'show_cashier' => true,
                    'show_customer' => true,
                    'show_signature' => true,
                ],
            ])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $fresh = $tenant->fresh();
        $this->assertSame('APEX MOBILE PRO', $fresh->receipt_header['en']);
        $this->assertSame('ඇපෙක්ස් මොබයිල්', $fresh->receipt_header['si']);
        $this->assertSame('CUSTOM SHOP INVOICE', $fresh->invoice_settings['heading']);
        $this->assertSame('bold', $fresh->invoice_settings['template']);
        $this->assertSame('dark', $fresh->invoice_settings['header_style']);
        $this->assertSame('#4338ca', $fresh->invoice_settings['accent_color']);
        $this->assertSame('Sampath Bank · 1002345678', $fresh->invoice_settings['bank_details']);
        $this->assertSame('/uploads/invoices/existing-banner.png', $fresh->invoice_settings['header_image_path']);
        $this->assertSame('/uploads/invoices/existing-sig.png', $fresh->invoice_settings['signature_image_path']);

        // Standalone users (tenant_id = null) must be redirected away from the shop customizer
        $standalone = User::create([
            'tenant_id' => null,
            'name' => 'Solo Photographer',
            'email' => 'solo@photo.lk',
            'password' => 'password123',
            'is_active' => true,
        ]);

        $this->actingAs($standalone)
            ->get('/settings/invoice-customizer')
            ->assertRedirect(route('invoice-studio.index'));
    }
}
