<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('pc_build_quotes')) {
            Schema::create('pc_build_quotes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('quote_no', 40);
            $table->string('customer_name')->nullable();
            $table->string('customer_phone', 32)->nullable();
            $table->string('build_title', 160);
            $table->json('items');
            $table->unsignedSmallInteger('estimated_wattage')->default(0);
            $table->json('compatibility_notes')->nullable();
            $table->decimal('subtotal', 14, 2)->default(0);
            $table->decimal('assembly_fee', 14, 2)->default(0);
            $table->decimal('discount', 14, 2)->default(0);
            $table->decimal('total', 14, 2)->default(0);
            $table->string('status', 20)->default('sent');
            $table->date('valid_until')->nullable();
            $table->foreignId('converted_sale_id')->nullable()->constrained('sales')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'created_at']);
            });
        }

        if (! Schema::hasTable('repair_jobs')) {
            Schema::create('repair_jobs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('job_no', 40);
            $table->string('customer_name');
            $table->string('customer_phone', 32)->nullable();
            $table->string('device_type', 40)->default('Laptop');
            $table->string('device_brand_model', 160);
            $table->string('device_serial', 64)->nullable();
            $table->string('accessories_received', 255)->nullable();
            $table->text('reported_issue');
            $table->text('diagnosis_notes')->nullable();
            $table->string('status', 24)->default('received');
            $table->decimal('estimated_cost', 14, 2)->default(0);
            $table->decimal('final_cost', 14, 2)->default(0);
            $table->decimal('advance_paid', 14, 2)->default(0);
            $table->date('promised_date')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->foreignId('sale_id')->nullable()->constrained('sales')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'status']);
            });
        }

        if (! Schema::hasTable('warranty_claims')) {
            Schema::create('warranty_claims', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('serial_number_id')->nullable()->constrained('serial_numbers')->nullOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('claim_no', 40);
            $table->string('serial_number', 64);
            $table->string('customer_name')->nullable();
            $table->string('customer_phone', 32)->nullable();
            $table->text('fault_description');
            $table->string('status', 24)->default('received');
            $table->text('resolution_notes')->nullable();
            $table->string('replacement_serial', 64)->nullable();
            $table->date('purchased_at')->nullable();
            $table->date('warranty_expires_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'serial_number']);
            $table->index(['tenant_id', 'branch_id', 'status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('warranty_claims');
        Schema::dropIfExists('repair_jobs');
        Schema::dropIfExists('pc_build_quotes');
    }
};
