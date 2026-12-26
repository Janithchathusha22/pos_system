<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A super admin's permission for one branch to take orders from one delivery platform.
 */
#[Fillable(['tenant_id', 'branch_id', 'platform', 'external_store_id', 'is_allowed'])]
class DeliveryConnection extends Model
{
    use BelongsToTenant;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['is_allowed' => 'boolean'];
    }

    /**
     * Platforms the user's current branch may use.
     *
     * @return list<string>
     */
    public static function platformsFor(?User $user): array
    {
        return $user?->tenant_id === null || $user->branch_id === null
            ? []
            : static::where('tenant_id', $user->tenant_id)
                ->where('branch_id', $user->branch_id)
                ->where('is_allowed', true)
                ->orderBy('platform')
                ->pluck('platform')
                ->all();
    }

    /**
     * @return BelongsTo<Branch, $this>
     */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}
