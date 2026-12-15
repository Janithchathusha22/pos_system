<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'tenant_id', 'branch_id', 'gym_member_id', 'title', 'schedule_type',
    'trainer_name', 'day_of_week', 'start_time', 'end_time', 'exercises_json', 'is_active',
])]
class GymSchedule extends Model
{
    use BelongsToTenant;

    public const TYPES = ['workout_plan', 'group_class', 'personal_training'];

    public const DAYS = ['daily', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'exercises_json' => 'array',
            'is_active' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<GymMember, $this>
     */
    public function member(): BelongsTo
    {
        return $this->belongsTo(GymMember::class, 'gym_member_id');
    }
}
