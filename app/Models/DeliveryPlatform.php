<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;

/**
 * Developer app credentials for a delivery platform, set by a super admin.
 * PickMe Food has no public order API, so only Uber Eats has a row; PickMe orders are typed in.
 */
#[Fillable(['platform', 'environment', 'credentials', 'is_enabled'])]
#[Hidden(['credentials'])]
class DeliveryPlatform extends Model
{
    public const UBER_EATS = 'uber_eats';

    public const PICKME = 'pickme';

    public const NAMES = [self::UBER_EATS => 'Uber Eats', self::PICKME => 'PickMe Food'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['credentials' => 'encrypted:array', 'is_enabled' => 'boolean'];
    }

    public static function uberEats(): ?self
    {
        return static::where('platform', self::UBER_EATS)->first();
    }
}
