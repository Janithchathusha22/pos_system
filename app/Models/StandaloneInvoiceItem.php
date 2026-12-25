<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'standalone_invoice_id', 'title', 'description',
    'quantity', 'unit', 'unit_price', 'line_total', 'sort_order',
])]
class StandaloneInvoiceItem extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:2',
            'unit_price' => 'decimal:2',
            'line_total' => 'decimal:2',
            'sort_order' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<StandaloneInvoice, $this>
     */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(StandaloneInvoice::class, 'standalone_invoice_id');
    }
}
