<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * Khata ledger line: `debit` increases what the customer owes, `credit` is a repayment.
 */
#[Fillable(['customer_id', 'sale_id', 'user_id', 'type', 'amount', 'balance_after', 'note'])]
class CustomerLedgerEntry extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'balance_after' => 'decimal:2'];
    }
}
