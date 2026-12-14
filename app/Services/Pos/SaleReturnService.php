<?php

namespace App\Services\Pos;

use App\Models\CashShift;
use App\Models\Customer;
use App\Models\CustomerLedgerEntry;
use App\Models\ProductBatch;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use App\Models\SaleReturnItem;
use App\Models\SerialNumber;
use App\Models\StockBatch;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\Inventory\StockService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

/**
 * Processes partial or full item-level sales returns without voiding the entire invoice.
 * Restores stock levels, pharmacy ProductBatch / StockBatch quantities, sold SerialNumbers,
 * customer khata balance (for credit notes), and active CashShift drawer cash_out.
 */
class SaleReturnService
{
    public function __construct(private StockService $stock) {}

    public static function ensureTables(): void
    {
        if (! Schema::hasTable('sale_returns') || ! Schema::hasTable('sale_return_items')) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_15_100000_create_sale_returns_tables.php',
                '--force' => true,
            ]);
        }
    }

    /**
     * @param  array{
     *   items: list<array{sale_item_id: int, quantity: float|int|string, serials?: list<string>|null}>,
     *   refund_method: string,
     *   reason: string,
     *   restock?: bool,
     *   pin?: string|null
     * }  $payload
     */
    public function process(Sale $sale, User $user, array $payload): SaleReturn
    {
        self::ensureTables();

        if ($sale->status !== 'completed') {
            throw ValidationException::withMessages(['sale' => __('Only completed sales can accept returns.')]);
        }

        $approver = $user->isManager() ? $user : null;

        if ($approver === null) {
            $pin = (string) ($payload['pin'] ?? '');
            $approver = $pin !== ''
                ? User::query()
                    ->where('tenant_id', $user->tenant_id)
                    ->role(['owner', 'manager'])
                    ->get()
                    ->first(fn (User $manager) => $manager->pinMatches($pin))
                : null;

            if ($approver === null) {
                throw ValidationException::withMessages(['pin' => __('Manager PIN is required for cashiers to process returns.')]);
            }
        }

        $refundMethod = $payload['refund_method'] ?? 'cash';
        if ($refundMethod === 'credit_note' && ! $sale->customer_id) {
            throw ValidationException::withMessages(['refund_method' => __('Credit note refund requires a linked customer on this invoice.')]);
        }

        return DB::transaction(function () use ($sale, $user, $approver, $payload, $refundMethod): SaleReturn {
            $sale->load(['items.product', 'customer']);
            $saleItems = $sale->items->keyBy('id');

            $priorReturns = SaleReturnItem::whereIn('sale_item_id', $saleItems->keys())
                ->lockForUpdate()
                ->get()
                ->groupBy('sale_item_id');

            $restock = (bool) ($payload['restock'] ?? true);

            $nextSeq = SaleReturn::whereDate('created_at', today())->lockForUpdate()->count() + 1;
            $returnNo = 'RET-'.now()->format('ymd').'-'.str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);

            $saleReturn = SaleReturn::create([
                'tenant_id' => $sale->tenant_id,
                'branch_id' => $sale->branch_id,
                'sale_id' => $sale->id,
                'user_id' => $user->id,
                'approved_by' => $approver->id,
                'return_no' => $returnNo,
                'refund_method' => $refundMethod,
                'refund_total' => 0,
                'reason' => $payload['reason'],
                'restock' => $restock,
            ]);

            $refundTotal = 0.0;
            $processedLines = 0;

            foreach ($payload['items'] as $entry) {
                /** @var SaleItem|null $saleItem */
                $saleItem = $saleItems->get((int) $entry['sale_item_id']);
                if ($saleItem === null) {
                    throw ValidationException::withMessages(['items' => __('Invoice line item not found.')]);
                }

                $product = $saleItem->product;
                $alreadyReturnedQty = (float) ($priorReturns->get($saleItem->id)?->sum('quantity') ?? 0);
                $remainingQty = round((float) $saleItem->quantity - $alreadyReturnedQty, 3);

                $requestedSerials = array_values(array_filter(array_map('trim', $entry['serials'] ?? [])));
                $qty = ($product?->type === 'serial' && count($requestedSerials) > 0)
                    ? (float) count($requestedSerials)
                    : (float) ($entry['quantity'] ?? 0);

                if ($qty <= 0) {
                    continue;
                }

                if ($qty > $remainingQty + 0.001) {
                    throw ValidationException::withMessages([
                        'items' => __('Return quantity exceeds remaining returnable quantity (:qty) for :item.', [
                            'qty' => $remainingQty,
                            'item' => $product?->translated('name') ?? 'item',
                        ]),
                    ]);
                }

                $soldSerials = collect($saleItem->allocations ?? [])->pluck('serial')->filter()->values()->all();
                $alreadyReturnedSerials = collect($priorReturns->get($saleItem->id) ?? [])
                    ->flatMap(fn (SaleReturnItem $ri) => $ri->returned_serials ?? [])
                    ->all();
                $availableSerials = array_values(array_diff($soldSerials, $alreadyReturnedSerials));

                $returnedSerials = [];
                if ($product?->type === 'serial') {
                    if (count($requestedSerials) > 0) {
                        foreach ($requestedSerials as $sn) {
                            if (! in_array($sn, $availableSerials, true)) {
                                throw ValidationException::withMessages([
                                    'items' => __('Serial :serial is not eligible for return on this invoice.', ['serial' => $sn]),
                                ]);
                            }
                        }
                        $returnedSerials = $requestedSerials;
                    } else {
                        $returnedSerials = array_slice($availableSerials, 0, (int) $qty);
                    }
                    $qty = (float) count($returnedSerials);
                    if ($qty <= 0) {
                        continue;
                    }
                }

                $unitFactor = max(0.001, (float) ($saleItem->unit_factor ?: 1));
                $baseQty = round($qty * $unitFactor, 3);
                $unitRefund = (float) $saleItem->quantity > 0
                    ? ((float) $saleItem->line_total / (float) $saleItem->quantity)
                    : (float) $saleItem->unit_price;
                $lineRefund = round($unitRefund * $qty, 2);

                $saleReturn->items()->create([
                    'sale_item_id' => $saleItem->id,
                    'product_id' => $saleItem->product_id,
                    'quantity' => $qty,
                    'base_quantity' => $baseQty,
                    'refund_amount' => $lineRefund,
                    'returned_serials' => $returnedSerials ?: null,
                    'restocked' => $restock,
                ]);

                if ($restock && $product !== null && $product->track_stock) {
                    $firstAlloc = is_array($saleItem->allocations) ? ($saleItem->allocations[0] ?? []) : [];
                    $legacyBatchId = $firstAlloc['batch_id'] ?? null;

                    $this->stock->adjust(
                        $sale->branch_id,
                        $product,
                        $saleItem->product_variant_id,
                        $baseQty,
                        'RETURN',
                        [
                            'batch_id' => $legacyBatchId,
                            'reference_type' => 'sale_return',
                            'reference_id' => $saleReturn->id,
                            'user_id' => $user->id,
                            'note' => "Return {$returnNo} ({$sale->invoice_no})",
                        ]
                    );

                    if ($saleItem->product_batch_id) {
                        $pBatch = ProductBatch::whereKey($saleItem->product_batch_id)->lockForUpdate()->first();
                        if ($pBatch !== null) {
                            $pBatch->qty_in_base_units = round((float) $pBatch->qty_in_base_units + $baseQty, 3);
                            $pBatch->is_active = true;
                            $pBatch->save();
                        }
                    } elseif ($legacyBatchId && ! StockBatch::whereKey($legacyBatchId)->exists()) {
                        // Already incremented via StockService::adjust when batch exists.
                    }

                    if (count($returnedSerials) > 0) {
                        SerialNumber::where('branch_id', $sale->branch_id)
                            ->where('product_id', $saleItem->product_id)
                            ->whereIn('serial', $returnedSerials)
                            ->update(['status' => 'in_stock', 'sale_id' => null, 'sold_at' => null]);
                    }
                }

                $refundTotal += $lineRefund;
                $processedLines++;
            }

            if ($processedLines === 0) {
                throw ValidationException::withMessages(['items' => __('Select at least one item quantity to return.')]);
            }

            $refundTotal = round($refundTotal, 2);
            $saleReturn->update(['refund_total' => $refundTotal]);

            if ($refundMethod === 'credit_note' && $sale->customer_id) {
                $customer = Customer::lockForUpdate()->find($sale->customer_id);
                if ($customer !== null) {
                    $customer->balance = round((float) $customer->balance - $refundTotal, 2);
                    $customer->save();

                    CustomerLedgerEntry::create([
                        'customer_id' => $customer->id,
                        'sale_id' => $sale->id,
                        'user_id' => $user->id,
                        'type' => 'credit',
                        'amount' => $refundTotal,
                        'balance_after' => $customer->balance,
                        'note' => "Return {$returnNo} ({$sale->invoice_no}): {$payload['reason']}",
                    ]);
                }
            }

            if ($refundMethod === 'cash') {
                $shift = CashShift::where('user_id', $user->id)
                    ->where('branch_id', $sale->branch_id)
                    ->whereNull('closed_at')
                    ->lockForUpdate()
                    ->first();

                if ($shift !== null) {
                    $shift->increment('cash_out', $refundTotal);
                }
            }

            AuditLogger::record(
                'sale.returned',
                "Return {$returnNo} on {$sale->invoice_no} — Refund {$refundTotal} ({$refundMethod})",
                ['return_no' => $returnNo, 'invoice_no' => $sale->invoice_no, 'refund' => $refundTotal, 'method' => $refundMethod, 'restock' => $restock],
                'warn',
                'sale',
                $sale->id,
                $user,
            );

            return $saleReturn->load('items.product', 'user', 'approver');
        });
    }
}
