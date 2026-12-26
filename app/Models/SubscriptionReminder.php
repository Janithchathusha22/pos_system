<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * One row per shop, reminder type and end date, so a reminder is never sent twice.
 */
#[Fillable(['tenant_id', 'kind', 'expires_on', 'status', 'attempts'])]
class SubscriptionReminder extends Model
{
    public const MAX_ATTEMPTS = 3;
}
