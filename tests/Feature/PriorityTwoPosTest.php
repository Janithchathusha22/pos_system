<?php

namespace Tests\Feature;

use App\Models\CashShift;
use App\Models\Expense;
use App\Models\Product;
use App\Services\Inventory\StockService;
use App\Services\Pos\CheckoutService;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PriorityTwoPosTest extends TestCase
{
    use RefreshDatabase;

    public function test_expenses_cashbook_deducts_shift_cash_and_exports_csv(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Tech',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'exp@altrix.test',
            'password' => 'password',
        ]);
        $this->actingAs($owner);

        $shift = CashShift::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'user_id' => $owner->id,
            'opening_float' => 15000,
            'opened_at' => now(),
        ]);

        $this->post('/finance/expenses', [
            'expense_date' => today()->toDateString(),
            'category' => 'CEB Electricity & Water',
            'title' => 'Monthly CEB Bill',
            'amount' => 4500,
            'payment_method' => 'cash',
            'deduct_from_shift' => true,
        ])->assertRedirect();

        $expense = Expense::firstOrFail();
        $this->assertEquals(4500.0, (float) $shift->fresh()->cash_out);

        $csv = $this->get('/finance/expenses?export=csv');
        $csv->assertOk();
        $this->assertStringContainsString('text/csv', (string) $csv->headers->get('Content-Type'));
        $this->assertStringContainsString('Monthly CEB Bill', $csv->streamedContent());

        // Deleting expense linked to open shift restores cash_out
        $this->delete("/finance/expenses/{$expense->id}")->assertRedirect();
        $this->assertEquals(0.0, (float) $shift->fresh()->cash_out);
    }

    public function test_barcodes_page_and_all_csv_report_exports_work(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'Altrix Tech',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Owner',
            'email' => 'rep@altrix.test',
            'password' => 'password',
        ]);
        $this->actingAs($owner);

        $mouse = Product::create([
            'name' => ['en' => 'Logitech G102 Mouse'],
            'sku' => 'LOGI-G102',
            'type' => 'standard',
            'base_unit' => 'pcs',
            'cost_price' => 5000,
            'sell_price' => 7200,
            'warranty_months' => 24,
        ]);

        app(StockService::class)->adjust($owner->branch_id, $mouse, null, 10, 'ADJUST', ['note' => 'Opening']);

        app(CheckoutService::class)->checkout($owner, [
            'idempotency_key' => (string) Str::uuid(),
            'items' => [['product_id' => $mouse->id, 'quantity' => 2]],
            'payments' => [['method' => 'cash', 'amount' => 14400]],
        ]);

        $this->get('/inventory/barcodes')->assertOk();

        $dailyCsv = $this->get('/reports/daily-sales?export=csv');
        $dailyCsv->assertOk();
        $this->assertStringContainsString('Invoice No', $dailyCsv->streamedContent());

        $profitCsv = $this->get('/reports/profit-margin?export=csv');
        $profitCsv->assertOk();
        $this->assertStringContainsString('Logitech G102 Mouse', $profitCsv->streamedContent());

        $payablesCsv = $this->get('/reports/supplier-payables?export=csv');
        $payablesCsv->assertOk();
        $this->assertStringContainsString('Balance Due', $payablesCsv->streamedContent());

        $expiryCsv = $this->get('/reports/batch-expiry?export=csv');
        $expiryCsv->assertOk();
        $this->assertStringContainsString('Expiry Date', $expiryCsv->streamedContent());
    }
}
