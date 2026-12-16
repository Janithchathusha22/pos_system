<?php

namespace App\Http\Controllers\Salon\Concerns;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;

trait EnsuresSalonTables
{
    protected function ensureSalonTables(): void
    {
        if (
            ! Schema::hasTable('salon_stylists')
            || ! Schema::hasTable('salon_appointments')
        ) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_16_120000_create_clinic_and_salon_tables.php',
                '--force' => true,
            ]);
        }
    }
}
