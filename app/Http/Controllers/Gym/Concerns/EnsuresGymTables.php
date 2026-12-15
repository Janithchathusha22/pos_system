<?php

namespace App\Http\Controllers\Gym\Concerns;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;

trait EnsuresGymTables
{
    protected function ensureGymTables(): void
    {
        if (
            ! Schema::hasTable('gym_members')
            || ! Schema::hasTable('gym_schedules')
            || ! Schema::hasTable('gym_iot_devices')
            || ! Schema::hasTable('gym_attendances')
        ) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_15_200000_create_gym_tables.php',
                '--force' => true,
            ]);
        }
    }
}
