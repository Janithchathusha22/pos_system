<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoice_designs', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('description', 200)->nullable();
            $table->decimal('price_lkr', 10, 2)->default(0);
            $table->json('config');
            $table->string('background_path', 255)->nullable();
            $table->boolean('is_published')->default(false);
            // A private design belongs to exactly one shop or one Invoice Studio user.
            $table->boolean('is_private')->default(false);
            $table->foreignId('private_tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->foreignId('private_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // Bought (or free) designs. A shop owns a design as a whole; a studio user owns it personally.
        Schema::create('invoice_design_grants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoice_design_id')->constrained()->cascadeOnDelete();
            $table->foreignId('tenant_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['invoice_design_id', 'tenant_id']);
            $table->unique(['invoice_design_id', 'user_id']);
        });

        Schema::create('invoice_design_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoice_design_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('tenant_id')->nullable()->constrained()->cascadeOnDelete();
            $table->decimal('amount_lkr', 10, 2);
            $table->string('reference_no', 80)->nullable();
            $table->string('slip_path', 255)->nullable();
            $table->string('status', 16)->default('pending');
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->string('admin_note', 300)->nullable();
            $table->timestamps();
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_design_orders');
        Schema::dropIfExists('invoice_design_grants');
        Schema::dropIfExists('invoice_designs');
    }
};
