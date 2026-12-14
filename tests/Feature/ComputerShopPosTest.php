<?php

namespace Tests\Feature;

use App\Models\PcBuildQuote;
use App\Models\Product;
use App\Models\RepairJob;
use App\Models\WarrantyClaim;
use App\Services\Computer\PcCompatibilityService;
use App\Services\Inventory\StockService;
use App\Services\Pos\CheckoutService;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ComputerShopPosTest extends TestCase
{
    use RefreshDatabase;

    public function test_pc_compatibility_service_detects_socket_ram_and_psu_issues(): void
    {
        $service = app(PcCompatibilityService::class);

        $cpu = new Product(['meta' => ['pc_slot' => 'cpu', 'socket' => 'AM5', 'wattage' => 105]]);
        $boardMismatch = new Product(['meta' => ['pc_slot' => 'motherboard', 'socket' => 'LGA1700', 'ram_type' => 'DDR4', 'wattage' => 45]]);
        $ramDdr5 = new Product(['meta' => ['pc_slot' => 'ram', 'ram_type' => 'DDR5', 'wattage' => 10]]);
        $gpu = new Product(['meta' => ['pc_slot' => 'gpu', 'wattage' => 250]]);
        $weakPsu = new Product(['meta' => ['pc_slot' => 'psu', 'wattage' => 400]]);

        $bad = $service->analyze([
            ['slot' => 'cpu', 'product' => $cpu, 'quantity' => 1],
            ['slot' => 'motherboard', 'product' => $boardMismatch, 'quantity' => 1],
            ['slot' => 'ram', 'product' => $ramDdr5, 'quantity' => 2],
            ['slot' => 'gpu', 'product' => $gpu, 'quantity' => 1],
            ['slot' => 'psu', 'product' => $weakPsu, 'quantity' => 1],
        ]);

        $this->assertSame(460, $bad['estimated_wattage']);
        $this->assertCount(3, $bad['warnings']);

        $boardAm5 = new Product(['meta' => ['pc_slot' => 'motherboard', 'socket' => 'AM5', 'ram_type' => 'DDR5', 'wattage' => 45]]);
        $goodPsu = new Product(['meta' => ['pc_slot' => 'psu', 'wattage' => 650]]);

        $good = $service->analyze([
            ['slot' => 'cpu', 'product' => $cpu, 'quantity' => 1],
            ['slot' => 'motherboard', 'product' => $boardAm5, 'quantity' => 1],
            ['slot' => 'ram', 'product' => $ramDdr5, 'quantity' => 2],
            ['slot' => 'gpu', 'product' => $gpu, 'quantity' => 1],
            ['slot' => 'psu', 'product' => $goodPsu, 'quantity' => 1],
        ]);

        $this->assertSame([], $good['warnings']);
        $this->assertSame(650, $good['psu_capacity']);
    }

    public function test_computer_shop_quote_repair_and_serial_warranty_lifecycle(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Tech',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'tech@altrix.test',
            'password' => 'password',
        ]);

        $this->actingAs($owner);

        $gpu = Product::create([
            'name' => ['en' => 'ASUS Dual RTX 4060 8GB'],
            'sku' => 'RTX-4060',
            'type' => 'serial',
            'base_unit' => 'pcs',
            'cost_price' => 100000,
            'sell_price' => 120000,
            'warranty_months' => 36,
            'meta' => ['pc_slot' => 'gpu', 'wattage' => 115],
        ]);

        app(StockService::class)->receiveGrn([
            'branch_id' => $owner->branch_id,
            'items' => [[
                'product_id' => $gpu->id,
                'quantity' => 0,
                'cost_price' => 100000,
                'serials' => ['SN-RTX-001', 'SN-RTX-002'],
            ]],
        ], $owner);

        // 1. Create PC Build Quote
        $this->post('/computer/pc-builder', [
            'build_title' => 'Creator GPU Upgrade',
            'customer_name' => 'Kasun',
            'assembly_fee' => 2500,
            'discount' => 1000,
            'items' => [
                ['slot' => 'gpu', 'product_id' => $gpu->id, 'quantity' => 1, 'unit_price' => 120000],
            ],
        ])->assertRedirect();

        $quote = PcBuildQuote::firstOrFail();
        $this->assertStringStartsWith('QTN-', $quote->quote_no);
        $this->assertEquals(121500.0, (float) $quote->total);

        // 2. Repair Job check-in & move to ready
        $this->post('/computer/repairs', [
            'customer_name' => 'Dinesh',
            'customer_phone' => '0771234567',
            'device_type' => 'Laptop',
            'device_brand_model' => 'ASUS TUF F15',
            'reported_issue' => 'Overheating fan noise',
            'estimated_cost' => 8500,
            'advance_paid' => 2000,
        ])->assertRedirect();

        $job = RepairJob::firstOrFail();
        $this->assertSame('received', $job->status);

        $this->put("/computer/repairs/{$job->id}", [
            'status' => 'ready',
            'diagnosis_notes' => 'Replaced fan and repasted CPU.',
            'final_cost' => 9000,
        ])->assertRedirect();

        $job->refresh();
        $this->assertSame('ready', $job->status);
        $this->assertNotNull($job->completed_at);

        // 3. Sell serial & verify Warranty Lookup + RMA claim
        $sale = app(CheckoutService::class)->checkout($owner, [
            'idempotency_key' => (string) Str::uuid(),
            'order_type' => 'retail',
            'locale' => 'en',
            'items' => [
                ['product_id' => $gpu->id, 'quantity' => 1, 'serials' => ['SN-RTX-001']],
            ],
            'payments' => [
                ['method' => 'cash', 'amount' => 120000],
            ],
        ]);

        $this->get('/computer/warranties?lookup=SN-RTX-001')
            ->assertOk();

        $this->post('/computer/warranties', [
            'product_id' => $gpu->id,
            'sale_id' => $sale->id,
            'serial_number' => 'SN-RTX-001',
            'customer_name' => 'Kasun',
            'fault_description' => 'HDMI port flickering',
        ])->assertRedirect();

        $claim = WarrantyClaim::firstOrFail();
        $this->assertStringStartsWith('RMA-', $claim->claim_no);

        $this->put("/computer/warranties/{$claim->id}", [
            'status' => 'replaced',
            'replacement_serial' => 'SN-RTX-NEW-999',
            'resolution_notes' => '1-to-1 agent replacement approved.',
        ])->assertRedirect();

        $claim->refresh();
        $this->assertSame('replaced', $claim->status);
        $this->assertSame('SN-RTX-NEW-999', $claim->replacement_serial);
        $this->assertNotNull($claim->resolved_at);
    }
}
