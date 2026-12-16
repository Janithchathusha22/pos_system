<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('doctor_sessions')) {
            Schema::create('doctor_sessions', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('doctor_id')->constrained()->cascadeOnDelete();
                $table->string('title');
                $table->date('session_date');
                $table->string('start_time', 10);
                $table->string('end_time', 10);
                $table->string('room_no', 40)->nullable();
                $table->decimal('doctor_fee', 12, 2)->default(1500);
                $table->decimal('clinic_fee', 12, 2)->default(500);
                $table->unsignedInteger('max_tokens')->default(25);
                $table->string('status', 20)->default('scheduled');
                $table->timestamps();

                $table->index(['branch_id', 'session_date']);
            });
        }

        if (! Schema::hasTable('clinic_appointments')) {
            Schema::create('clinic_appointments', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('doctor_session_id')->constrained('doctor_sessions')->cascadeOnDelete();
                $table->foreignId('doctor_id')->constrained()->cascadeOnDelete();
                $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
                $table->string('appointment_no', 40);
                $table->string('patient_code', 30);
                $table->string('patient_name');
                $table->string('patient_phone', 32);
                $table->unsignedSmallInteger('patient_age')->nullable();
                $table->string('patient_gender', 16)->nullable();
                $table->date('appointment_date');
                $table->unsignedInteger('token_no');
                $table->string('status', 24)->default('booked');
                $table->string('payment_status', 20)->default('unpaid');
                $table->decimal('total_fee', 12, 2)->default(0);
                $table->string('source', 20)->default('counter');
                $table->text('notes')->nullable();
                $table->timestamp('checked_in_at')->nullable();
                $table->timestamps();

                $table->index(['doctor_session_id', 'token_no']);
                $table->index(['branch_id', 'appointment_date']);
            });
        }

        if (! Schema::hasTable('clinic_consultations')) {
            Schema::create('clinic_consultations', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('clinic_appointment_id')->nullable()->constrained('clinic_appointments')->nullOnDelete();
                $table->foreignId('doctor_id')->constrained()->cascadeOnDelete();
                $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
                $table->string('consultation_no', 40);
                $table->string('patient_code', 30)->nullable();
                $table->string('patient_name');
                $table->json('vitals_json')->nullable();
                $table->text('symptoms')->nullable();
                $table->text('diagnosis');
                $table->json('medications_json')->nullable();
                $table->text('lab_notes')->nullable();
                $table->date('follow_up_date')->nullable();
                $table->timestamp('consulted_at');
                $table->timestamps();

                $table->index(['branch_id', 'consulted_at']);
            });
        }

        if (! Schema::hasTable('salon_stylists')) {
            Schema::create('salon_stylists', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->string('name');
                $table->string('phone', 32)->nullable();
                $table->string('specialty')->nullable();
                $table->decimal('commission_rate', 5, 2)->default(20);
                $table->string('working_hours', 60)->nullable()->default('09:00 - 19:00');
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->index(['branch_id', 'is_active']);
            });
        }

        if (! Schema::hasTable('salon_appointments')) {
            Schema::create('salon_appointments', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('salon_stylist_id')->nullable()->constrained('salon_stylists')->nullOnDelete();
                $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
                $table->string('booking_no', 40);
                $table->string('client_name');
                $table->string('client_phone', 32);
                $table->string('service_name');
                $table->date('appointment_date');
                $table->string('start_time', 10);
                $table->string('end_time', 10);
                $table->unsignedSmallInteger('duration_minutes')->default(45);
                $table->decimal('price', 12, 2)->default(0);
                $table->decimal('commission_amount', 12, 2)->default(0);
                $table->string('status', 24)->default('booked');
                $table->string('payment_status', 20)->default('unpaid');
                $table->string('source', 20)->default('counter');
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['branch_id', 'appointment_date']);
                $table->index(['salon_stylist_id', 'appointment_date']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('salon_appointments');
        Schema::dropIfExists('salon_stylists');
        Schema::dropIfExists('clinic_consultations');
        Schema::dropIfExists('clinic_appointments');
        Schema::dropIfExists('doctor_sessions');
    }
};
