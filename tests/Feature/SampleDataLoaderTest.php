<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Expense;
use App\Models\PcBuildQuote;
use App\Models\Product;
use App\Models\RepairJob;
use App\Models\SerialNumber;
use App\Models\User;
use App\Models\WarrantyClaim;
use App\Services\TenantOnboarding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SampleDataLoaderTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_can_load_sample_data_for_computer_shop_idempotently_and_cashier_is_forbidden(): void
    {
        $owner = app(TenantOnboarding::class)->onboard([
            'shop_name' => 'macbook',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'janith',
            'email' => 'janith@macbook.test',
            'password' => 'password',
        ]);

        $cashier = User::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'name' => 'Tech Cashier',
            'email' => 'cashier@macbook.test',
            'password' => 'password',
        ]);
        $cashier->assignRole('cashier');

        $this->actingAs($cashier)
            ->post('/settings/sample-data')
            ->assertForbidden();

        $this->actingAs($owner)
            ->post('/settings/sample-data')
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertGreaterThanOrEqual(10, Product::where('tenant_id', $owner->tenant_id)->count());
        $this->assertGreaterThan(0, SerialNumber::where('branch_id', $owner->branch_id)->count());
        $this->assertSame(1, PcBuildQuote::where('tenant_id', $owner->tenant_id)->count());
        $this->assertSame(3, RepairJob::where('tenant_id', $owner->tenant_id)->count());
        $this->assertSame(1, WarrantyClaim::where('tenant_id', $owner->tenant_id)->count());
        $this->assertSame(3, Expense::where('tenant_id', $owner->tenant_id)->count());
        $this->assertTrue(AuditLog::where('action', 'sample_data.loaded')->exists());

        $countBeforeSecondClick = Product::where('tenant_id', $owner->tenant_id)->count();

        // Clicking a second time is safe and idempotent (no duplicate SKUs / serials crash)
        $this->actingAs($owner)
            ->post('/settings/sample-data')
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame($countBeforeSecondClick, Product::where('tenant_id', $owner->tenant_id)->count());
    }
}
