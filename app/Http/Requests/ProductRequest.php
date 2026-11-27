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

        return [
            ...$this->safe()->only([
                'name', 'category_id', 'sku', 'barcode', 'type', 'base_unit', 'cost_price',
                'sell_price', 'wholesale_price', 'warranty_months',
            ]),
            'reorder_level' => $this->input('reorder_level') ?? 0,
            'warranty_months' => $this->input('warranty_months') ?? 0,
            'track_stock' => in_array($type, ['service', 'recipe'], true) ? false : $this->boolean('track_stock', true),
            'is_taxable' => $this->boolean('is_taxable', true),
            'send_to_kitchen' => $this->boolean('send_to_kitchen'),
            'is_active' => $this->boolean('is_active', true),
        ];
    }
}
