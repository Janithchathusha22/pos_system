<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * Warning from the super admin, shown as a banner inside the shop until a manager dismisses it.
 */
#[Fillable(['tenant_id', 'created_by', 'message', 'dismissed_at'])]
class TenantNotice extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['dismissed_at' => 'datetime'];
    }
}
