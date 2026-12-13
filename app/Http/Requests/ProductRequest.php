<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isManager();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $tenantId = $this->user()->tenant_id;

        return [
            'name.en' => ['required', 'string', 'max:160'],
            'name.si' => ['nullable', 'string', 'max:160'],
            'name.ta' => ['nullable', 'string', 'max:160'],
            'brand_name' => ['nullable', 'string', 'max:160'],
            'generic_name' => ['nullable', 'string', 'max:160'],
            'strength' => ['nullable', 'string', 'max:64'],
            'dosage_form' => ['nullable', Rule::in(['tablet', 'capsule', 'syrup', 'cream', 'injection', 'drops', 'inhaler', 'other'])],
            'rack_location' => ['nullable', 'string', 'max:32'],
            'drug_schedule' => ['nullable', Rule::in(['otc', 'rx', 'controlled'])],
            'requires_prescription' => ['boolean'],
            'base_unit_name' => ['nullable', 'string', 'max:24'],
            'units_per_card' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'cards_per_box' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'allow_loose_selling' => ['boolean'],
            'category_id' => ['nullable', Rule::exists('categories', 'id')->where('tenant_id', $tenantId)],
            'sku' => ['nullable', 'string', 'max:64'],
            'barcode' => ['nullable', 'string', 'max:64'],
            'type' => ['required', Rule::in(config('industries.product_types'))],
            'base_unit' => ['required', 'string', 'max:16'],
            'cost_price' => ['required', 'numeric', 'min:0'],
            'sell_price' => ['required', 'numeric', 'min:0'],
            'wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'track_stock' => ['boolean'],
            'is_taxable' => ['boolean'],
            'send_to_kitchen' => ['boolean'],
            'is_active' => ['boolean'],
            'reorder_level' => ['nullable', 'numeric', 'min:0'],
            'warranty_months' => ['nullable', 'integer', 'min:0', 'max:120'],
            'opening_stock' => ['nullable', 'numeric', 'min:0'],
            'meta' => ['nullable', 'array'],
            'meta.pc_slot' => ['nullable', 'string', 'max:32'],
            'meta.socket' => ['nullable', 'string', 'max:32'],
            'meta.ram_type' => ['nullable', 'string', 'max:16'],
            'meta.wattage' => ['nullable', 'integer', 'min:0', 'max:3000'],

            'units' => ['array'],
            'units.*.name' => ['required', 'string', 'max:16'],
            'units.*.factor' => ['required', 'numeric', 'gt:0'],
            'units.*.barcode' => ['nullable', 'string', 'max:64'],
            'units.*.sell_price' => ['required', 'numeric', 'min:0'],

            'variants' => ['array', Rule::requiredIf($this->input('type') === 'variant')],
            'variants.*.id' => ['nullable', 'integer'],
            'variants.*.options' => ['required', 'array'],
            'variants.*.sku' => ['nullable', 'string', 'max:64'],
            'variants.*.barcode' => ['nullable', 'string', 'max:64'],
            'variants.*.cost_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.sell_price' => ['nullable', 'numeric', 'min:0'],

            'recipe' => ['array'],
            'recipe.*.ingredient_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'recipe.*.quantity' => ['required', 'numeric', 'gt:0'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function productAttributes(): array
    {
        $type = $this->input('type');

        $schedule = $this->input('drug_schedule') ?? 'otc';

        return [
            ...$this->safe()->only([
                'name', 'brand_name', 'generic_name', 'strength', 'dosage_form', 'rack_location',
                'category_id', 'sku', 'barcode', 'type', 'base_unit', 'cost_price',
                'sell_price', 'wholesale_price', 'warranty_months',
            ]),
            'drug_schedule' => $schedule,
            'requires_prescription' => $schedule === 'controlled' || $schedule === 'rx' || $this->boolean('requires_prescription'),
            'base_unit_name' => $this->input('base_unit_name') ?: $this->input('base_unit', 'tablet'),
            'units_per_card' => (int) ($this->input('units_per_card') ?: 10),
            'cards_per_box' => (int) ($this->input('cards_per_box') ?: 10),
            'allow_loose_selling' => $this->boolean('allow_loose_selling', true),
            'reorder_level' => $this->input('reorder_level') ?? 0,
            'warranty_months' => $this->input('warranty_months') ?? 0,
            'track_stock' => in_array($type, ['service', 'recipe'], true) ? false : $this->boolean('track_stock', true),
            'is_taxable' => $this->boolean('is_taxable', true),
            'send_to_kitchen' => $this->boolean('send_to_kitchen'),
            'is_active' => $this->boolean('is_active', true),
            ...$this->pcMeta(),
        ];
    }

    /**
     * PC component specs (Computer Shop) — only persisted when at least one spec is filled,
     * merged over any existing meta so other industries' meta is never wiped.
     *
     * @return array<string, mixed>
     */
    private function pcMeta(): array
    {
        $specs = array_filter(
            (array) $this->input('meta', []),
            fn ($value) => $value !== null && $value !== '',
        );

        if ($specs === []) {
            return [];
        }

        if (isset($specs['wattage'])) {
            $specs['wattage'] = (int) $specs['wattage'];
        }

        $routeProduct = $this->route('product');
        $existing = $routeProduct instanceof \App\Models\Product ? ($routeProduct->meta ?? []) : [];

        return ['meta' => array_merge(is_array($existing) ? $existing : [], $specs)];
    }
}
