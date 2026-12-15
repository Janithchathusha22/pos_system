<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'user_id', 'action', 'severity',
    'subject_type', 'subject_id', 'summary', 'meta', 'ip_address', 'created_at',
])]
class AuditLog extends Model
{
    use BelongsToTenant;

    public $timestamps = false;

    public const ACTIONS = [
        'product.price_changed' => 'Product Price Changed',
        'product.deleted' => 'Product Deleted / Deactivated',
        'stock.adjusted' => 'Manual Stock Adjustment',
        'stock.serials_added' => 'Bulk Serial Intake',
        'sale.discount_granted' => 'Sale Discount Granted',
        'sale.voided' => 'Invoice Voided',
        'sale.returned' => 'Partial Sales Return',
        'expense.recorded' => 'Expense Recorded',
        'expense.deleted' => 'Expense Deleted',
        'shop.settings_updated' => 'Shop Settings Updated',
        'backup.downloaded' => 'Backup Downloaded',
        'drawer.opened_no_sale' => 'No-Sale Cash Drawer Opened',
        'sample_data.loaded' => 'Sample Data Loaded',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'meta' => 'array',
            'created_at' => 'datetime',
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
     * @return BelongsTo<Branch, $this>
     */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}
