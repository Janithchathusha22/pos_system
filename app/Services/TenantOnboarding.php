<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Category;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;
use Spatie\Permission\Models\Role;

/**
 * Creates a shop from an industry preset: tenant + feature flags, main branch, owner account and starter categories.
 */
class TenantOnboarding
{
    /**
     * @param  array{shop_name: string, industry: string, locale: string, owner_name: string, email: string, password: string, phone?: string|null}  $data
     */
    public function onboard(array $data): User
    {
        $preset = config("industries.presets.{$data['industry']}");

        if ($preset === null) {
            throw new InvalidArgumentException("Unknown industry preset [{$data['industry']}].");
        }

        return DB::transaction(function () use ($data, $preset): User {
            static::ensureRolesExist();

            $tenant = Tenant::create([
                'name' => $data['shop_name'],
                'industry' => $data['industry'],
                'features' => $preset['features'],
                'default_locale' => $data['locale'],
                'phone' => $data['phone'] ?? null,
                'pharmacy_license_no' => $data['pharmacy_license_no'] ?? null,
                'receipt_header' => ['en' => $data['shop_name'], 'si' => $data['shop_name'], 'ta' => $data['shop_name']],
                'receipt_footer' => [
                    'en' => 'Thank you! Come again.',
                    'si' => 'ස්තූතියි! නැවත එන්න.',
                    'ta' => 'நன்றி! மீண்டும் வருக.',
                ],
                ...(Schema::hasColumn('tenants', 'plan') ? [
                    'plan' => 'trial',
                    'subscription_status' => 'trial',
                    'subscription_expires_at' => now()->addDays(14)->toDateString(),
                ] : []),
                ...$preset['settings'],
            ]);

            $branch = Branch::create(['tenant_id' => $tenant->id, 'name' => 'Main Branch', 'code' => 'MAIN']);

            foreach ($preset['categories'] as $index => $name) {
                Category::create(['tenant_id' => $tenant->id, 'name' => $name, 'sort_order' => $index]);
            }

            $owner = User::create([
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'name' => $data['owner_name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'locale' => $data['locale'],
                'pin' => '1234',
            ]);
            $owner->assignRole('owner');

            return $owner;
        });
    }

    public static function ensureRolesExist(): void
    {
        foreach (User::ROLES as $role) {
            Role::findOrCreate($role, 'web');
        }
    }
}
