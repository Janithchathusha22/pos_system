<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\BranchTransfer;
use App\Models\Cheque;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Product;
use App\Models\ShippingJob;
use App\Models\StockLevel;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Tests\TestCase;

class ConnectedBranchesAndPosAccModulesTest extends TestCase
{
    use RefreshDatabase;

    public function test_connected_branches_hub_stock_transfer_and_cross_branch_catalog(): void
    {
        $tenant = Tenant::factory()->create(['name' => 'Island Retail Network', 'industry' => 'supermarket']);
        $owner = User::factory()->forTenant($tenant, 'owner')->create();
        $branchColombo = $owner->branch;

        $branchKandy = Branch::create([
            'tenant_id' => $tenant->id,
            'name' => 'Kandy Branch',
            'code' => 'KDY',
            'address' => 'Peradeniya Rd, Kandy',
            'phone' => '0812223344',
        ]);

        $product = Product::factory()->create([
            'tenant_id' => $tenant->id,
            'name' => ['en' => 'Basmati Rice 5kg'],
            'cost_price' => 2000,
            'sell_price' => 2600,
            'track_stock' => true,
        ]);

        app(StockService::class)->adjust($branchColombo->id, $product, null, 30, 'ADJUST', ['note' => 'Opening']);

        $this->actingAs($owner);

        // 1. Network Hub loads cleanly
        $this->get('/branches/network')->assertOk();

        // 2. Dispatch 10 units Colombo -> Kandy (In Transit)
        $this->post('/inventory/transfers', [
            'from_branch_id' => $branchColombo->id,
            'to_branch_id' => $branchKandy->id,
            'instant_receive' => false,
            'notes' => 'Morning van dispatch',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 10],
            ],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $transfer = BranchTransfer::where('tenant_id', $tenant->id)->firstOrFail();
        $this->assertSame('in_transit', $transfer->status);
        $this->assertEquals(20.0, (float) StockLevel::where('branch_id', $branchColombo->id)->where('product_id', $product->id)->value('quantity'));
        $this->assertEquals(0.0, (float) (StockLevel::where('branch_id', $branchKandy->id)->where('product_id', $product->id)->value('quantity') ?? 0));

        // 3. Receive at Kandy branch
        $this->post("/inventory/transfers/{$transfer->id}/receive")->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame('received', $transfer->fresh()->status);
        $this->assertEquals(10.0, (float) StockLevel::where('branch_id', $branchKandy->id)->where('product_id', $product->id)->value('quantity'));

        // 4. POS Catalog at Colombo shows Kandy connected branch stock!
        $catalogRes = $this->getJson('/pos/catalog')->assertOk()->json();
        $catProd = collect($catalogRes['products'])->firstWhere('id', $product->id);
        $this->assertNotEmpty($catProd['other_branches_stock']);
        $this->assertSame('KDY', $catProd['other_branches_stock'][0]['code']);
        $this->assertEquals(10.0, (float) $catProd['other_branches_stock'][0]['qty']);

        // 5. Consolidated All-Branches Daily Sales Report works
        $this->get('/reports/daily-sales?branch=all')->assertOk();
    }

    public function test_pos_cheque_payment_creates_pdc_and_bounce_reverses_customer_balance(): void
    {
        $tenant = Tenant::factory()->create(['vat_rate' => 0]);
        $owner = User::factory()->forTenant($tenant, 'owner')->create(['locale' => 'en']);
        $customer = Customer::create([
            'tenant_id' => $tenant->id,
            'name' => 'Rohan Traders',
            'phone' => '0771112233',
            'credit_limit' => 200000,
            'balance' => 0,
        ]);
        $product = Product::factory()->create([
            'tenant_id' => $tenant->id,
            'sell_price' => 15000,
            'track_stock' => false,
        ]);

        $this->actingAs($owner);

        // Pay POS Sale by Post-Dated Cheque
        $saleRes = $this->postJson('/pos/sales', [
            'idempotency_key' => (string) Str::uuid(),
            'customer_id' => $customer->id,
            'sales_rep_id' => $owner->id,
            'locale' => 'en',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1],
            ],
            'payments' => [
                [
                    'method' => 'cheque',
                    'amount' => 15000,
                    'cheque_no' => '889900',
                    'bank_name' => 'Sampath Bank',
                    'cheque_date' => now()->addDays(14)->toDateString(),
                ],
            ],
        ])->assertCreated();

        $cheque = Cheque::where('tenant_id', $tenant->id)->where('cheque_no', '889900')->firstOrFail();
        $this->assertSame('pending', $cheque->status);
        $this->assertSame('received', $cheque->direction);
        $this->assertEquals(15000.00, (float) $cheque->amount);

        // Mark Cheque Bounced -> automatically debits customer balance!
        $this->patch("/finance/cheques/{$cheque->id}/status", [
            'status' => 'bounced',
            'bounced_reason' => 'Insufficient funds',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertSame('bounced', $cheque->fresh()->status);
        $this->assertEquals(15000.00, (float) $customer->fresh()->balance);

        // Unified Dues page shows receivable
        $this->get('/finance/dues')->assertOk();
    }

    public function test_manufacturing_bom_manual_build_and_pos_auto_build(): void
    {
        $tenant = Tenant::factory()->create(['vat_rate' => 0]);
        $owner = User::factory()->forTenant($tenant, 'owner')->create(['locale' => 'en']);
        $branchId = $owner->branch_id;

        $bulkSugar = Product::factory()->create([
            'tenant_id' => $tenant->id,
            'name' => ['en' => 'Bulk Sugar (kg)'],
            'base_unit' => 'kg',
            'cost_price' => 240,
            'sell_price' => 280,
            'track_stock' => true,
        ]);

        $packBag = Product::factory()->create([
            'tenant_id' => $tenant->id,
            'name' => ['en' => 'Printed Poly Bag'],
            'base_unit' => 'pcs',
            'cost_price' => 15,
            'sell_price' => 25,
            'track_stock' => true,
        ]);

        $sugar1kgPack = Product::factory()->create([
            'tenant_id' => $tenant->id,
            'name' => ['en' => 'Repacked Sugar 1kg'],
            'base_unit' => 'pcs',
            'cost_price' => 0,
            'sell_price' => 320,
            'track_stock' => true,
        ]);

        app(StockService::class)->adjust($branchId, $bulkSugar, null, 50, 'ADJUST');
        app(StockService::class)->adjust($branchId, $packBag, null, 50, 'ADJUST');

        $this->actingAs($owner);

        // 1. Save BOM with Auto-Build enabled
        $this->post('/manufacturing/bom', [
            'product_id' => $sugar1kgPack->id,
            'overhead_cost' => 10,
            'auto_build' => true,
            'ingredients' => [
                ['ingredient_id' => $bulkSugar->id, 'quantity' => 1],
                ['ingredient_id' => $packBag->id, 'quantity' => 1],
            ],
        ])->assertRedirect()->assertSessionHasNoErrors();

        // 2. Manual Build of 5 packs
        $this->post('/manufacturing/build', [
            'product_id' => $sugar1kgPack->id,
            'quantity' => 5,
            'overhead_cost' => 10,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertEquals(5.0, (float) StockLevel::where('branch_id', $branchId)->where('product_id', $sugar1kgPack->id)->value('quantity'));
        $this->assertEquals(45.0, (float) StockLevel::where('branch_id', $branchId)->where('product_id', $bulkSugar->id)->value('quantity'));

        // 3. Sell 8 packs at POS -> 5 in stock + 3 auto-built on the fly!
        $this->postJson('/pos/sales', [
            'idempotency_key' => (string) Str::uuid(),
            'locale' => 'en',
            'items' => [
                ['product_id' => $sugar1kgPack->id, 'quantity' => 8],
            ],
            'payments' => [
                ['method' => 'cash', 'amount' => 2560],
            ],
        ])->assertCreated();

        $this->assertEquals(0.0, (float) StockLevel::where('branch_id', $branchId)->where('product_id', $sugar1kgPack->id)->value('quantity'));
        $this->assertEquals(42.0, (float) StockLevel::where('branch_id', $branchId)->where('product_id', $bulkSugar->id)->value('quantity'));
    }

    public function test_shipping_job_expense_sync_grn_free_qty_reorder_and_backup_restore(): void
    {
        $tenant = Tenant::factory()->create();
        $owner = User::factory()->forTenant($tenant, 'owner')->create();
        $supplier = Supplier::create(['tenant_id' => $tenant->id, 'name' => 'Colombo Distributors', 'credit_days' => 30]);
        $product = Product::factory()->create([
            'tenant_id' => $tenant->id,
            'name' => ['en' => 'USB-C Fast Cable'],
            'cost_price' => 500,
            'sell_price' => 900,
            'reorder_level' => 15,
            'track_stock' => true,
        ]);

        $this->actingAs($owner);

        // 1. Reorder Planner shows low stock item
        $this->get('/inventory/reorder')->assertOk();

        // 2. GRN with Paid Qty (10) + Free Bonus Qty (2) + Vendor Discount (500) + New Sell Price (1100)
        $this->post('/inventory/grns', [
            'supplier_id' => $supplier->id,
            'supplier_invoice' => 'VND-1001',
            'discount' => 500,
            'paid_amount' => 2000,
            'items' => [
                [
                    'product_id' => $product->id,
                    'quantity' => 10,
                    'free_bonus_qty' => 2,
                    'cost_price' => 500,
                    'new_sell_price' => 1100,
                ],
            ],
        ])->assertRedirect()->assertSessionHasNoErrors();

        // Stock must be 10 + 2 = 12, sell_price updated to 1100, supplier due = (5000 - 500) - 2000 = 2500
        $this->assertEquals(12.0, (float) StockLevel::where('branch_id', $owner->branch_id)->where('product_id', $product->id)->value('quantity'));
        $this->assertEquals(1100.00, (float) $product->fresh()->sell_price);
        $this->assertEquals(2500.00, (float) $supplier->fresh()->balance_due);

        // 3. Shipping Job Form + Add Shipping Expense synced to Expenses Cashbook
        $this->post('/shipping', [
            'recipient_name' => 'Amila Silva',
            'recipient_phone' => '0712345678',
            'delivery_address' => 'No. 88, Negombo Rd, Wattala',
            'courier_service' => 'Domex',
            'cod_amount' => 3500,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $job = ShippingJob::where('tenant_id', $tenant->id)->firstOrFail();
        $this->post("/shipping/{$job->id}/expense", [
            'amount' => 450,
            'payment_method' => 'cash',
            'note' => 'Courier charge',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertEquals(450.00, (float) $job->fresh()->shipping_expense);
        $this->assertTrue(Expense::where('tenant_id', $tenant->id)->where('amount', 450)->exists());

        // 4. Safe JSON Database Backup Restore
        $backupPayload = json_encode([
            'meta' => ['app' => 'ALTRIX POS'],
            'categories' => [['id' => 99, 'name' => ['en' => 'Restored Category']]],
            'suppliers' => [['name' => 'Restored Vendor', 'credit_days' => 14]],
            'customers' => [['name' => 'Restored Buyer', 'phone' => '0769998887']],
            'products' => [[
                'category_id' => 99,
                'name' => ['en' => 'Restored Wireless Mouse'],
                'sku' => 'RST-MOUSE-01',
                'cost_price' => 1200,
                'sell_price' => 1950,
            ]],
        ]);
        $file = UploadedFile::fake()->createWithContent('backup.json', $backupPayload);
        $this->post('/settings/backup/restore', ['backup_file' => $file])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertTrue(Product::where('tenant_id', $tenant->id)->where('sku', 'RST-MOUSE-01')->exists());
        $this->assertTrue(Customer::where('tenant_id', $tenant->id)->where('name', 'Restored Buyer')->exists());
    }
}
