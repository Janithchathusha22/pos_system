<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'user_id', 'cash_shift_id',
    'expense_date', 'category', 'title', 'amount', 'payment_method', 'reference', 'notes',
])]
class Expense extends Model
{
    use BelongsToTenant;

    public const CATEGORIES = [
        'Shop Rent',
        'CEB Electricity & Water',
        'Staff Salaries & OT',
        'Courier & Delivery',
        'Internet & Telecom',
        'Shop Supplies & Packaging',
        'Repairs & Maintenance',
        'Meals & Refreshments',
        'Marketing & Ads',
        'Other',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'expense_date' => 'date',
            'amount' => 'decimal:2',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<CashShift, $this>
     */
    public function cashShift(): BelongsTo
    {
        return $this->belongsTo(CashShift::class);
    }
}
