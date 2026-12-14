<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Product;
use App\Models\User;
use App\Services\Inventory\StockService;
use App\Services\Pos\CheckoutService;
use App\Services\Pos\SaleVoidService;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PriorityThreePosTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_landing_page_renders_for_guests(): void
    {
        $this->get('/')->assertOk();
    }

    public function test_audit_trail_records_price_changes_stock_adjustments_discounts_and_voids(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Security Shop',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'audit@altrix.test',
            'password' => 'password',
        ]);

        $cashier = User::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'name' => 'Cashier User',
            'email' => 'cashier-audit@altrix.test',
            'password' => 'password',
        ]);
        $cashier->assignRole('cashier');

        $this->actingAs($owner);

        $item = Product::create([
            'name' => ['en' => 'Gaming Headset'],
            'sku' => 'HS-01',
            'type' => 'standard',
            'base_unit' => 'pcs',
            'cost_price' => 5000,
            'sell_price' => 8000,
        ]);

        // 1. Price change audit log
        $this->put("/inventory/products/{$item->id}", [
            'name' => ['en' => 'Gaming Headset'],
            'sku' => 'HS-01',
            'type' => 'standard',
            'base_unit' => 'pcs',
            'cost_price' => 5000,
            'sell_price' => 9500,
        ])->assertRedirect();

        $this->assertTrue(AuditLog::where('action', 'product.price_changed')->exists());

        // 2. Stock adjustment audit log
        $this->post('/inventory/stock/adjust', [
            'product_id' => $item->id,
            'quantity' => 10,
            'note' => 'Stock count audit',
        ])->assertRedirect();

        $this->assertTrue(AuditLog::where('action', 'stock.adjusted')->exists());

        // 3. Discount & Void audit logs
        $sale = app(CheckoutService::class)->checkout($owner, [
            'idempotency_key' => (string) Str::uuid(),
            'discount' => 500,
            'items' => [['product_id' => $item->id, 'quantity' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 9000]],
        ]);
        $this->assertTrue(AuditLog::where('action', 'sale.discount_granted')->exists());

        app(SaleVoidService::class)->void($sale, $owner, '1234', 'Wrong customer');
        $this->assertTrue(AuditLog::where('action', 'sale.voided')->exists());

        // Owner can view & export audit trail
        $this->get('/settings/audit-log')->assertOk();
        $csv = $this->get('/settings/audit-log?export=csv');
        $csv->assertOk();
        $this->assertStringContainsString('Wrong customer', $csv->streamedContent());

        // Cashier is blocked from Owner Audit Trail & Backup
        $this->actingAs($cashier);
        $this->get('/settings/audit-log')->assertForbidden();
        $this->get('/settings/backup')->assertForbidden();
    }

    public function test_owner_can_download_tenant_scoped_json_backup(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Backup Shop',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'backup@altrix.test',
            'password' => 'password',
        ]);
        $this->actingAs($owner);

        $product = Product::create([
            'name' => ['en' => 'Backup Test SSD'],
            'sku' => 'SSD-BK',
            'type' => 'standard',
            'base_unit' => 'pcs',
            'cost_price' => 10000,
            'sell_price' => 12500,
        ]);
        app(StockService::class)->adjust($owner->branch_id, $product, null, 5, 'ADJUST', ['note' => 'Init']);

        $response = $this->get('/settings/backup?format=json');
        $response->assertOk();
        $this->assertStringContainsString('application/json', (string) $response->headers->get('Content-Type'));

        $json = json_decode($response->streamedContent(), true);
        $this->assertSame('ALTRIX POS', $json['meta']['app']);
        $this->assertSame('Altrix Backup Shop', $json['meta']['shop_name']);
        $this->assertCount(1, $json['products']);
        $this->assertTrue(AuditLog::where('action', 'backup.downloaded')->exists());
    }
}
