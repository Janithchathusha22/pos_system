<?php

namespace App\Services\Pos;

use App\Models\Tenant;

/**
 * Sri Lankan bill totals: VAT, SSCL and restaurant service charge, for tax-inclusive or tax-exclusive pricing.
 */
class TaxCalculator
{
    /**
     * @param  list<array{line_total: float, is_taxable: bool}>  $lines
     * @return array{subtotal: float, discount: float, service_charge: float, vat: float, sscl: float, total: float}
     */
    public function calculate(Tenant $tenant, array $lines, float $cartDiscount, bool $applyServiceCharge): array
    {
        $subtotal = round(array_sum(array_column($lines, 'line_total')), 2);
        $cartDiscount = min(max($cartDiscount, 0), $subtotal);
        $net = $subtotal - $cartDiscount;

        $taxableShare = $subtotal > 0
            ? array_sum(array_map(fn (array $line) => $line['is_taxable'] ? $line['line_total'] : 0, $lines)) / $subtotal
            : 0;
        $taxableNet = $net * $taxableShare;

        $serviceCharge = $applyServiceCharge ? round($net * (float) $tenant->service_charge_rate / 100, 2) : 0.0;

        $vatRate = (float) $tenant->vat_rate / 100;
        $ssclRate = (float) $tenant->sscl_rate / 100;

        if ($tenant->prices_include_tax) {
            $base = $taxableNet / (1 + $vatRate + $ssclRate);
            $vat = round($base * $vatRate, 2);
            $sscl = round($base * $ssclRate, 2);
            $total = $net + $serviceCharge;
        } else {
            $vat = round($taxableNet * $vatRate, 2);
            $sscl = round($taxableNet * $ssclRate, 2);
            $total = $net + $serviceCharge + $vat + $sscl;
        }

        return [
            'subtotal' => $subtotal,
            'discount' => round($cartDiscount, 2),
            'service_charge' => $serviceCharge,
            'vat' => $vat,
            'sscl' => $sscl,
            'total' => round($total, 2),
        ];
    }
}
