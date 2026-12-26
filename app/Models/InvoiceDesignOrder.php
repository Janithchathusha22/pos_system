<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'invoice_design_id', 'user_id', 'tenant_id', 'amount_lkr', 'reference_no', 'slip_path',
    'status', 'reviewed_by', 'reviewed_at', 'admin_note',
])]
class InvoiceDesignOrder extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['amount_lkr' => 'decimal:2', 'reviewed_at' => 'datetime'];
    }

    /**
     * @return BelongsTo<InvoiceDesign, $this>
     */
    public function design(): BelongsTo
    {
        return $this->belongsTo(InvoiceDesign::class, 'invoice_design_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<Tenant, $this>
     */
    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}
