<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The platform's own developer app at Uber Eats. One app serves every shop.
        Schema::create('delivery_platforms', function (Blueprint $table) {
            $table->id();
            $table->string('platform', 16)->unique();
            $table->string('environment', 16)->default('sandbox');
            $table->text('credentials');
            $table->boolean('is_enabled')->default(false);
            $table->timestamps();
        });

        // Permission given by a super admin: this branch may take orders from this platform.
        Schema::create('delivery_connections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('platform', 16);
            $table->string('external_store_id', 64)->nullable();
            $table->boolean('is_allowed')->default(true);
            $table->timestamps();
            $table->unique(['branch_id', 'platform']);
            $table->unique(['platform', 'external_store_id']);
        });

        Schema::create('delivery_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
            $table->string('platform', 16);
            // Null for orders typed in by the shop.
            $table->string('external_id', 64)->nullable();
            $table->string('display_no', 40);
            $table->string('status', 16)->default('new');
            $table->string('customer_name', 120)->nullable();
            $table->string('customer_phone', 40)->nullable();
            $table->jsonb('items')->nullable();
            $table->decimal('total', 14, 2)->default(0);
            $table->string('note', 500)->nullable();
            $table->string('error', 300)->nullable();
            $table->uuid('bill_key');
            $table->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('kitchen_order_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('handled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('placed_at')->nullable();
            $table->timestamps();
            $table->unique(['platform', 'external_id']);
            $table->index(['branch_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('delivery_orders');
        Schema::dropIfExists('delivery_connections');
        Schema::dropIfExists('delivery_platforms');
    }
};
