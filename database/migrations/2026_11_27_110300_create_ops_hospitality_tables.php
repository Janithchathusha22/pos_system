<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Hospitality & Vertical Ops module (svc-ops-hospitality bounded context).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('restaurant_tables', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('name', 32);
            $table->string('zone', 32)->default('Main');
            $table->unsignedTinyInteger('seats')->default(4);
            $table->string('status', 16)->default('available');
            $table->jsonb('open_order')->nullable();
            $table->timestamps();
        });

        Schema::create('kitchen_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->foreignId('restaurant_table_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('kot_no', 32);
            $table->string('order_type', 16)->default('dine_in');
            $table->string('status', 16)->default('pending');
            $table->jsonb('items');
            $table->timestamp('ready_at')->nullable();
            $table->timestamps();
            $table->index(['branch_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('kitchen_orders');
        Schema::dropIfExists('restaurant_tables');
    }
};
