<?php

namespace App\Listeners;

use App\Events\SaleCompleted;
use App\Events\SaleVoided;
use App\Models\Customer;
use App\Models\CustomerLedgerEntry;
use App\Models\Sale;

/**
 * Khata (credit ledger) and loyalty points. One point is earned per LKR 100 spent when loyalty is enabled.
 */
class UpdateCustomerAccount
{
    public function handleCompleted(SaleCompleted $event): void
    {
        $this->apply($event->sale, 1);
    }

    public function handleVoided(SaleVoided $event): void
    {
        $this->apply($event->sale, -1);
    }

    private function apply(Sale $sale, int $direction): void
    {
        if ($sale->customer_id === null) {
            return;
        }

        $customer = Customer::withoutGlobalScopes()->lockForUpdate()->find($sale->customer_id);
        $credit = (float) $sale->payments->where('method', 'credit')->sum('amount');

        if ($credit > 0) {
            $customer->balance = round((float) $customer->balance + $direction * $credit, 2);

            CustomerLedgerEntry::create([
                'customer_id' => $customer->id,
                'sale_id' => $sale->id,
                'user_id' => auth()->id(),
                'type' => $direction > 0 ? 'debit' : 'credit',
                'amount' => $credit,
                'balance_after' => $customer->balance,
                'note' => ($direction > 0 ? 'Credit sale ' : 'Void of ').$sale->invoice_no,
            ]);
        }

        if ($sale->tenant?->hasFeature('loyalty')) {
            $points = (int) floor((float) $sale->total / 100);
            $customer->loyalty_points = max(0, $customer->loyalty_points + $direction * $points);
        }

        $customer->save();
    }
}
