<?php

namespace Tests\Feature;

use App\Models\ControlledDrugLog;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\Supplier;
use App\Services\Pharmacy\PharmacyGrnService;
use App\Services\Pharmacy\SubstituteFinderService;
use App\Services\Pharmacy\SupplierReturnService;
use App\Services\Pos\CheckoutService;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class PharmacyPosTest extends TestCase
{
    use RefreshDatabase;

    private function createPharmacyOwner()
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Test Pharmacy',
            'industry' => 'pharmacy',
            'locale' => 'en',
            'owner_name' => 'Pharmacist Owner',
            'email' => 'test@pharmacy.lk',
            'password' => 'password123',
        ]);

        $this->actingAs($owner);

        return $owner;
    }

    public function test_fefo_auto_selects_earliest_valid_batch_and_blocks_expired_batch(): void
    {
        $owner = $this->createPharmacyOwner();

        $panadol = Product::create([
            'name' => ['en' => 'Panadol 500mg'],
            'brand_name' => 'Panadol',
            'generic_name' => 'Paracetamol',
            'strength' => '500mg',
            'dosage_form' => 'tablet',
            'drug_schedule' => 'otc',
            'type' => 'batch',
            'base_unit' => 'tablet',
            'base_unit_name' => 'tablet',
            'units_per_card' => 10,
            'cards_per_box' => 10,
            'allow_loose_selling' => true,
            'sell_price' => 4.5,
            'track_stock' => true,
        ]);

        $expiredBatch = ProductBatch::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'product_id' => $panadol->id,
            'batch_no' => 'EXP-01',
            'expiry_date' => today()->subDay(),
            'cost_price_per_box' => 300,
            'mrp_per_box' => 450,
            'mrp_per_card' => 45,
            'mrp_per_unit' => 4.5,
            'qty_in_base_units' => 100,
        ]);

        $soonBatch = ProductBatch::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'product_id' => $panadol->id,
            'batch_no' => 'FEFO-EARLY',
            'expiry_date' => today()->addDays(45),
            'cost_price_per_box' => 300,
            'mrp_per_box' => 450,
            'mrp_per_card' => 45,
            'mrp_per_unit' => 4.5,
            'qty_in_base_units' => 50,
        ]);

        ProductBatch::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'product_id' => $panadol->id,
            'batch_no' => 'FEFO-LATE',
            'expiry_date' => today()->addYear(),
            'cost_price_per_box' => 300,
            'mrp_per_box' => 450,
            'mrp_per_card' => 45,
            'mrp_per_unit' => 4.5,
            'qty_in_base_units' => 100,
        ]);

        $checkout = app(CheckoutService::class);

        // 1. Explicitly billing an expired batch must throw ValidationException
        try {
            $checkout->checkout($owner, [
                'idempotency_key' => (string) Str::uuid(),
                'items' => [[
                    'product_id' => $panadol->id,
                    'product_batch_id' => $expiredBatch->id,
                    'sold_unit_type' => 'unit',
                    'quantity' => 6,
                ]],
                'payments' => [['method' => 'cash', 'amount' => 27]],
            ]);
            $this->fail('Expired batch should have been hard-blocked.');
        } catch (ValidationException $e) {
            $this->assertStringContainsString('EXPIRED STOCK BLOCKED', collect($e->errors())->flatten()->first());
        }

        // 2. Selling 6 loose tablets auto-selects FEFO-EARLY and deducts 6 base units
        $sale = $checkout->checkout($owner, [
            'idempotency_key' => (string) Str::uuid(),
            'items' => [[
                'product_id' => $panadol->id,
                'sold_unit_type' => 'unit',
                'quantity' => 6,
                'dosage_instruction_json' => ['morning' => 1, 'noon' => 1, 'night' => 1, 'meal_timing' => 'after_meal', 'duration_days' => 2],
            ]],
            'payments' => [['method' => 'cash', 'amount' => 30]],
        ]);

        $saleItem = $sale->items->first();
        $this->assertSame($soonBatch->id, $saleItem->product_batch_id);
        $this->assertEquals(6.0, (float) $saleItem->deducted_base_qty);
        $this->assertEquals(44.0, (float) $soonBatch->fresh()->qty_in_base_units);
    }

    public function test_substitute_finder_returns_in_stock_generic_equivalent(): void
    {
        $owner = $this->createPharmacyOwner();

        $panadol = Product::create([
            'name' => ['en' => 'Panadol 500mg'],
            'brand_name' => 'Panadol',
            'generic_name' => 'Paracetamol',
            'strength' => '500mg',
            'dosage_form' => 'tablet',
            'type' => 'batch',
            'base_unit' => 'tablet',
            'base_unit_name' => 'tablet',
            'units_per_card' => 10,
            'cards_per_box' => 10,
        ]);

        $cetamol = Product::create([
            'name' => ['en' => 'Cetamol 500mg'],
            'brand_name' => 'Cetamol',
            'generic_name' => 'Paracetamol',
            'strength' => '500mg',
            'dosage_form' => 'tablet',
            'type' => 'batch',
            'base_unit' => 'tablet',
            'base_unit_name' => 'tablet',
            'units_per_card' => 10,
            'cards_per_box' => 10,
        ]);

        ProductBatch::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'product_id' => $cetamol->id,
            'batch_no' => 'CET-01',
            'expiry_date' => today()->addMonths(6),
            'mrp_per_unit' => 3.0,
            'qty_in_base_units' => 200,
        ]);

        $subs = app(SubstituteFinderService::class)->findFor($panadol, $owner->branch_id);
        $this->assertCount(1, $subs);
        $this->assertSame('Cetamol', $subs->first()['brand_name']);
    }

    public function test_controlled_drug_dispensing_enforces_slmc_and_writes_audit_log(): void
    {
        $owner = $this->createPharmacyOwner();
        $patient = Customer::create(['name' => 'Nimal Perera', 'phone' => '0771234567', 'nic_no' => '197214502311']);
        $doctor = Doctor::create(['name' => 'Dr. Chaminda', 'slmc_reg_no' => 'SLMC-28711']);

        $xanax = Product::create([
            'name' => ['en' => 'Xanax 0.25mg'],
            'brand_name' => 'Xanax',
            'generic_name' => 'Alprazolam',
            'strength' => '0.25mg',
            'dosage_form' => 'tablet',
            'drug_schedule' => 'controlled',
            'requires_prescription' => true,
            'type' => 'batch',
            'base_unit' => 'tablet',
            'base_unit_name' => 'tablet',
            'units_per_card' => 10,
            'cards_per_box' => 5,
            'sell_price' => 35,
            'track_stock' => true,
        ]);

        ProductBatch::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'product_id' => $xanax->id,
            'batch_no' => 'XNX-99',
            'expiry_date' => today()->addMonths(10),
            'mrp_per_unit' => 35,
            'mrp_per_card' => 350,
            'mrp_per_box' => 1750,
            'qty_in_base_units' => 50,
        ]);

        $sale = app(CheckoutService::class)->checkout($owner, [
            'idempotency_key' => (string) Str::uuid(),
            'customer_id' => $patient->id,
            'prescription' => [
                'doctor_id' => $doctor->id,
                'slmc_no' => 'SLMC-28711',
            ],
            'items' => [[
                'product_id' => $xanax->id,
                'sold_unit_type' => 'card',
                'quantity' => 1,
            ]],
            'payments' => [['method' => 'cash', 'amount' => 350]],
        ]);

        $log = ControlledDrugLog::where('sale_id', $sale->id)->first();
        $this->assertNotNull($log);
        $this->assertSame('SLMC-28711', $log->slmc_no);
        $this->assertSame('XNX-99', $log->batch_no);
        $this->assertEquals(10.0, (float) $log->qty_in_base_units);
    }

    public function test_grn_bonus_stock_and_supplier_return_deduct_batch_and_payable(): void
    {
        $owner = $this->createPharmacyOwner();
        $supplier = Supplier::create(['name' => 'Hemas Pharma', 'credit_days' => 30]);

        $amox = Product::create([
            'name' => ['en' => 'Amoxil 500mg'],
            'brand_name' => 'Amoxil',
            'generic_name' => 'Amoxicillin',
            'strength' => '500mg',
            'type' => 'batch',
            'base_unit' => 'capsule',
            'base_unit_name' => 'capsule',
            'units_per_card' => 10,
            'cards_per_box' => 10,
        ]);

        $grn = app(PharmacyGrnService::class)->receive([
            'branch_id' => $owner->branch_id,
            'supplier_id' => $supplier->id,
            'paid_amount' => 0,
            'items' => [[
                'product_id' => $amox->id,
                'unit_type' => 'box',
                'paid_qty' => 4,
                'free_bonus_qty' => 1,
                'unit_cost' => 1000,
                'mrp_per_box' => 1500,
                'batch_no' => 'AMX-B1',
                'expiry_date' => today()->addDays(20)->toDateString(),
            ]],
        ], $owner);

        // 4 paid boxes * 1000 = 4000 invoice total, 5 boxes received = 500 capsules, effective box cost = 800
        $this->assertEquals(4000.0, (float) $grn->total);
        $this->assertEquals(4000.0, (float) $supplier->fresh()->balance_due);
        $batch = ProductBatch::where('batch_no', 'AMX-B1')->firstOrFail();
        $this->assertEquals(500.0, (float) $batch->qty_in_base_units);
        $this->assertEquals(800.0, (float) $batch->cost_price_per_box);

        // Return 100 capsules (1 box @ effective 800) to supplier
        app(SupplierReturnService::class)->createReturn([
            'supplier_id' => $supplier->id,
            'reason' => 'near_expiry',
            'items' => [['product_batch_id' => $batch->id, 'qty_in_base_units' => 100]],
        ], $owner);

        $this->assertEquals(400.0, (float) $batch->fresh()->qty_in_base_units);
        $this->assertEquals(3200.0, (float) $supplier->fresh()->balance_due);
    }

    public function test_cashier_discount_above_five_percent_requires_manager_pin_and_logout_works(): void
    {
        $owner = $this->createPharmacyOwner();

        $cashier = \App\Models\User::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'name' => 'Counter Cashier',
            'email' => 'cashier@test.lk',
            'password' => 'password123',
        ]);
        $cashier->assignRole('cashier');

        $med = Product::create([
            'name' => ['en' => 'Panadol 500mg'],
            'brand_name' => 'Panadol',
            'type' => 'batch',
            'base_unit' => 'tablet',
            'base_unit_name' => 'tablet',
            'units_per_card' => 10,
            'cards_per_box' => 10,
            'sell_price' => 10,
            'track_stock' => true,
        ]);

        ProductBatch::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'product_id' => $med->id,
            'batch_no' => 'B-PIN',
            'expiry_date' => today()->addYear(),
            'mrp_per_unit' => 10,
            'qty_in_base_units' => 100,
        ]);

        $this->actingAs($cashier);

        // 20% discount without PIN must fail for Cashier
        try {
            app(CheckoutService::class)->checkout($cashier, [
                'idempotency_key' => (string) Str::uuid(),
                'items' => [['product_id' => $med->id, 'sold_unit_type' => 'unit', 'quantity' => 10]],
                'discount' => 20,
                'payments' => [['method' => 'cash', 'amount' => 80]],
            ]);
            $this->fail('Cashier >5% discount without PIN should be blocked.');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('discount_pin', $e->errors());
        }

        // Same 20% discount with valid Owner PIN (1234) succeeds
        $sale = app(CheckoutService::class)->checkout($cashier, [
            'idempotency_key' => (string) Str::uuid(),
            'items' => [['product_id' => $med->id, 'sold_unit_type' => 'unit', 'quantity' => 10]],
            'discount' => 20,
            'discount_pin' => '1234',
            'payments' => [['method' => 'cash', 'amount' => 80]],
        ]);
        $this->assertEquals(80.0, (float) $sale->total);

        // Logout works via both POST and Inertia X-Inertia header
        $response = $this->withHeader('X-Inertia', 'true')->post('/logout');
        $response->assertStatus(409);
        $this->assertGuest();
    }
}
