<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('vehicles')) {
            Schema::create('vehicles', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->string('registration_no', 32);
                $table->string('make_model', 120);
                $table->string('vehicle_type', 32)->default('car');
                $table->string('fuel_type', 24)->default('petrol');
                $table->string('transmission', 16)->default('auto');
                $table->string('color', 40)->nullable();
                $table->unsignedSmallInteger('year')->nullable();
                $table->decimal('daily_rate', 12, 2)->default(0);
                $table->decimal('extra_km_rate', 10, 2)->default(0);
                $table->unsignedInteger('km_limit_per_day')->default(100);
                $table->decimal('deposit_amount', 12, 2)->default(0);
                $table->unsignedInteger('odometer_km')->default(0);
                $table->string('status', 24)->default('available'); // available, rented, maintenance
                $table->date('insurance_expiry')->nullable();
                $table->date('revenue_license_expiry')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->unique(['tenant_id', 'registration_no']);
                $table->index(['tenant_id', 'branch_id', 'status']);
            });
        }

        if (! Schema::hasTable('vehicle_rentals')) {
            Schema::create('vehicle_rentals', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('vehicle_id')->constrained('vehicles')->cascadeOnDelete();
                $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
                $table->string('rental_no', 32);
                $table->string('customer_name', 120);
                $table->string('customer_phone', 32)->nullable();
                $table->string('customer_nic', 32)->nullable();
                $table->string('driving_license_no', 40)->nullable();
                $table->date('start_date');
                $table->date('expected_return_date');
                $table->date('actual_return_date')->nullable();
                $table->unsignedInteger('rental_days')->default(1);
                $table->unsignedInteger('start_odometer_km')->default(0);
                $table->unsignedInteger('end_odometer_km')->nullable();
                $table->unsignedInteger('km_limit_per_day')->default(100);
                $table->decimal('daily_rate', 12, 2)->default(0);
                $table->decimal('extra_km_rate', 10, 2)->default(0);
                $table->decimal('extra_km_charge', 12, 2)->default(0);
                $table->decimal('damage_charge', 12, 2)->default(0);
                $table->decimal('security_deposit', 12, 2)->default(0);
                $table->decimal('advance_paid', 12, 2)->default(0);
                $table->decimal('total_amount', 12, 2)->default(0);
                $table->string('status', 24)->default('active'); // reserved, active, returned, cancelled
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->unique(['tenant_id', 'rental_no']);
                $table->index(['tenant_id', 'branch_id', 'status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicle_rentals');
        Schema::dropIfExists('vehicles');
    }
};
