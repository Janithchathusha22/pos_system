<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['sale_id', 'method', 'amount', 'reference'])]
class Payment extends Model
{
    public const METHODS = ['cash', 'card', 'qr', 'bank', 'cheque', 'credit'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }
}
