<?php

namespace Database\Factories;

use App\Models\Tenant;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Tenant>
 */
class TenantFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->company(),
            'industry' => 'grocery',
            'features' => config('industries.presets.grocery.features'),
            'default_locale' => 'en',
            'vat_rate' => 18,
            'sscl_rate' => 0,
            'service_charge_rate' => 0,
            'prices_include_tax' => true,
        ];
    }

    public function industry(string $industry): static
    {
        return $this->state(fn () => [
            'industry' => $industry,
            'features' => config("industries.presets.{$industry}.features"),
            ...config("industries.presets.{$industry}.settings"),
        ]);
    }
}
