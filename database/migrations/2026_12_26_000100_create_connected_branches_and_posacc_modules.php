<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Upgrade branches for connected network management
        Schema::table('branches', function (Blueprint $table): void {
            if (! Schema::hasColumn('branches', 'phone')) {
                $table->string('phone', 32)->nullable()->after('address');
            }
            if (! Schema::hasColumn('branches', 'is_main')) {
                $table->boolean('is_main')->default(false)->after('phone');
            }
            if (! Schema::hasColumn('branches', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('is_main');
            }
        });

        // 2. Inter-Branch Stock Transfers
        if (! Schema::hasTable('branch_transfers')) {
            Schema::create('branch_transfers', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->string('transfer_no', 32);
                $table->foreignId('from_branch_id')->constrained('branches')->cascadeOnDelete();
                $table->foreignId('to_branch_id')->constrained('branches')->cascadeOnDelete();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('status', 20)->default('in_transit'); // in_transit | received | cancelled
                $table->decimal('total_cost', 14, 2)->default(0);
                $table->string('notes', 300)->nullable();
                $table->timestamp('dispatched_at')->nullable();
                $table->timestamp('received_at')->nullable();
                $table->timestamps();
                $table->index(['tenant_id', 'status']);
                $table->index(['to_branch_id', 'status']);
            });
        }

        if (! Schema::hasTable('branch_transfer_items')) {
            Schema::create('branch_transfer_items', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('branch_transfer_id')->constrained()->cascadeOnDelete();
                $table->foreignId('product_id')->constrained()->cascadeOnDelete();
                $table->foreignId('product_variant_id')->nullable()->constrained()->nullOnDelete();
                $table->decimal('quantity', 14, 3);
                $table->decimal('cost_price', 14, 2)->default(0);
                $table->json('serials')->nullable();
                $table->string('batch_no', 64)->nullable();
                $table->date('expiry_date')->nullable();
                $table->timestamps();
            });
        }

        // 3. Cheques & Post-Dated Cheques (PDC) Register
        if (! Schema::hasTable('cheques')) {
            Schema::create('cheques', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->nullable()->constrained()->nullOnDelete();
                $table->string('direction', 16)->default('received'); // received (customer) | issued (supplier)
                $table->string('cheque_no', 64);
                $table->string('bank_name', 120);
                $table->string('bank_branch', 120)->nullable();
                $table->date('cheque_date');
                $table->decimal('amount', 14, 2);
                $table->string('status', 20)->default('pending'); // pending | deposited | realized | bounced | cancelled
                $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('grn_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
                $table->string('notes', 300)->nullable();
                $table->string('bounced_reason', 255)->nullable();
                $table->timestamp('cleared_at')->nullable();
                $table->timestamps();
                $table->index(['tenant_id', 'direction', 'status']);
                $table->index(['tenant_id', 'cheque_date']);
            });
        }

        // 4. Manufacturing & Assembly Builds
        Schema::table('products', function (Blueprint $table): void {
            if (! Schema::hasColumn('products', 'auto_build')) {
                $table->boolean('auto_build')->default(false)->after('send_to_kitchen');
            }
            if (! Schema::hasColumn('products', 'assembly_overhead_cost')) {
                $table->decimal('assembly_overhead_cost', 14, 2)->default(0)->after('cost_price');
            }
        });

        if (! Schema::hasTable('manufacturing_builds')) {
            Schema::create('manufacturing_builds', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->string('build_no', 32);
                $table->foreignId('product_id')->constrained()->cascadeOnDelete();
                $table->decimal('quantity_built', 14, 3);
                $table->decimal('materials_cost', 14, 2)->default(0);
                $table->decimal('overhead_cost', 14, 2)->default(0);
                $table->decimal('total_cost', 14, 2)->default(0);
                $table->decimal('unit_cost', 14, 2)->default(0);
                $table->boolean('is_auto_build')->default(false);
                $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
                $table->string('notes', 300)->nullable();
                $table->timestamp('built_at')->nullable();
                $table->timestamps();
                $table->index(['tenant_id', 'branch_id', 'built_at']);
            });
        }

        if (! Schema::hasTable('manufacturing_build_items')) {
            Schema::create('manufacturing_build_items', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('manufacturing_build_id')->constrained()->cascadeOnDelete();
                $table->foreignId('ingredient_id')->constrained('products')->cascadeOnDelete();
                $table->decimal('quantity_used', 14, 4);
                $table->decimal('unit_cost', 14, 2)->default(0);
                $table->decimal('line_cost', 14, 2)->default(0);
                $table->timestamps();
            });
        }

        // 5. Shipping, Delivery & Job Dispatch
        if (! Schema::hasTable('shipping_jobs')) {
            Schema::create('shipping_jobs', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->string('job_no', 32);
                $table->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
                $table->string('recipient_name', 140);
                $table->string('recipient_phone', 40)->nullable();
                $table->text('delivery_address');
                $table->string('courier_service', 120)->nullable();
                $table->string('tracking_no', 80)->nullable();
                $table->string('vehicle_or_rider', 120)->nullable();
                $table->decimal('delivery_charge', 14, 2)->default(0);
                $table->decimal('cod_amount', 14, 2)->default(0);
                $table->decimal('shipping_expense', 14, 2)->default(0);
                $table->string('status', 20)->default('pending'); // pending | packed | dispatched | delivered | returned
                $table->timestamp('dispatched_at')->nullable();
                $table->timestamp('delivered_at')->nullable();
                $table->string('notes', 300)->nullable();
                $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
                $table->timestamps();
                $table->index(['tenant_id', 'branch_id', 'status']);
            });
        }

        // 6. GRN Discount + Free Bonus Qty (for all shops) + Sales Rep & Meter on Sales
        Schema::table('grns', function (Blueprint $table): void {
            if (! Schema::hasColumn('grns', 'subtotal')) {
                $table->decimal('subtotal', 14, 2)->default(0)->after('supplier_invoice');
            }
            if (! Schema::hasColumn('grns', 'discount')) {
                $table->decimal('discount', 14, 2)->default(0)->after('subtotal');
            }
        });

        Schema::table('grn_items', function (Blueprint $table): void {
            if (! Schema::hasColumn('grn_items', 'free_bonus_qty')) {
                $table->decimal('free_bonus_qty', 14, 3)->default(0)->after('quantity');
            }
            if (! Schema::hasColumn('grn_items', 'new_sell_price')) {
                $table->decimal('new_sell_price', 14, 2)->nullable()->after('cost_price');
            }
        });

        Schema::table('sales', function (Blueprint $table): void {
            if (! Schema::hasColumn('sales', 'sales_rep_id')) {
                $table->foreignId('sales_rep_id')->nullable()->after('user_id')->constrained('users')->nullOnDelete();
            }
            if (! Schema::hasColumn('sales', 'meter_reading')) {
                $table->string('meter_reading', 40)->nullable()->after('notes');
            }
            if (! Schema::hasColumn('sales', 'next_meter_reading')) {
                $table->string('next_meter_reading', 40)->nullable()->after('meter_reading');
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shipping_jobs');
        Schema::dropIfExists('manufacturing_build_items');
        Schema::dropIfExists('manufacturing_builds');
        Schema::dropIfExists('cheques');
        Schema::dropIfExists('branch_transfer_items');
        Schema::dropIfExists('branch_transfers');
    }
};
