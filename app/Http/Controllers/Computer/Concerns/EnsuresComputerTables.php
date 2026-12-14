<?php

namespace App\Http\Controllers\Computer\Concerns;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;

trait EnsuresComputerTables
{
    protected function ensureComputerTables(): void
    {
        if (
            ! Schema::hasTable('pc_build_quotes')
            || ! Schema::hasTable('repair_jobs')
            || ! Schema::hasTable('warranty_claims')
        ) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_13_100000_create_computer_shop_tables.php',
                '--force' => true,
            ]);
        }
    }
}
