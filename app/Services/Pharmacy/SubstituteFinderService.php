<?php

namespace App\Services\Pharmacy;

use App\Models\Product;
use App\Models\ProductBatch;
use Illuminate\Support\Collection;

/**
 * Finds in-stock alternative brands sharing the exact same generic_name, strength, and dosage_form.
 */
class SubstituteFinderService
{
    public function __construct(private UnitConversionService $units) {}

    /**
     * @return Collection<int, array<string, mixed>>
     */
    public function findFor(Product $product, int $branchId): Collection
    {
        if (blank($product->generic_name)) {
            return collect();
        }

        $candidates = Product::query()
            ->where('id', '!=', $product->id)
            ->where('is_active', true)
            ->whereRaw('lower(generic_name) = ?', [mb_strtolower(trim($product->generic_name))])
            ->when(filled($product->strength), fn ($q) => $q->whereRaw('lower(strength) = ?', [mb_strtolower(trim($product->strength))]))
            ->when(filled($product->dosage_form), fn ($q) => $q->where('dosage_form', $product->dosage_form))
            ->get();

        if ($candidates->isEmpty()) {
            return collect();
        }

        $batchesByProduct = ProductBatch::query()
            ->where('branch_id', $branchId)
            ->whereIn('product_id', $candidates->pluck('id'))
            ->fefo()
            ->get()
            ->groupBy('product_id');

        return $candidates
            ->map(function (Product $candidate) use ($batchesByProduct): ?array {
                $batches = $batchesByProduct->get($candidate->id);

                if ($batches === null || $batches->isEmpty()) {
                    return null;
                }

                $firstBatch = $batches->first();
                $totalBaseQty = (float) $batches->sum('qty_in_base_units');

                return [
                    'id' => $candidate->id,
                    'name' => $candidate->name,
                    'brand_name' => $candidate->brand_name ?: $candidate->translated('name'),
                    'generic_name' => $candidate->generic_name,
                    'strength' => $candidate->strength,
                    'dosage_form' => $candidate->dosage_form,
                    'rack_location' => $candidate->rack_location,
                    'drug_schedule' => $candidate->drug_schedule,
                    'stock_base_units' => $totalBaseQty,
                    'stock_formatted' => $this->units->formatBreakdown($candidate, $totalBaseQty),
                    'mrp_per_unit' => $this->units->unitPriceFor($candidate, $firstBatch, 'unit'),
                    'mrp_per_card' => $this->units->unitPriceFor($candidate, $firstBatch, 'card'),
                    'mrp_per_box' => $this->units->unitPriceFor($candidate, $firstBatch, 'box'),
                    'nearest_batch' => [
                        'id' => $firstBatch->id,
                        'batch_no' => $firstBatch->batch_no,
                        'expiry_date' => $firstBatch->expiry_date?->toDateString(),
                        'qty_in_base_units' => (float) $firstBatch->qty_in_base_units,
                    ],
                ];
            })
            ->filter()
            ->sortBy('mrp_per_unit')
            ->values();
    }
}
