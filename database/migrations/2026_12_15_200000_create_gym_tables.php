<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('gym_members')) {
            Schema::create('gym_members', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
                $table->string('member_code', 32);
                $table->string('full_name', 120);
                $table->string('phone', 32)->nullable();
                $table->string('email', 160)->nullable();
                $table->string('nic_no', 32)->nullable();
                $table->string('gender', 16)->nullable();
                $table->date('date_of_birth')->nullable();
                $table->string('emergency_contact', 64)->nullable();
                $table->string('blood_group', 12)->nullable();
                $table->decimal('height_cm', 5, 1)->nullable();
                $table->decimal('weight_kg', 5, 1)->nullable();
                $table->text('medical_notes')->nullable();
                $table->string('plan_name', 64)->default('Monthly');
                $table->decimal('plan_fee', 12, 2)->default(0);
                $table->unsignedInteger('plan_days')->default(30);
                $table->date('join_date');
                $table->date('membership_start');
                $table->date('membership_expiry');
                $table->date('next_payment_due')->nullable();
                $table->string('status', 24)->default('active'); // active, frozen, expired
                $table->string('biometric_template_id', 64)->nullable();
                $table->string('rfid_card_uid', 64)->nullable();
                $table->string('portal_pin', 120)->nullable();
                $table->timestamp('last_check_in_at')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->unique(['tenant_id', 'member_code']);
                $table->index(['tenant_id', 'branch_id', 'status']);
                $table->index(['tenant_id', 'biometric_template_id']);
                $table->index(['tenant_id', 'rfid_card_uid']);
            });
        }

        if (! Schema::hasTable('gym_schedules')) {
            Schema::create('gym_schedules', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('gym_member_id')->nullable()->constrained('gym_members')->nullOnDelete();
                $table->string('title', 140);
                $table->string('schedule_type', 32)->default('workout_plan'); // workout_plan, group_class, personal_training
                $table->string('trainer_name', 100)->nullable();
                $table->string('day_of_week', 24)->default('monday'); // monday..sunday, daily
                $table->string('start_time', 16)->nullable();
                $table->string('end_time', 16)->nullable();
                $table->json('exercises_json')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->index(['tenant_id', 'branch_id', 'day_of_week']);
            });
        }

        if (! Schema::hasTable('gym_iot_devices')) {
            Schema::create('gym_iot_devices', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->string('name', 120);
                $table->string('device_type', 32)->default('fingerprint'); // fingerprint, rfid, face_id, turnstile, qr_kiosk
                $table->string('device_uid', 64);
                $table->string('ip_address', 64)->nullable();
                $table->string('api_token', 80)->unique();
                $table->string('status', 24)->default('online'); // online, offline
                $table->timestamp('last_ping_at')->nullable();
                $table->json('meta')->nullable();
                $table->timestamps();

                $table->unique(['tenant_id', 'device_uid']);
            });
        }

        if (! Schema::hasTable('gym_attendances')) {
            Schema::create('gym_attendances', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('gym_member_id')->constrained('gym_members')->cascadeOnDelete();
                $table->foreignId('gym_iot_device_id')->nullable()->constrained('gym_iot_devices')->nullOnDelete();
                $table->timestamp('check_in_at');
                $table->timestamp('check_out_at')->nullable();
                $table->string('auth_method', 24)->default('fingerprint'); // fingerprint, rfid, face_id, qr, manual
                $table->boolean('access_granted')->default(true);
                $table->string('denial_reason', 160)->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'branch_id', 'check_in_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('gym_attendances');
        Schema::dropIfExists('gym_iot_devices');
        Schema::dropIfExists('gym_schedules');
        Schema::dropIfExists('gym_members');
    }
};
