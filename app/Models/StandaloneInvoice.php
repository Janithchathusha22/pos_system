<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'user_id', 'invoice_no', 'public_token', 'status', 'profession', 'locale', 'currency',
    'issue_date', 'due_date', 'event_date', 'event_venue',
    'client_name', 'client_phone', 'client_email', 'client_address',
    'heading', 'template', 'primary_color', 'header_style', 'branding_snapshot',
    'subtotal', 'discount_type', 'discount_value', 'discount_amount',
    'tax_rate', 'tax_amount', 'total', 'advance_paid', 'balance_due',
    'notes', 'terms', 'issued_at',
])]
class StandaloneInvoice extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'issue_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'event_date' => 'date:Y-m-d',
            'branding_snapshot' => 'array',
            'subtotal' => 'decimal:2',
            'discount_value' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'tax_rate' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'total' => 'decimal:2',
            'advance_paid' => 'decimal:2',
            'balance_due' => 'decimal:2',
            'issued_at' => 'datetime',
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
     * @return HasMany<StandaloneInvoiceItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(StandaloneInvoiceItem::class)->orderBy('sort_order')->orderBy('id');
    }
}
