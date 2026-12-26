<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A4 invoice design made by a super admin: sold to everyone, or private to one shop / studio user.
 */
#[Fillable([
    'name', 'description', 'price_lkr', 'config', 'background_path', 'is_published',
    'is_private', 'private_tenant_id', 'private_user_id', 'created_by',
])]
class InvoiceDesign extends Model
{
    /** Template keys of designs look like "design:12". */
    public const KEY_PREFIX = 'design:';

    /** Allowed values of each choice in the design editor. The first one is the default. */
    public const OPTIONS = [
        'header' => ['split', 'logo_right', 'centered', 'band', 'compact'],
        'font' => ['sans', 'serif', 'mono'],
        'logo_size' => ['md', 'sm', 'lg'],
        'title_size' => ['md', 'sm', 'lg'],
        'table' => ['filled', 'lines', 'striped', 'grid'],
        'info' => ['tint', 'border', 'plain'],
        'totals' => ['filled', 'plain'],
        'corners' => ['round', 'square'],
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'config' => 'array',
            'price_lkr' => 'decimal:2',
            'is_published' => 'boolean',
            'is_private' => 'boolean',
        ];
    }

    public function key(): string
    {
        return self::KEY_PREFIX.$this->id;
    }

    /**
     * Everything the browser needs to draw the design.
     *
     * @return array<string, mixed>
     */
    public function toCanvas(): array
    {
        return [...$this->config, 'background_path' => $this->background_path];
    }

    /**
     * Who owns designs for this user: the whole shop, or the studio user alone.
     *
     * @return array{tenant_id: int|null, user_id: int|null}
     */
    public static function holderOf(User $user): array
    {
        return $user->tenant_id !== null
            ? ['tenant_id' => $user->tenant_id, 'user_id' => null]
            : ['tenant_id' => null, 'user_id' => $user->id];
    }

    /**
     * Designs the user may put on invoices: bought ones (also after they leave the store) and their private ones.
     *
     * @param  Builder<self>  $query
     */
    public function scopeUsableBy(Builder $query, User $user): void
    {
        [$column, $id] = $user->tenant_id !== null ? ['tenant_id', $user->tenant_id] : ['user_id', $user->id];

        $query->where(fn (Builder $either) => $either
            ->whereHas('grants', fn (Builder $grants) => $grants->where($column, $id))
            ->orWhere(fn (Builder $private) => $private
                ->where('is_published', true)
                ->where('is_private', true)
                ->where("private_{$column}", $id)));
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeForSale(Builder $query): void
    {
        $query->where('is_published', true)->where('is_private', false);
    }

    /**
     * @return HasMany<InvoiceDesignGrant, $this>
     */
    public function grants(): HasMany
    {
        return $this->hasMany(InvoiceDesignGrant::class);
    }

    /**
     * @return BelongsTo<Tenant, $this>
     */
    public function privateTenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'private_tenant_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function privateUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'private_user_id');
    }
}
