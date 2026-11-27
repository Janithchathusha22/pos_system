<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantOnboarding;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected static ?string $password;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
            'locale' => 'en',
        ];
    }

    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }

    /**
     * A user belonging to the given (or a new) tenant, with a branch and role.
     */
    public function forTenant(?Tenant $tenant = null, string $role = 'owner'): static
    {
        return $this->state(function () use ($tenant) {
            $tenant ??= Tenant::factory()->create();
            $branch = Branch::withoutGlobalScopes()->firstOrCreate(
                ['tenant_id' => $tenant->id, 'code' => 'MAIN'],
                ['name' => 'Main Branch'],
            );

            return ['tenant_id' => $tenant->id, 'branch_id' => $branch->id, 'pin' => '1234'];
        })->afterCreating(function (User $user) use ($role) {
            TenantOnboarding::ensureRolesExist();
            $user->assignRole($role);
        });
    }
}
