<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $table->json('blocked_features')->nullable();
            $table->decimal('monthly_fee', 12, 2)->default(0);
            $table->date('subscription_starts_at')->nullable();
        });

        // tenant_id = null is the platform (super admin) gateway.
        Schema::create('sms_gateways', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->unique()->constrained()->cascadeOnDelete();
            $table->string('provider', 24);
            $table->string('sender_id', 32)->nullable();
            $table->text('credentials');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('sms_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('sent_via', 12);
            $table->string('kind', 24);
            $table->string('recipient', 32);
            $table->text('message');
            $table->string('status', 12);
            $table->string('error', 255)->nullable();
            $table->timestamps();
            $table->index(['tenant_id', 'sent_via']);
        });

        Schema::create('subscription_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->decimal('amount', 12, 2);
            $table->unsignedSmallInteger('months')->default(1);
            $table->date('period_start');
            $table->date('period_end');
            $table->string('note', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('subscription_reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 16);
            $table->date('expires_on');
            $table->string('status', 12)->default('pending');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamps();
            $table->unique(['tenant_id', 'kind', 'expires_on']);
        });

        Schema::create('tenant_notices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('message', 500);
            $table->timestamp('dismissed_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['tenant_notices', 'subscription_reminders', 'subscription_payments', 'sms_messages', 'sms_gateways'] as $table) {
            Schema::dropIfExists($table);
        }

        Schema::table('tenants', function (Blueprint $table) {
            $table->dropColumn(['blocked_features', 'monthly_fee', 'subscription_starts_at']);
        });
    }
};
