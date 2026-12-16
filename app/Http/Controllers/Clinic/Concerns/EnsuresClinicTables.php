<?php

namespace App\Http\Controllers\Clinic\Concerns;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;

trait EnsuresClinicTables
{
    protected function ensureClinicTables(): void
    {
        if (
            ! Schema::hasTable('doctor_sessions')
            || ! Schema::hasTable('clinic_appointments')
            || ! Schema::hasTable('clinic_consultations')
        ) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_16_120000_create_clinic_and_salon_tables.php',
                '--force' => true,
            ]);
        }
    }
}
