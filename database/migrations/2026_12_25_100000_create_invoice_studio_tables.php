<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoice_profiles', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('business_name', 140);
            $table->string('profession', 32)->default('general');
            $table->string('heading', 120)->default('INVOICE');
            $table->string('subheading', 180)->nullable();
            $table->string('phone', 40)->nullable();
            $table->string('email', 120)->nullable();
            $table->string('website', 140)->nullable();
            $table->text('address')->nullable();
            $table->string('tax_no', 64)->nullable();
            $table->string('logo_path', 255)->nullable();
            $table->string('header_image_path', 255)->nullable();
            $table->string('signature_image_path', 255)->nullable();
            $table->string('template', 24)->default('modern');
            $table->string('primary_color', 20)->default('#0f6a5c');
            $table->string('secondary_color', 20)->default('#f0fdfa');
            $table->string('header_style', 20)->default('solid');
            $table->text('bank_details')->nullable();
            $table->text('default_terms')->nullable();
            $table->string('default_footer', 300)->nullable();
            $table->string('invoice_prefix', 16)->default('INV');
            $table->unsignedInteger('next_number')->default(1);
            $table->string('currency', 6)->default('LKR');
            $table->string('default_locale', 4)->default('en');
            $table->boolean('show_logo')->default(true);
            $table->boolean('show_header_image')->default(true);
            $table->boolean('show_signature')->default(true);
            $table->timestamps();
        });

        Schema::create('invoice_subscriptions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('plan_code', 32)->default('free');
            $table->unsignedInteger('invoice_limit')->default(3);
            $table->unsignedInteger('invoices_used')->default(0);
            $table->unsignedInteger('lifetime_invoices_issued')->default(0);
            $table->string('status', 24)->default('active');
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->unsignedBigInteger('last_order_id')->nullable();
            $table->timestamps();
        });

        Schema::create('invoice_plan_orders', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('plan_code', 32);
            $table->decimal('amount_lkr', 10, 2);
            $table->unsignedInteger('invoice_limit');
            $table->unsignedSmallInteger('duration_days')->default(30);
            $table->string('payment_method', 32)->default('bank_transfer');
            $table->string('reference_no', 80)->nullable();
            $table->string('slip_path', 255)->nullable();
            $table->string('note', 300)->nullable();
            $table->string('status', 24)->default('pending');
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->string('admin_note', 300)->nullable();
            $table->timestamps();
            $table->index(['status', 'created_at']);
        });

        Schema::create('standalone_invoices', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('invoice_no', 40);
            $table->string('public_token', 40)->unique();
            $table->string('status', 20)->default('draft');
            $table->string('profession', 32)->default('general');
            $table->string('locale', 4)->default('en');
            $table->string('currency', 6)->default('LKR');
            $table->date('issue_date');
            $table->date('due_date')->nullable();
            $table->date('event_date')->nullable();
            $table->string('event_venue', 160)->nullable();
            $table->string('client_name', 140);
            $table->string('client_phone', 40)->nullable();
            $table->string('client_email', 120)->nullable();
            $table->text('client_address')->nullable();
            $table->string('heading', 120)->default('INVOICE');
            $table->string('template', 24)->default('modern');
            $table->string('primary_color', 20)->default('#0f6a5c');
            $table->string('header_style', 20)->default('solid');
            $table->json('branding_snapshot')->nullable();
            $table->decimal('subtotal', 12, 2)->default(0);
            $table->string('discount_type', 12)->default('fixed');
            $table->decimal('discount_value', 12, 2)->default(0);
            $table->decimal('discount_amount', 12, 2)->default(0);
            $table->decimal('tax_rate', 5, 2)->default(0);
            $table->decimal('tax_amount', 12, 2)->default(0);
            $table->decimal('total', 12, 2)->default(0);
            $table->decimal('advance_paid', 12, 2)->default(0);
            $table->decimal('balance_due', 12, 2)->default(0);
            $table->text('notes')->nullable();
            $table->text('terms')->nullable();
            $table->timestamp('issued_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'status']);
            $table->index(['user_id', 'invoice_no']);
        });

        Schema::create('standalone_invoice_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('standalone_invoice_id')->constrained()->cascadeOnDelete();
            $table->string('title', 180);
            $table->string('description', 300)->nullable();
            $table->decimal('quantity', 10, 2)->default(1);
            $table->string('unit', 24)->default('pcs');
            $table->decimal('unit_price', 12, 2)->default(0);
            $table->decimal('line_total', 12, 2)->default(0);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('standalone_invoice_items');
        Schema::dropIfExists('standalone_invoices');
        Schema::dropIfExists('invoice_plan_orders');
        Schema::dropIfExists('invoice_subscriptions');
        Schema::dropIfExists('invoice_profiles');
    }
};
