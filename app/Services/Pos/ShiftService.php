<?php

namespace App\Services\Pos;

use App\Models\CashShift;
use App\Models\Payment;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Cashier shift accountability: open float, cash drops/payouts, X report (live) and Z report (close).
 */
class ShiftService
{
    public function current(User $user): ?CashShift
    {
        return CashShift::where('user_id', $user->id)
            ->where('branch_id', $user->branch_id)
            ->whereNull('closed_at')
            ->latest('id')
            ->first();
    }

    public function open(User $user, float $openingFloat): CashShift
    {
        if ($this->current($user) !== null) {
            throw ValidationException::withMessages(['shift' => __('A shift is already open.')]);
        }

        return CashShift::create([
            'tenant_id' => $user->tenant_id,
            'branch_id' => $user->branch_id,
            'user_id' => $user->id,
            'opening_float' => $openingFloat,
            'opened_at' => now(),
        ]);
    }

    /**
     * @return array{sales_count: int, voided_count: int, gross: float, discount: float, service_charge: float, vat: float, sscl: float, by_method: array<string, float>, opening_float: float, cash_in: float, cash_out: float, expected_cash: float}
     */
    public function report(CashShift $shift): array
    {
        $sales = Sale::where('cash_shift_id', $shift->id);
        $completed = (clone $sales)->where('status', 'completed');

        $byMethod = Payment::query()
            ->whereIn('sale_id', (clone $completed)->select('id'))
            ->selectRaw('method, sum(amount) as total')
            ->groupBy('method')
            ->pluck('total', 'method')
            ->map(fn ($total) => round((float) $total, 2))
            ->all();

        $expectedCash = (float) $shift->opening_float + ($byMethod['cash'] ?? 0) + (float) $shift->cash_in - (float) $shift->cash_out;

        return [
            'sales_count' => (clone $completed)->count(),
            'voided_count' => (clone $sales)->where('status', 'voided')->count(),
            'gross' => round((float) (clone $completed)->sum('total'), 2),
            'discount' => round((float) (clone $completed)->sum('discount'), 2),
            'service_charge' => round((float) (clone $completed)->sum('service_charge'), 2),
            'vat' => round((float) (clone $completed)->sum('vat'), 2),
            'sscl' => round((float) (clone $completed)->sum('sscl'), 2),
            'by_method' => $byMethod,
            'opening_float' => (float) $shift->opening_float,
            'cash_in' => (float) $shift->cash_in,
            'cash_out' => (float) $shift->cash_out,
            'expected_cash' => round($expectedCash, 2),
        ];
    }

    public function recordCashMovement(CashShift $shift, string $direction, float $amount): void
    {
        $shift->increment($direction === 'in' ? 'cash_in' : 'cash_out', $amount);
    }

    public function close(CashShift $shift, float $countedCash): CashShift
    {
        $report = $this->report($shift);

        $shift->update([
            'expected_cash' => $report['expected_cash'],
            'counted_cash' => $countedCash,
            'summary' => [...$report, 'variance' => round($countedCash - $report['expected_cash'], 2)],
            'closed_at' => now(),
        ]);

        return $shift;
    }
}
