<?php

namespace App\Services\Manufacturing;

use App\Models\ManufacturingBuild;
use App\Models\Product;
use App\Models\StockLevel;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\Inventory\StockService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Manufacturing & Assembly Engine (matching PosAcc Manufacturing module):
 *  - Assembly Items (Bill of Materials / BOM + overhead + auto_build flag)
 *  - Build Items (atomic raw-material deduction -> finished product stock addition)
 *  - Auto-Build (on-demand batch build up to target/max or auto-triggered during POS checkout)
 */
class ManufacturingService
{
    public function __construct(private readonly StockService $stock) {}

    /**
     * Save or update Bill of Materials (recipe_items) + overhead + auto_build flag for an assembly product.
     *
     * @param  list<array{ingredient_id: int, quantity: float|int|string}>  $ingredients
     */
    public function saveBom(Product $product, array $ingredients, float $overheadCost, bool $autoBuild): Product
    {
        return DB::transaction(function () use ($product, $ingredients, $overheadCost, $autoBuild): Product {
            foreach ($ingredients as $row) {
                if ((int) $row['ingredient_id'] === $product->id) {
                    throw ValidationException::withMessages([
                        'ingredients' => __('An assembly item cannot contain itself as a raw material.'),
                    ]);
                }
            }

            $product->recipeItems()->delete();
            foreach ($ingredients as $row) {
                $product->recipeItems()->create([
                    'ingredient_id' => (int) $row['ingredient_id'],
                    'quantity' => round((float) $row['quantity'], 4),
                ]);
            }

            $product->update([
                'assembly_overhead_cost' => round(max(0, $overheadCost), 2),
                'auto_build' => $autoBuild,
            ]);

            return $product->fresh(['recipeItems.ingredient']);
        });
    }

    /**
     * Compute maximum finished units buildable at a branch based on current raw material stock.
     */
    public function maxBuildableAtBranch(Product $product, int $branchId): float
    {
        $product->loadMissing('recipeItems');
        if ($product->recipeItems->isEmpty()) {
            return 0.0;
        }

        $ingredientIds = $product->recipeItems->pluck('ingredient_id')->all();
        $levels = StockLevel::where('branch_id', $branchId)
            ->whereIn('product_id', $ingredientIds)
            ->whereNull('product_variant_id')
            ->pluck('quantity', 'product_id');

        $maxUnits = INF;
        foreach ($product->recipeItems as $item) {
            $req = (float) $item->quantity;
            if ($req <= 0) {
                continue;
            }
            $avail = max(0.0, (float) ($levels[$item->ingredient_id] ?? 0));
            $maxUnits = min($maxUnits, floor(($avail / $req) * 1000) / 1000);
        }

        return is_finite($maxUnits) ? max(0.0, $maxUnits) : 0.0;
    }

    /**
     * Execute a production / assembly run: deducts raw materials (`BUILD_OUT`) and adds finished stock (`BUILD_IN`).
     */
    public function build(
        Product $product,
        float $quantityToBuild,
        int $branchId,
        ?User $user = null,
        ?float $overheadOverride = null,
        bool $isAutoBuild = false,
        ?string $notes = null,
    ): ManufacturingBuild {
        return DB::transaction(function () use ($product, $quantityToBuild, $branchId, $user, $overheadOverride, $isAutoBuild, $notes): ManufacturingBuild {
            $product->load('recipeItems.ingredient');

            if ($product->recipeItems->isEmpty()) {
                throw ValidationException::withMessages([
                    'product_id' => __('Configure assembly raw materials (BOM) for :product before building.', [
                        'product' => $product->translated('name'),
                    ]),
                ]);
            }

            if ($quantityToBuild <= 0) {
                throw ValidationException::withMessages([
                    'quantity' => __('Quantity to build must be greater than zero.'),
                ]);
            }

            // Verify raw material availability with row locks
            foreach ($product->recipeItems as $bomLine) {
                $ingredient = $bomLine->ingredient;
                if (! $ingredient || ! $ingredient->track_stock) {
                    continue;
                }
                $needed = round((float) $bomLine->quantity * $quantityToBuild, 4);
                $avail = (float) (StockLevel::where('branch_id', $branchId)
                    ->where('product_id', $ingredient->id)
                    ->whereNull('product_variant_id')
                    ->lockForUpdate()
                    ->value('quantity') ?? 0);

                if ($avail + 0.0001 < $needed) {
                    throw ValidationException::withMessages([
                        'quantity' => __('Insufficient raw material :item (Need :need, Available :avail).', [
                            'item' => $ingredient->translated('name'),
                            'need' => rtrim(rtrim(number_format($needed, 3, '.', ''), '0'), '.'),
                            'avail' => rtrim(rtrim(number_format($avail, 3, '.', ''), '0'), '.'),
                        ]),
                    ]);
                }
            }

            $seq = ManufacturingBuild::where('tenant_id', $product->tenant_id)->count() + 1;
            $buildNo = 'BLD-'.now()->format('ymd').'-'.str_pad((string) $seq, 4, '0', STR_PAD_LEFT);

            $perUnitOverhead = $overheadOverride !== null ? $overheadOverride : (float) $product->assembly_overhead_cost;
            $totalOverhead = round($perUnitOverhead * $quantityToBuild, 2);

            $build = ManufacturingBuild::create([
                'tenant_id' => $product->tenant_id,
                'branch_id' => $branchId,
                'build_no' => $buildNo,
                'product_id' => $product->id,
                'quantity_built' => $quantityToBuild,
                'materials_cost' => 0,
                'overhead_cost' => $totalOverhead,
                'total_cost' => 0,
                'unit_cost' => 0,
                'is_auto_build' => $isAutoBuild,
                'user_id' => $user?->id,
                'notes' => $notes,
                'built_at' => now(),
            ]);

            $materialsCost = 0.0;

            foreach ($product->recipeItems as $bomLine) {
                $ingredient = $bomLine->ingredient;
                if (! $ingredient) {
                    continue;
                }
                $qtyUsed = round((float) $bomLine->quantity * $quantityToBuild, 4);
                $ingCost = (float) $ingredient->cost_price;
                $lineCost = round($qtyUsed * $ingCost, 2);
                $materialsCost += $lineCost;

                $build->items()->create([
                    'ingredient_id' => $ingredient->id,
                    'quantity_used' => $qtyUsed,
                    'unit_cost' => $ingCost,
                    'line_cost' => $lineCost,
                ]);

                if ($ingredient->track_stock) {
                    $this->stock->adjust($branchId, $ingredient, null, -$qtyUsed, 'BUILD_OUT', [
                        'reference_type' => 'manufacturing_build',
                        'reference_id' => $build->id,
                        'user_id' => $user?->id,
                        'note' => "Used in {$buildNo} ({$product->translated('name')})",
                    ]);
                }
            }

            $materialsCost = round($materialsCost, 2);
            $totalCost = round($materialsCost + $totalOverhead, 2);
            $unitCost = round($totalCost / $quantityToBuild, 2);

            $build->update([
                'materials_cost' => $materialsCost,
                'total_cost' => $totalCost,
                'unit_cost' => $unitCost,
            ]);

            // Update weighted average cost of finished good & add stock
            $onHand = max(0.0, (float) StockLevel::where('product_id', $product->id)->sum('quantity'));
            if ($onHand + $quantityToBuild > 0) {
                $product->cost_price = round((($onHand * (float) $product->cost_price) + $totalCost) / ($onHand + $quantityToBuild), 2);
                $product->save();
            }

            $this->stock->adjust($branchId, $product, null, $quantityToBuild, 'BUILD_IN', [
                'reference_type' => 'manufacturing_build',
                'reference_id' => $build->id,
                'user_id' => $user?->id,
                'note' => ($isAutoBuild ? 'Auto-Build ' : 'Production Build ').$buildNo,
            ]);

            if ($user) {
                AuditLogger::record(
                    'manufacturing.built',
                    "Built {$quantityToBuild} {$product->base_unit} of {$product->translated('name')} ({$buildNo}, Cost: {$totalCost})",
                    ['build_no' => $buildNo, 'qty' => $quantityToBuild, 'total_cost' => $totalCost, 'auto' => $isAutoBuild],
                    'info',
                    'manufacturing_build',
                    $build->id,
                    $user,
                );
            }

            return $build->fresh(['items.ingredient', 'product']);
        });
    }
}
