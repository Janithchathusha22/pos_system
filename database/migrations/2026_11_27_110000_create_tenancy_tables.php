<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Identity, Tenant & Configuration module (svc-auth-tenant bounded context).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tenants', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('industry', 32);
            $table->jsonb('features');
            $table->string('default_locale', 2)->default('en');
            $table->string('currency', 3)->default('LKR');
            $table->decimal('vat_rate', 5, 2)->default(18);
            $table->decimal('sscl_rate', 5, 2)->default(0);
            $table->decimal('service_charge_rate', 5, 2)->default(0);
            $table->boolean('prices_include_tax')->default(true);
            $table->jsonb('receipt_header')->nullable();
            $table->jsonb('receipt_footer')->nullable();
            $table->string('phone', 32)->nullable();
            $table->string('vat_number', 32)->nullable();
            $table->unsignedSmallInteger('receipt_width')->default(80);
            $table->timestamps();
        });

        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('code', 8);
            $table->string('address')->nullable();
            $table->timestamps();
            $table->unique(['tenant_id', 'code']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('tenant_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->after('tenant_id')->constrained()->nullOnDelete();
            $table->string('locale', 2)->default('en')->after('email');
            $table->string('pin')->nullable()->after('password');
            $table->boolean('is_active')->default(true);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('branch_id');
            $table->dropConstrainedForeignId('tenant_id');
            $table->dropColumn(['locale', 'pin', 'is_active']);
        });
        Schema::dropIfExists('branches');
        Schema::dropIfExists('tenants');
    }
};
