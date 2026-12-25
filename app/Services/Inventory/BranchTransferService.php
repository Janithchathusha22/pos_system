<?php

namespace App\Services\Inventory;

use App\Models\Branch;
use App\Models\BranchTransfer;
use App\Models\Product;
use App\Models\SerialNumber;
use App\Models\StockBatch;
use App\Models\StockLevel;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Connected Multi-Branch Stock Transfer engine:
 *  - Dispatches stock (standard, variants, batches, or IMEIs/serials) from Branch A
 *  - Holds stock safely in `in_transit` (or `instant_receive` for owners)
 *  - Receives into Branch B or cancels back to Branch A with immutable StockMovement entries
 */
class BranchTransferService
{
    public function __construct(private readonly StockService $stock) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function dispatch(array $data, User $user): BranchTransfer
    {
        return DB::transaction(function () use ($data, $user): BranchTransfer {
            $fromBranch = Branch::where('tenant_id', $user->tenant_id)->findOrFail($data['from_branch_id']);
            $toBranch = Branch::where('tenant_id', $user->tenant_id)->findOrFail($data['to_branch_id']);

            if ($fromBranch->id === $toBranch->id) {
                throw ValidationException::withMessages([
                    'to_branch_id' => __('Source and destination branches must be different.'),
                ]);
            }

            $nextSeq = BranchTransfer::where('tenant_id', $user->tenant_id)->count() + 1;
            $transferNo = 'TRF-'.now()->format('ymd').'-'.str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);

            $transfer = BranchTransfer::create([
                'tenant_id' => $user->tenant_id,
                'transfer_no' => $transferNo,
                'from_branch_id' => $fromBranch->id,
                'to_branch_id' => $toBranch->id,
                'created_by' => $user->id,
                'status' => 'in_transit',
                'total_cost' => 0,
                'notes' => $data['notes'] ?? null,
                'dispatched_at' => now(),
            ]);

            $totalCost = 0.0;

            foreach ($data['items'] as $line) {
                $product = Product::where('tenant_id', $user->tenant_id)->findOrFail($line['product_id']);
                $variantId = $line['variant_id'] ?? null;
                $serials = array_values(array_unique(array_filter(array_map('trim', $line['serials'] ?? []))));
                $qty = $product->type === 'serial' && count($serials) > 0
                    ? (float) count($serials)
                    : (float) $line['quantity'];

                if ($qty <= 0) {
                    throw ValidationException::withMessages([
                        'items' => __('Transfer quantity must be greater than zero for :product.', ['product' => $product->translated('name')]),
                    ]);
                }

                if ($product->type === 'serial') {
                    if (count($serials) === 0) {
                        throw ValidationException::withMessages([
                            'items' => __('Select or enter serial numbers to transfer for :product.', ['product' => $product->translated('name')]),
                        ]);
                    }

                    $found = SerialNumber::where('branch_id', $fromBranch->id)
                        ->where('product_id', $product->id)
                        ->where('status', 'in_stock')
                        ->whereIn('serial', $serials)
                        ->lockForUpdate()
                        ->pluck('serial')
                        ->all();

                    if (count($found) !== count($serials)) {
                        $missing = array_diff($serials, $found);
                        throw ValidationException::withMessages([
                            'items' => __('Serial(s) not in stock at :branch: :list', [
                                'branch' => $fromBranch->name,
                                'list' => implode(', ', $missing),
                            ]),
                        ]);
                    }

                    SerialNumber::where('product_id', $product->id)
                        ->whereIn('serial', $serials)
                        ->update(['status' => 'in_transit']);
                } else {
                    $available = (float) (StockLevel::where('branch_id', $fromBranch->id)
                        ->where('product_id', $product->id)
                        ->where('product_variant_id', $variantId)
                        ->lockForUpdate()
                        ->value('quantity') ?? 0);

                    if ($available + 0.0001 < $qty) {
                        throw ValidationException::withMessages([
                            'items' => __('Insufficient stock at :branch for :product (Available: :avail).', [
                                'branch' => $fromBranch->name,
                                'product' => $product->translated('name'),
                                'avail' => $available,
                            ]),
                        ]);
                    }
                }

                $costPrice = (float) $product->cost_price;

                $transfer->items()->create([
                    'product_id' => $product->id,
                    'product_variant_id' => $variantId,
                    'quantity' => $qty,
                    'cost_price' => $costPrice,
                    'serials' => count($serials) > 0 ? $serials : null,
                    'batch_no' => $line['batch_no'] ?? null,
                    'expiry_date' => ! empty($line['expiry_date']) ? $line['expiry_date'] : null,
                ]);

                $this->stock->adjust($fromBranch->id, $product, $variantId, -$qty, 'TRANSFER_OUT', [
                    'reference_type' => 'branch_transfer',
                    'reference_id' => $transfer->id,
                    'user_id' => $user->id,
                    'note' => "Transfer {$transferNo} → {$toBranch->name}",
                ]);

                $totalCost += $qty * $costPrice;
            }

            $transfer->update(['total_cost' => round($totalCost, 2)]);

            AuditLogger::record(
                'branch.transfer_dispatched',
                "Dispatched stock transfer {$transferNo} ({$fromBranch->name} → {$toBranch->name})",
                ['transfer_no' => $transferNo, 'from' => $fromBranch->name, 'to' => $toBranch->name, 'total_cost' => round($totalCost, 2)],
                'info',
                'branch_transfer',
                $transfer->id,
                $user,
            );

            if (! empty($data['instant_receive'])) {
                return $this->receive($transfer->fresh(['items', 'fromBranch', 'toBranch']), $user);
            }

            return $transfer->fresh(['items', 'fromBranch', 'toBranch']);
        });
    }

    public function receive(BranchTransfer $transfer, User $user): BranchTransfer
    {
        return DB::transaction(function () use ($transfer, $user): BranchTransfer {
            $locked = BranchTransfer::with(['items', 'fromBranch', 'toBranch'])
                ->lockForUpdate()
                ->findOrFail($transfer->id);

            if ($locked->status !== 'in_transit') {
                throw ValidationException::withMessages([
                    'status' => __('Only in-transit transfers can be received.'),
                ]);
            }

            foreach ($locked->items as $item) {
                $product = Product::withoutGlobalScopes()->findOrFail($item->product_id);
                $batchId = null;

                if ($product->type === 'batch' && $item->batch_no) {
                    $batch = StockBatch::firstOrCreate(
                        [
                            'branch_id' => $locked->to_branch_id,
                            'product_id' => $product->id,
                            'batch_no' => $item->batch_no,
                        ],
                        [
                            'expiry_date' => $item->expiry_date,
                            'quantity' => 0,
                            'cost_price' => $item->cost_price,
                        ],
                    );
                    $batchId = $batch->id;
                }

                if (! empty($item->serials)) {
                    SerialNumber::where('product_id', $product->id)
                        ->whereIn('serial', $item->serials)
                        ->update([
                            'branch_id' => $locked->to_branch_id,
                            'status' => 'in_stock',
                        ]);
                }

                $this->stock->adjust($locked->to_branch_id, $product, $item->product_variant_id, (float) $item->quantity, 'TRANSFER_IN', [
                    'batch_id' => $batchId,
                    'reference_type' => 'branch_transfer',
                    'reference_id' => $locked->id,
                    'user_id' => $user->id,
                    'note' => "Received {$locked->transfer_no} from {$locked->fromBranch?->name}",
                ]);
            }

            $locked->update([
                'status' => 'received',
                'received_by' => $user->id,
                'received_at' => now(),
            ]);

            AuditLogger::record(
                'branch.transfer_received',
                "Received stock transfer {$locked->transfer_no} at {$locked->toBranch?->name}",
                ['transfer_no' => $locked->transfer_no],
                'info',
                'branch_transfer',
                $locked->id,
                $user,
            );

            return $locked->fresh(['items', 'fromBranch', 'toBranch']);
        });
    }

    public function cancel(BranchTransfer $transfer, User $user): BranchTransfer
    {
        return DB::transaction(function () use ($transfer, $user): BranchTransfer {
            $locked = BranchTransfer::with(['items', 'fromBranch'])
                ->lockForUpdate()
                ->findOrFail($transfer->id);

            if ($locked->status !== 'in_transit') {
                throw ValidationException::withMessages([
                    'status' => __('Only in-transit transfers can be cancelled.'),
                ]);
            }

            foreach ($locked->items as $item) {
                $product = Product::withoutGlobalScopes()->findOrFail($item->product_id);

                if (! empty($item->serials)) {
                    SerialNumber::where('product_id', $product->id)
                        ->whereIn('serial', $item->serials)
                        ->update([
                            'branch_id' => $locked->from_branch_id,
                            'status' => 'in_stock',
                        ]);
                }

                $this->stock->adjust($locked->from_branch_id, $product, $item->product_variant_id, (float) $item->quantity, 'TRANSFER_CANCEL', [
                    'reference_type' => 'branch_transfer',
                    'reference_id' => $locked->id,
                    'user_id' => $user->id,
                    'note' => "Cancelled transfer {$locked->transfer_no}",
                ]);
            }

            $locked->update(['status' => 'cancelled']);

            AuditLogger::record(
                'branch.transfer_cancelled',
                "Cancelled stock transfer {$locked->transfer_no}",
                ['transfer_no' => $locked->transfer_no],
                'warn',
                'branch_transfer',
                $locked->id,
                $user,
            );

            return $locked->fresh();
        });
    }
}
