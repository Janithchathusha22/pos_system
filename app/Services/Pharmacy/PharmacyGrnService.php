<?php

namespace App\Services\Pharmacy;

use App\Models\Grn;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Inventory\StockService;
use Illuminate\Support\Facades\DB;

/**
 * Receives pharmacy GRNs into product_batches with paid + free bonus qty support.
 * Effective box cost accounts for bonus units so gross profit margins stay accurate.
 */
class PharmacyGrnService
{
    public function __construct(
        private StockService $stock,
        private UnitConversionService $units,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function receive(array $data, User $user): Grn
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
                'payment_status' => $data['payment_status'] ?? 'unpaid',
                'paid_amount' => (float) ($data['paid_amount'] ?? 0),
                'notes' => $data['notes'] ?? null,
            ]);

            $invoiceTotal = 0.0;

            foreach ($data['items'] as $line) {
                $product = Product::findOrFail($line['product_id']);
                $unitType = $line['unit_type'] ?? 'box';
                $paidQty = max(0, (float) ($line['paid_qty'] ?? $line['quantity'] ?? 0));
                $bonusQty = max(0, (float) ($line['free_bonus_qty'] ?? 0));
                $totalUnits = $paidQty + $bonusQty;

                if ($totalUnits <= 0) {
                    continue;
                }

                $unitCost = (float) ($line['unit_cost'] ?? $line['cost_price'] ?? 0);
                $lineInvoiceCost = round($paidQty * $unitCost, 2);
                $invoiceTotal += $lineInvoiceCost;

                $factor = $this->units->factorFor($product, $unitType);
                $totalBaseUnits = round($totalUnits * $factor, 3);
                $basePerBox = $product->baseUnitsPerBox();

                // Effective cost per box amortizes free bonus stock over total received qty
                $effectiveCostPerBase = $totalBaseUnits > 0 ? ($lineInvoiceCost / $totalBaseUnits) : 0;
                $effectiveCostPerBox = round($effectiveCostPerBase * $basePerBox, 2);

                $cardsPerBox = max(1, (int) ($product->cards_per_box ?: 1));
                $unitsPerCard = max(1, (int) ($product->units_per_card ?: 1));

                $mrpPerBox = (float) ($line['mrp_per_box'] ?? $line['mrp'] ?? 0);
                $mrpPerCard = (float) ($line['mrp_per_card'] ?? 0);
                $mrpPerUnit = (float) ($line['mrp_per_unit'] ?? 0);

                if ($mrpPerBox <= 0 && $mrpPerUnit > 0) {
                    $mrpPerBox = round($mrpPerUnit * $basePerBox, 2);
                }
                if ($mrpPerCard <= 0 && $mrpPerBox > 0) {
                    $mrpPerCard = round($mrpPerBox / $cardsPerBox, 2);
                }
                if ($mrpPerUnit <= 0 && $mrpPerCard > 0) {
                    $mrpPerUnit = round($mrpPerCard / $unitsPerCard, 2);
                }

                $batch = ProductBatch::create([
                    'tenant_id' => $user->tenant_id,
                    'branch_id' => $grn->branch_id,
                    'product_id' => $product->id,
                    'grn_id' => $grn->id,
                    'batch_no' => trim((string) ($line['batch_no'] ?? '')) ?: $grn->grn_no,
                    'mfg_date' => $line['mfg_date'] ?? null,
                    'expiry_date' => $line['expiry_date'] ?? null,
                    'cost_price_per_box' => $effectiveCostPerBox,
                    'mrp_per_box' => $mrpPerBox,
                    'mrp_per_card' => $mrpPerCard,
                    'mrp_per_unit' => $mrpPerUnit,
                    'qty_in_base_units' => $totalBaseUnits,
                    'is_active' => true,
                ]);

                $grn->items()->create([
                    'product_id' => $product->id,
                    'product_batch_id' => $batch->id,
                    'quantity' => $totalBaseUnits,
                    'paid_qty' => $paidQty,
                    'free_bonus_qty' => $bonusQty,
                    'unit_type' => $unitType,
                    'cost_price' => $unitCost,
                    'unit_cost' => $unitCost,
                    'mrp' => $mrpPerBox,
                    'mrp_per_card' => $mrpPerCard,
                    'mrp_per_unit' => $mrpPerUnit,
                    'batch_no' => $batch->batch_no,
                    'expiry_date' => $batch->expiry_date,
                ]);

                // Keep product reference sell/cost prices updated and sync StockLevel ledger
                if ($mrpPerUnit > 0) {
                    $product->sell_price = $mrpPerUnit;
                }
                if ($effectiveCostPerBase > 0) {
                    $product->cost_price = round($effectiveCostPerBase, 2);
                }
                $product->save();

                $this->stock->adjust($grn->branch_id, $product, null, $totalBaseUnits, 'IN', [
                    'reference_type' => 'grn',
                    'reference_id' => $grn->id,
                    'user_id' => $user->id,
                    'note' => "Batch {$batch->batch_no} (Paid: {$paidQty}, Bonus: {$bonusQty} {$unitType})",
                ]);
            }

            $paidAmount = min($invoiceTotal, max(0, (float) ($data['paid_amount'] ?? 0)));
            $status = $paidAmount >= $invoiceTotal && $invoiceTotal > 0 ? 'paid' : ($paidAmount > 0 ? 'partial' : 'unpaid');

            $grn->update([
                'total' => round($invoiceTotal, 2),
                'paid_amount' => round($paidAmount, 2),
                'payment_status' => $status,
            ]);

            if ($supplier !== null) {
                $balanceAdded = round($invoiceTotal - $paidAmount, 2);
                if ($balanceAdded > 0) {
                    $supplier->increment('balance_due', $balanceAdded);
                }
            }

            return $grn->load('items.product', 'supplier');
        });
    }
}
