<?php

namespace App\Services\Pos;

/**
 * Parses in-store weighing-scale EAN-13 labels: 2[0-9] + 5-digit PLU + 5-digit weight (grams) + check digit.
 */
class BarcodeParser
{
    /**
     * @return array{plu: string, quantity: float}|null
     */
    public function parseWeighed(string $code): ?array
    {
        if (! preg_match('/^2[0-9](\d{5})(\d{5})(\d)$/', $code, $matches)) {
            return null;
        }

        if (! $this->hasValidCheckDigit($code)) {
            return null;
        }

        return ['plu' => $matches[1], 'quantity' => round(((int) $matches[2]) / 1000, 3)];
    }

    public function hasValidCheckDigit(string $ean13): bool
    {
        $sum = 0;

        for ($i = 0; $i < 12; $i++) {
            $sum += ((int) $ean13[$i]) * ($i % 2 === 0 ? 1 : 3);
        }

        return (10 - ($sum % 10)) % 10 === (int) $ean13[12];
    }
}
