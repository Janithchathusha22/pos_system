<?php

namespace App\Services\Inventory;

use App\Models\Grn;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\SerialNumber;
use App\Models\StockBatch;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Single writer for stock quantities. Every change goes through adjust() so the
 * immutable stock_movements ledger always reconciles with stock_levels.
 */
class StockService
{
    /**
     * @param  array{batch_id?: int|null, reference_type?: string|null, reference_id?: int|null, note?: string|null, user_id?: int|null}  $context
     */
    public function adjust(int $branchId, Product $product, ?int $variantId, float $delta, string $type, array $context = []): StockLevel
    {
        $level = StockLevel::query()
            ->where('branch_id', $branchId)
            ->where('product_id', $product->id)
            ->where('product_variant_id', $variantId)
            ->lockForUpdate()
            ->first()
            ?? StockLevel::create([
                'branch_id' => $branchId,
                'product_id' => $product->id,
                'product_variant_id' => $variantId,
                'quantity' => 0,
            ]);

        $level->quantity = round((float) $level->quantity + $delta, 3);
        $level->save();

        if (! empty($context['batch_id'])) {
            StockBatch::whereKey($context['batch_id'])->lockForUpdate()->first()?->increment('quantity', $delta);
        }

        StockMovement::create([
            'tenant_id' => $product->tenant_id,
            'branch_id' => $branchId,
            'product_id' => $product->id,
            'product_variant_id' => $variantId,
            'stock_batch_id' => $context['batch_id'] ?? null,
            'user_id' => $context['user_id'] ?? auth()->id(),
            'type' => $type,
            'quantity' => $delta,
            'balance_after' => $level->quantity,
            'reference_type' => $context['reference_type'] ?? null,
            'reference_id' => $context['reference_id'] ?? null,
            'note' => $context['note'] ?? null,
        ]);

        return $level;
    }

    /**
     * Applies (direction = -1) or reverses (direction = +1) the allocations recorded on sale items.
     *
     * @param  list<array{product_id: int, variant_id?: int|null, batch_id?: int|null, serial_id?: int|null, quantity: float|int|string}>  $allocations
     */
    public function applyAllocations(array $allocations, int $branchId, int $direction, string $referenceType, int $referenceId): void
    {
        $products = Product::withoutGlobalScopes()
            ->whereIn('id', collect($allocations)->pluck('product_id')->unique())
            ->get()
            ->keyBy('id');

        foreach ($allocations as $allocation) {
            $product = $products->get($allocation['product_id']);

            if ($product === null) {
                continue;
            }

            $this->adjust($branchId, $product, $allocation['variant_id'] ?? null, $direction * (float) $allocation['quantity'], $direction < 0 ? 'OUT' : 'IN', [
                'batch_id' => $allocation['batch_id'] ?? null,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
            ]);

            if (! empty($allocation['product_batch_id'])) {
                $pBatch = ProductBatch::whereKey($allocation['product_batch_id'])->lockForUpdate()->first();
                if ($pBatch !== null) {
                    $pBatch->qty_in_base_units = round((float) $pBatch->qty_in_base_units + ($direction * (float) $allocation['quantity']), 3);
                    if ($direction > 0 && (float) $pBatch->qty_in_base_units > 0) {
                        $pBatch->is_active = true;
                    }
                    $pBatch->save();
                }
            }

            if (! empty($allocation['serial_id'])) {
                SerialNumber::whereKey($allocation['serial_id'])->update($direction < 0
                    ? ['status' => 'sold', 'sale_id' => $referenceId, 'sold_at' => now()]
                    : ['status' => 'in_stock', 'sale_id' => null, 'sold_at' => null]);
            }
        }
    }

    /**
     * Posts a Goods Received Note: increments stock, creates batches / IMEIs and updates weighted average cost.
     *
     * @param  array{branch_id: int, supplier_id?: int|null, supplier_invoice?: string|null, items: list<array{product_id: int, variant_id?: int|null, quantity: float|int|string, cost_price: float|int|string, batch_no?: string|null, expiry_date?: string|null, serials?: list<string>|null}>}  $data
     */
    public function receiveGrn(array $data, User $user): Grn
    {
        return DB::transaction(function () use ($data, $user): Grn {
            $supplier = ! empty($data['supplier_id'])
                ? Supplier::lockForUpdate()->find($data['supplier_id'])
                : null;

            $dueDate = $supplier !== null
                ? now()->addDays(max(0, (int) $supplier->credit_days))->toDateString()
                : ($data['due_date'] ?? null);

            $grn = Grn::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $data['branch_id'],
                'supplier_id' => $supplier?->id,
                'user_id' => $user->id,
                'grn_no' => 'GRN-'.now()->format('ymd').'-'.str_pad((string) (Grn::count() + 1), 4, '0', STR_PAD_LEFT),
                'supplier_invoice' => $data['supplier_invoice'] ?? null,
                'due_date' => $dueDate,
                'payment_status' => 'unpaid',
                'paid_amount' => 0,
                'notes' => $data['notes'] ?? null,
            ]);

            $total = 0;

            foreach ($data['items'] as $line) {
                $product = Product::findOrFail($line['product_id']);
                $serials = array_values(array_filter(array_map('trim', $line['serials'] ?? [])));
                $quantity = $product->type === 'serial' ? count($serials) : (float) $line['quantity'];

                if ($product->type === 'serial' && $quantity === 0) {
                    throw ValidationException::withMessages(['items' => __('Scan at least one IMEI / serial for :product.', ['product' => $product->translated('name')])]);
                }

                $grn->items()->create([
                    'product_id' => $product->id,
                    'product_variant_id' => $line['variant_id'] ?? null,
                    'quantity' => $quantity,
                    'cost_price' => $line['cost_price'],
                    'batch_no' => $line['batch_no'] ?? null,
                    'expiry_date' => $line['expiry_date'] ?? null,
                    'serials' => $serials ?: null,
                ]);

                $batchId = null;

                if ($product->type === 'batch') {
                    $batchId = StockBatch::create([
                        'branch_id' => $grn->branch_id,
                        'product_id' => $product->id,
                        'batch_no' => $line['batch_no'] ?: $grn->grn_no,
                        'expiry_date' => $line['expiry_date'] ?? null,
                        'quantity' => 0,
                        'cost_price' => $line['cost_price'],
                    ])->id;
                }

                foreach ($serials as $serial) {
                    if (SerialNumber::where('product_id', $product->id)->where('serial', $serial)->exists()) {
                        throw ValidationException::withMessages(['items' => __('IMEI / serial :serial already exists.', ['serial' => $serial])]);
                    }

                    SerialNumber::create([
                        'branch_id' => $grn->branch_id,
                        'product_id' => $product->id,
                        'serial' => $serial,
                        'cost_price' => $line['cost_price'],
                    ]);
                }

                $this->updateWeightedAverageCost($product, $quantity, (float) $line['cost_price']);

                $this->adjust($grn->branch_id, $product, $line['variant_id'] ?? null, $quantity, 'IN', [
                    'batch_id' => $batchId,
                    'reference_type' => 'grn',
                    'reference_id' => $grn->id,
                    'user_id' => $user->id,
                ]);

                $total += $quantity * (float) $line['cost_price'];
            }

            $total = round($total, 2);
            $paidAmount = min($total, max(0, (float) ($data['paid_amount'] ?? 0)));
            $status = $paidAmount >= $total && $total > 0 ? 'paid' : ($paidAmount > 0 ? 'partial' : 'unpaid');

            $grn->update([
                'total' => $total,
                'paid_amount' => round($paidAmount, 2),
                'payment_status' => $status,
            ]);

            if ($supplier !== null) {
                $balanceAdded = round($total - $paidAmount, 2);
                if ($balanceAdded > 0) {
                    $supplier->increment('balance_due', $balanceAdded);
                }
            }

            return $grn;
        });
    }

    private function updateWeightedAverageCost(Product $product, float $incomingQuantity, float $incomingCost): void
    {
        $onHand = max(0, (float) StockLevel::where('product_id', $product->id)->sum('quantity'));
        $totalQuantity = $onHand + $incomingQuantity;

        if ($totalQuantity <= 0) {
            return;
        }

        $product->cost_price = round((($onHand * (float) $product->cost_price) + ($incomingQuantity * $incomingCost)) / $totalQuantity, 2);
        $product->save();
    }
}
