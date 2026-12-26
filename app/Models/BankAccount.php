<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The platform's bank account. There is one row, edited by super admins.
 */
#[Fillable(['bank_name', 'branch', 'account_name', 'account_number', 'is_published', 'updated_by'])]
class BankAccount extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['is_published' => 'boolean'];
    }

    /**
     * What buyers may see. "available" is false when there is no published account to pay to.
     *
     * @return array<string, mixed>
     */
    public static function forBuyers(): array
    {
        $config = config('invoice_plans.bank_payment', []);
        $account = self::first();
        // Until a super admin saves an account, the server's .env values are used when they are set.
        $details = $account === null
            ? $config
            : ($account->is_published ? $account->only(['bank_name', 'branch', 'account_name', 'account_number']) : []);

        return [
            'bank_name' => $details['bank_name'] ?? null,
            'branch' => $details['branch'] ?? null,
            'account_name' => $details['account_name'] ?? null,
            'account_number' => $details['account_number'] ?? null,
            'whatsapp' => $config['whatsapp'] ?? null,
            'available' => ! empty($details['account_number']),
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
