<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tenants')) {
            Schema::table('tenants', function (Blueprint $table) {
                if (! Schema::hasColumn('tenants', 'plan')) {
                    $table->string('plan', 24)->default('trial')->after('industry');
                }
                if (! Schema::hasColumn('tenants', 'subscription_status')) {
                    $table->string('subscription_status', 24)->default('trial')->after('plan');
                }
                if (! Schema::hasColumn('tenants', 'subscription_expires_at')) {
                    $table->date('subscription_expires_at')->nullable()->after('subscription_status');
                }
                if (! Schema::hasColumn('tenants', 'logo_path')) {
                    $table->string('logo_path', 255)->nullable()->after('receipt_width');
                }
            });
        }

        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (! Schema::hasColumn('users', 'is_super_admin')) {
                    $table->boolean('is_super_admin')->default(false)->after('is_active');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('tenants')) {
            Schema::table('tenants', function (Blueprint $table) {
                foreach (['plan', 'subscription_status', 'subscription_expires_at', 'logo_path'] as $col) {
                    if (Schema::hasColumn('tenants', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('users') && Schema::hasColumn('users', 'is_super_admin')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('is_super_admin');
            });
        }
    }
};
