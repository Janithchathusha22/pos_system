<?php

namespace Tests\Unit;

use App\Models\Tenant;
use App\Services\Pos\TaxCalculator;
use Tests\TestCase;

class TaxCalculatorTest extends TestCase
{
    public function test_tax_inclusive_prices_extract_vat_without_changing_the_total(): void
    {
        $tenant = new Tenant(['vat_rate' => 18, 'sscl_rate' => 0, 'service_charge_rate' => 0, 'prices_include_tax' => true]);

        $totals = (new TaxCalculator)->calculate($tenant, [['line_total' => 1180.0, 'is_taxable' => true]], 0, false);

        $this->assertSame(1180.0, $totals['total']);
        $this->assertSame(180.0, $totals['vat']);
    }

    public function test_tax_exclusive_prices_add_vat_sscl_and_service_charge(): void
    {
        $tenant = new Tenant(['vat_rate' => 18, 'sscl_rate' => 2.5, 'service_charge_rate' => 10, 'prices_include_tax' => false]);

        $totals = (new TaxCalculator)->calculate($tenant, [
            ['line_total' => 1000.0, 'is_taxable' => true],
            ['line_total' => 1000.0, 'is_taxable' => false],
        ], 0, true);

        $this->assertSame(200.0, $totals['service_charge']);
        $this->assertSame(180.0, $totals['vat']);
        $this->assertSame(25.0, $totals['sscl']);
        $this->assertSame(2405.0, $totals['total']);
    }

    public function test_cart_discount_cannot_exceed_subtotal(): void
    {
        $tenant = new Tenant(['vat_rate' => 0, 'sscl_rate' => 0, 'service_charge_rate' => 0, 'prices_include_tax' => true]);

        $totals = (new TaxCalculator)->calculate($tenant, [['line_total' => 100.0, 'is_taxable' => true]], 500, false);

        $this->assertSame(0.0, $totals['total']);
        $this->assertSame(100.0, $totals['discount']);
    }
}
