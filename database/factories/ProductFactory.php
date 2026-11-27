<?php

namespace Database\Factories;

use App\Models\Product;
use App\Models\Tenant;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = ucfirst(fake()->unique()->words(2, true));

        return [
            'tenant_id' => Tenant::factory(),
            'name' => ['en' => $name, 'si' => null, 'ta' => null],
            'sku' => strtoupper(fake()->unique()->bothify('SKU-####')),
            'barcode' => fake()->unique()->ean13(),
            'type' => 'standard',
            'base_unit' => 'pcs',
            'cost_price' => 80,
            'sell_price' => 100,
            'track_stock' => true,
            'is_taxable' => true,
        ];
    }

    public function type(string $type): static
    {
        return $this->state(fn () => [
            'type' => $type,
            'track_stock' => ! in_array($type, ['service', 'recipe'], true),
        ]);
    }
}
