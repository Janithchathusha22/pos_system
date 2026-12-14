<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('sale_returns')) {
            Schema::create('sale_returns', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('sale_id')->constrained()->cascadeOnDelete();
                $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('return_no', 40);
                $table->string('refund_method', 24)->default('cash');
                $table->decimal('refund_total', 14, 2)->default(0);
                $table->string('reason', 255);
                $table->boolean('restock')->default(true);
                $table->timestamps();

                $table->index(['tenant_id', 'branch_id', 'created_at']);
                $table->index(['sale_id']);
            });
        }

        if (! Schema::hasTable('sale_return_items')) {
            Schema::create('sale_return_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('sale_return_id')->constrained()->cascadeOnDelete();
                $table->foreignId('sale_item_id')->constrained()->cascadeOnDelete();
                $table->foreignId('product_id')->constrained()->cascadeOnDelete();
                $table->decimal('quantity', 12, 3);
                $table->decimal('base_quantity', 12, 3);
                $table->decimal('refund_amount', 14, 2);
                $table->json('returned_serials')->nullable();
                $table->boolean('restocked')->default(true);
                $table->timestamps();

                $table->index(['sale_item_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_return_items');
        Schema::dropIfExists('sale_returns');
    }
};
