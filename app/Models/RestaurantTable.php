<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * `open_order` holds the running cart for an occupied table until it is billed.
 */
#[Fillable(['tenant_id', 'branch_id', 'name', 'zone', 'seats', 'status', 'open_order'])]
class RestaurantTable extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['open_order' => 'array', 'seats' => 'integer'];
    }
}
