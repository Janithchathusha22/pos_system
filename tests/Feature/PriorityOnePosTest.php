<?php

namespace Tests\Feature;

use App\Models\CashShift;
use App\Models\Customer;
use App\Models\PcBuildQuote;
use App\Models\Product;
use App\Models\RepairJob;
use App\Models\SaleReturn;
use App\Models\SerialNumber;
use App\Models\StockLevel;
use App\Models\Supplier;
use App\Services\Inventory\StockService;
use App\Services\Pos\CheckoutService;
use App\Services\Pos\SaleReturnService;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PriorityOnePosTest extends TestCase
{
    use RefreshDatabase;

    public function test_pos_checkout_auto_links_pc_quote_and_repair_job_only_on_payment(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Tech',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'p1@altrix.test',
            'password' => 'password',
        ]);
        $this->actingAs($owner);

        $service = Product::create([
            'name' => ['en' => 'Tech Service Labour'],
            'sku' => 'SRV-1',
            'type' => 'service',
            'base_unit' => 'pcs',
            'cost_price' => 0,
            'sell_price' => 5000,
            'track_stock' => false,
        ]);

        $quote = PcBuildQuote::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'user_id' => $owner->id,
            'quote_no' => 'QTN-261215-0001',
            'build_title' => 'Office Rig',
            'items' => [],
            'subtotal' => 5000,
            'total' => 5000,
            'status' => 'sent',
        ]);

        $repair = RepairJob::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'user_id' => $owner->id,
            'job_no' => 'JOB-261215-0001',
            'customer_name' => 'Kamal',
            'device_type' => 'Laptop',
            'device_brand_model' => 'HP ProBook',
            'reported_issue' => 'No power',
            'status' => 'ready',
            'final_cost' => 5000,
        ]);

        $sale = app(CheckoutService::class)->checkout($owner, [
            'idempotency_key' => (string) Str::uuid(),
            'pc_build_quote_id' => $quote->id,
            'repair_job_id' => $repair->id,
            'items' => [['product_id' => $service->id, 'quantity' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 5000]],
        ]);

        $quote->refresh();
        $repair->refresh();

        $this->assertSame('converted', $quote->status);
        $this->assertSame($sale->id, $quote->converted_sale_id);
        $this->assertSame('collected', $repair->status);
        $this->assertSame($sale->id, $repair->sale_id);
    }

    public function test_computer_grn_syncs_paid_amount_and_supplier_balance_due(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Tech',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'grn@altrix.test',
            'password' => 'password',
        ]);
        $this->actingAs($owner);

        $supplier = Supplier::create([
            'name' => 'Nanotek',
            'credit_days' => 30,
            'balance_due' => 0,
        ]);

        $ssd = Product::create([
            'name' => ['en' => 'Kingston 1TB NVMe'],
            'sku' => 'SSD-1T',
            'type' => 'serial',
            'base_unit' => 'pcs',
            'cost_price' => 20000,
            'sell_price' => 24500,
        ]);

        $grn = app(StockService::class)->receiveGrn([
            'branch_id' => $owner->branch_id,
            'supplier_id' => $supplier->id,
            'paid_amount' => 15000,
            'items' => [[
                'product_id' => $ssd->id,
                'quantity' => 0,
                'cost_price' => 20000,
                'serials' => ['NVME-001', 'NVME-002'],
            ]],
        ], $owner);

        $supplier->refresh();
        $this->assertEquals(40000.0, (float) $grn->total);
        $this->assertEquals(15000.0, (float) $grn->paid_amount);
        $this->assertSame('partial', $grn->payment_status);
        $this->assertEquals(25000.0, (float) $supplier->balance_due);
    }

    public function test_partial_sales_return_restores_specific_serial_and_shift_cash_out(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Tech',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'ret@altrix.test',
            'password' => 'password',
        ]);
        $this->actingAs($owner);

        $shift = CashShift::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'user_id' => $owner->id,
            'opening_float' => 10000,
            'opened_at' => now(),
        ]);

        $customer = Customer::create(['name' => 'Nimal', 'phone' => '0771112223', 'balance' => 0]);

        $ram = Product::create([
            'name' => ['en' => 'Corsair 16GB DDR5'],
            'sku' => 'RAM-D5',
            'type' => 'serial',
            'base_unit' => 'pcs',
            'cost_price' => 18000,
            'sell_price' => 22000,
        ]);

        app(StockService::class)->receiveGrn([
            'branch_id' => $owner->branch_id,
            'items' => [[
                'product_id' => $ram->id,
                'quantity' => 0,
                'cost_price' => 18000,
                'serials' => ['RAM-SN-1', 'RAM-SN-2'],
            ]],
        ], $owner);

        $sale = app(CheckoutService::class)->checkout($owner, [
            'idempotency_key' => (string) Str::uuid(),
            'customer_id' => $customer->id,
            'items' => [[
                'product_id' => $ram->id,
                'quantity' => 2,
                'serials' => ['RAM-SN-1', 'RAM-SN-2'],
            ]],
            'payments' => [['method' => 'cash', 'amount' => 44000]],
        ]);

        $saleItem = $sale->items()->firstOrFail();

        $saleReturn = app(SaleReturnService::class)->process($sale, $owner, [
            'items' => [[
                'sale_item_id' => $saleItem->id,
                'quantity' => 1,
                'serials' => ['RAM-SN-2'],
            ]],
            'refund_method' => 'cash',
            'reason' => 'Customer only needed 1 stick',
            'restock' => true,
        ]);

        $this->assertInstanceOf(SaleReturn::class, $saleReturn);
        $this->assertEquals(22000.0, (float) $saleReturn->refund_total);
        $this->assertSame('sold', SerialNumber::where('serial', 'RAM-SN-1')->value('status'));
        $this->assertSame('in_stock', SerialNumber::where('serial', 'RAM-SN-2')->value('status'));
        $this->assertEquals(1.0, (float) StockLevel::where('product_id', $ram->id)->value('quantity'));
        $this->assertEquals(22000.0, (float) $shift->fresh()->cash_out);
    }

    public function test_bulk_serial_intake_adds_unique_serials_and_updates_stock_level(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Tech',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'bulk@altrix.test',
            'password' => 'password',
        ]);
        $this->actingAs($owner);

        $gpu = Product::create([
            'name' => ['en' => 'RTX 4070'],
            'sku' => 'GPU-4070',
            'type' => 'serial',
            'base_unit' => 'pcs',
            'cost_price' => 180000,
            'sell_price' => 210000,
        ]);

        $this->post('/inventory/stock/serials', [
            'product_id' => $gpu->id,
            'cost_price' => 182000,
            'serials_text' => "SN-4070-A\nSN-4070-B, SN-4070-C",
            'note' => 'CSV batch import',
        ])->assertRedirect();

        $this->assertSame(3, SerialNumber::where('product_id', $gpu->id)->where('status', 'in_stock')->count());
        $this->assertEquals(3.0, (float) StockLevel::where('product_id', $gpu->id)->value('quantity'));

        // Duplicate serial rejected
        $this->post('/inventory/stock/serials', [
            'product_id' => $gpu->id,
            'serials_text' => 'SN-4070-A',
        ])->assertSessionHasErrors('serials_text');
    }
}
