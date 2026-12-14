<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('expenses')) {
            Schema::create('expenses', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
                $table->foreignId('branch_id')->constrained()->cascadeOnDelete();
                $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('cash_shift_id')->nullable()->constrained()->nullOnDelete();
                $table->date('expense_date');
                $table->string('category', 48);
                $table->string('title', 160);
                $table->decimal('amount', 14, 2);
                $table->string('payment_method', 24)->default('cash');
                $table->string('reference', 64)->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'branch_id', 'expense_date']);
                $table->index(['tenant_id', 'category']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
    }
};
