<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $table->string('pharmacy_license_no', 64)->nullable()->after('vat_number');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->string('brand_name', 160)->nullable()->after('name');
            $table->string('generic_name', 160)->nullable()->after('brand_name');
            $table->string('strength', 64)->nullable()->after('generic_name');
            $table->string('dosage_form', 24)->nullable()->after('strength');
            $table->string('rack_location', 32)->nullable()->after('dosage_form');
            $table->string('drug_schedule', 16)->default('otc')->after('rack_location');
            $table->boolean('requires_prescription')->default(false)->after('drug_schedule');
            $table->string('base_unit_name', 24)->default('tablet')->after('base_unit');
            $table->unsignedSmallInteger('units_per_card')->default(10)->after('base_unit_name');
            $table->unsignedSmallInteger('cards_per_box')->default(10)->after('units_per_card');
            $table->boolean('allow_loose_selling')->default(true)->after('cards_per_box');

            $table->index(['tenant_id', 'generic_name']);
            $table->index(['tenant_id', 'brand_name']);
            $table->index(['tenant_id', 'drug_schedule']);
        });

        Schema::create('product_batches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('grn_id')->nullable()->constrained()->nullOnDelete();
            $table->string('batch_no', 64);
            $table->date('mfg_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->decimal('cost_price_per_box', 14, 2)->default(0);
            $table->decimal('mrp_per_box', 14, 2)->default(0);
            $table->decimal('mrp_per_card', 14, 2)->default(0);
            $table->decimal('mrp_per_unit', 14, 2)->default(0);
            $table->decimal('qty_in_base_units', 14, 3)->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['branch_id', 'product_id', 'expiry_date']);
            $table->index(['tenant_id', 'branch_id', 'expiry_date']);
        });

        Schema::table('suppliers', function (Blueprint $table) {
            $table->string('company_name')->nullable()->after('name');
            $table->unsignedSmallInteger('credit_days')->default(30)->after('address');
            $table->decimal('balance_due', 14, 2)->default(0)->after('credit_days');
        });

        Schema::table('grns', function (Blueprint $table) {
            $table->date('due_date')->nullable()->after('total');
            $table->string('payment_status', 16)->default('unpaid')->after('due_date');
            $table->decimal('paid_amount', 14, 2)->default(0)->after('payment_status');
            $table->text('notes')->nullable()->after('paid_amount');
        });

        Schema::table('grn_items', function (Blueprint $table) {
            $table->foreignId('product_batch_id')->nullable()->after('product_variant_id')->constrained('product_batches')->nullOnDelete();
            $table->decimal('paid_qty', 14, 3)->default(0)->after('quantity');
            $table->decimal('free_bonus_qty', 14, 3)->default(0)->after('paid_qty');
            $table->string('unit_type', 16)->default('box')->after('free_bonus_qty');
            $table->decimal('unit_cost', 14, 2)->default(0)->after('cost_price');
            $table->decimal('mrp', 14, 2)->default(0)->after('unit_cost');
            $table->decimal('mrp_per_card', 14, 2)->default(0)->after('mrp');
            $table->decimal('mrp_per_unit', 14, 2)->default(0)->after('mrp_per_card');
        });

        Schema::create('supplier_returns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('return_no', 40);
            $table->string('reason', 64)->default('near_expiry');
            $table->string('status', 16)->default('completed');
            $table->decimal('total_value', 14, 2)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'created_at']);
        });

        Schema::create('supplier_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_return_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_batch_id')->constrained('product_batches')->cascadeOnDelete();
            $table->decimal('qty_in_base_units', 14, 3);
            $table->decimal('unit_cost', 14, 2)->default(0);
            $table->decimal('line_total', 14, 2)->default(0);
            $table->string('reason', 120)->nullable();
            $table->timestamps();
        });

        Schema::table('customers', function (Blueprint $table) {
            $table->unsignedSmallInteger('age')->nullable()->after('phone');
            $table->string('gender', 16)->nullable()->after('age');
            $table->string('nic_no', 32)->nullable()->after('gender');
            $table->text('allergies')->nullable()->after('nic_no');
            $table->text('chronic_conditions')->nullable()->after('allergies');
            $table->date('next_refill_date')->nullable()->after('chronic_conditions');
        });

        Schema::create('doctors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('slmc_reg_no', 40)->nullable();
            $table->string('specialization', 120)->nullable();
            $table->string('hospital', 120)->nullable();
            $table->string('phone', 32)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['tenant_id', 'slmc_reg_no']);
        });

        Schema::create('prescriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('patient_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('doctor_id')->nullable()->constrained('doctors')->nullOnDelete();
            $table->string('doctor_name_manual')->nullable();
            $table->string('slmc_no', 40)->nullable();
            $table->string('image_path')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('dispensed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'created_at']);
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->foreignId('prescription_id')->nullable()->after('customer_id')->constrained('prescriptions')->nullOnDelete();
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->foreignId('product_batch_id')->nullable()->after('product_variant_id')->constrained('product_batches')->nullOnDelete();
            $table->string('sold_unit_type', 16)->nullable()->after('unit_name');
            $table->decimal('sold_qty', 14, 3)->nullable()->after('quantity');
            $table->decimal('deducted_base_qty', 14, 3)->nullable()->after('sold_qty');
            $table->json('dosage_instruction_json')->nullable()->after('allocations');
        });

        Schema::create('controlled_drug_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sale_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('prescription_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_batch_id')->nullable()->constrained('product_batches')->nullOnDelete();
            $table->string('patient_name')->nullable();
            $table->string('patient_phone', 32)->nullable();
            $table->string('patient_nic', 32)->nullable();
            $table->string('doctor_name')->nullable();
            $table->string('slmc_no', 40)->nullable();
            $table->string('batch_no', 64)->nullable();
            $table->decimal('qty_in_base_units', 14, 3);
            $table->string('unit_label', 40)->nullable();
            $table->foreignId('dispensed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('dispensed_at');
            $table->timestamps();

            $table->index(['tenant_id', 'branch_id', 'dispensed_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('controlled_drug_logs');

        Schema::table('sale_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('product_batch_id');
            $table->dropColumn(['sold_unit_type', 'sold_qty', 'deducted_base_qty', 'dosage_instruction_json']);
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->dropConstrainedForeignId('prescription_id');
        });

        Schema::dropIfExists('prescriptions');
        Schema::dropIfExists('doctors');

        Schema::table('customers', function (Blueprint $table) {
            $table->dropColumn(['age', 'gender', 'nic_no', 'allergies', 'chronic_conditions', 'next_refill_date']);
        });

        Schema::dropIfExists('supplier_return_items');
        Schema::dropIfExists('supplier_returns');

        Schema::table('grn_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('product_batch_id');
            $table->dropColumn(['paid_qty', 'free_bonus_qty', 'unit_type', 'unit_cost', 'mrp', 'mrp_per_card', 'mrp_per_unit']);
        });

        Schema::table('grns', function (Blueprint $table) {
            $table->dropColumn(['due_date', 'payment_status', 'paid_amount', 'notes']);
        });

        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropColumn(['company_name', 'credit_days', 'balance_due']);
        });

        Schema::dropIfExists('product_batches');

        Schema::table('products', function (Blueprint $table) {
            $table->dropIndex(['tenant_id', 'generic_name']);
            $table->dropIndex(['tenant_id', 'brand_name']);
            $table->dropIndex(['tenant_id', 'drug_schedule']);
            $table->dropColumn([
                'brand_name', 'generic_name', 'strength', 'dosage_form', 'rack_location',
                'drug_schedule', 'requires_prescription', 'base_unit_name', 'units_per_card',
                'cards_per_box', 'allow_loose_selling',
            ]);
        });

        Schema::table('tenants', function (Blueprint $table) {
            $table->dropColumn('pharmacy_license_no');
        });
    }
};
