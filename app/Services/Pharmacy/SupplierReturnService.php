<?php

namespace App\Services\Pharmacy;

use App\Models\ProductBatch;
use App\Models\Supplier;
use App\Models\SupplierReturn;
use App\Models\User;
use App\Services\Inventory\StockService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Returns near-expiry or expired batches to distributors, deducting product_batches and crediting supplier payables.
 */
class SupplierReturnService
{
    public function __construct(private StockService $stock) {}

    /**
     * @param  array{supplier_id: int, reason?: string, notes?: string|null, items: list<array{product_batch_id: int, qty_in_base_units: float|int|string, reason?: string|null}>}  $data
     */
    public function createReturn(array $data, User $user): SupplierReturn
    {
        return DB::transaction(function () use ($data, $user): SupplierReturn {
            $supplier = Supplier::lockForUpdate()->findOrFail($data['supplier_id']);

            $return = SupplierReturn::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'supplier_id' => $supplier->id,
                'user_id' => $user->id,
                'return_no' => 'SRN-'.now()->format('ymd').'-'.str_pad((string) (SupplierReturn::count() + 1), 4, '0', STR_PAD_LEFT),
                'reason' => $data['reason'] ?? 'near_expiry',
                'status' => 'completed',
                'notes' => $data['notes'] ?? null,
            ]);

            $totalValue = 0.0;

            foreach ($data['items'] as $line) {
                $batch = ProductBatch::with('product')
                    ->whereKey($line['product_batch_id'])
                    ->where('branch_id', $user->branch_id)
                    ->lockForUpdate()
                    ->firstOrFail();

                $qty = round((float) $line['qty_in_base_units'], 3);

                if ($qty <= 0 || $qty > (float) $batch->qty_in_base_units + 0.0001) {
                    throw ValidationException::withMessages([
                        'items' => __('Return quantity exceeds available stock in Batch :batch.', ['batch' => $batch->batch_no]),
                    ]);
                }

                $unitCost = $batch->costPerBaseUnit($batch->product);
                $lineTotal = round($qty * $unitCost, 2);
                $totalValue += $lineTotal;

                $batch->qty_in_base_units = round((float) $batch->qty_in_base_units - $qty, 3);
                if ((float) $batch->qty_in_base_units <= 0) {
                    $batch->is_active = false;
                }
                $batch->save();

                $return->items()->create([
                    'product_id' => $batch->product_id,
                    'product_batch_id' => $batch->id,
                    'qty_in_base_units' => $qty,
                    'unit_cost' => round($unitCost, 2),
                    'line_total' => $lineTotal,
                    'reason' => $line['reason'] ?? ($data['reason'] ?? 'near_expiry'),
                ]);

                $this->stock->adjust($user->branch_id, $batch->product, null, -$qty, 'OUT', [
                    'reference_type' => 'supplier_return',
                    'reference_id' => $return->id,
                    'user_id' => $user->id,
                    'note' => "Returned Batch {$batch->batch_no} to {$supplier->name}",
                ]);
            }

            $return->update(['total_value' => round($totalValue, 2)]);

            if ($totalValue > 0) {
                $supplier->balance_due = max(0, round((float) $supplier->balance_due - $totalValue, 2));
                $supplier->save();
            }

            return $return->load('items.product', 'items.batch', 'supplier');
        });
    }
}
