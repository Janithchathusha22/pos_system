<?php

namespace App\Services\Pos;

use App\Events\SaleCompleted;
use App\Models\CashShift;
use App\Models\Customer;
use App\Models\Product;
use App\Models\RestaurantTable;
use App\Models\Sale;
use App\Models\User;
use App\Services\Pos\Allocators\BatchFefoAllocator;
use App\Services\Pos\Allocators\RecipeAllocator;
use App\Services\Pos\Allocators\SerialAllocator;
use App\Services\Pos\Allocators\StandardAllocator;
use App\Services\Pos\Allocators\StockAllocator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Checkout pipeline: idempotency guard -> price lines -> validate & allocate stock (per-industry
 * strategy) -> taxes & service charge -> tender validation -> persist -> publish SaleCompleted.
 */
class CheckoutService
{
    public function __construct(private TaxCalculator $taxCalculator) {}

    /**
     * @param  array{idempotency_key: string, items: list<array{product_id: int, variant_id?: int|null, unit_id?: int|null, quantity: float|int|string, price?: float|int|string|null, discount?: float|int|string|null, serials?: list<string>|null, note?: string|null}>, payments: list<array{method: string, amount: float|int|string, reference?: string|null}>, discount?: float|int|string|null, customer_id?: int|null, order_type?: string|null, restaurant_table_id?: int|null, service_charge?: bool|null, offline_ref?: string|null, created_at?: string|null, locale?: string|null, notes?: string|null}  $payload
     */
    public function checkout(User $user, array $payload, bool $offline = false): Sale
    {
        $existing = Sale::withoutGlobalScopes()->where('idempotency_key', $payload['idempotency_key'])->first();

        if ($existing !== null) {
            abort_if($existing->tenant_id !== $user->tenant_id, 409, 'Idempotency key conflict.');

            return $existing;
        }

        $tenant = $user->tenant;
        $branchId = $user->branch_id;

        return DB::transaction(function () use ($user, $tenant, $branchId, $payload, $offline): Sale {
            $products = Product::query()
                ->with(['units', 'variants', 'recipeItems'])
                ->whereIn('id', collect($payload['items'])->pluck('product_id'))
                ->get()
                ->keyBy('id');

            $lines = [];

            foreach ($payload['items'] as $item) {
                $product = $products->get($item['product_id']);

                if ($product === null) {
                    throw ValidationException::withMessages(['items' => __('Product not found.')]);
                }

                $lines[] = $this->buildLine($product, $item, $branchId, $offline);
            }

            $applyServiceCharge = $tenant->hasFeature('service_charge')
                && ($payload['service_charge'] ?? true)
                && in_array($payload['order_type'] ?? 'retail', ['dine_in', 'retail'], true);

            $totals = $this->taxCalculator->calculate($tenant, $lines, (float) ($payload['discount'] ?? 0), $applyServiceCharge);

            $customer = isset($payload['customer_id']) ? Customer::findOrFail($payload['customer_id']) : null;
            [$payments, $tendered, $change] = $this->resolvePayments($payload['payments'], $totals['total'], $customer, $offline);

            $createdAt = $offline && ! empty($payload['created_at']) ? Carbon::parse($payload['created_at']) : now();

            $sale = Sale::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $branchId,
                'user_id' => $user->id,
                'cash_shift_id' => CashShift::where('user_id', $user->id)->where('branch_id', $branchId)->whereNull('closed_at')->value('id'),
                'customer_id' => $customer?->id,
                'restaurant_table_id' => $payload['restaurant_table_id'] ?? null,
                'idempotency_key' => $payload['idempotency_key'],
                'invoice_no' => $this->nextInvoiceNumber($user),
                'offline_ref' => $payload['offline_ref'] ?? null,
                'order_type' => $payload['order_type'] ?? 'retail',
                'locale' => $payload['locale'] ?? $user->locale,
                'notes' => $payload['notes'] ?? null,
                'paid' => $tendered,
                'change' => $change,
                ...$totals,
            ]);
            $sale->created_at = $createdAt;
            $sale->save();

            foreach ($lines as $line) {
                unset($line['is_taxable']);
                $sale->items()->create($line);
            }

            $sale->payments()->createMany($payments);

            if ($sale->restaurant_table_id) {
                RestaurantTable::whereKey($sale->restaurant_table_id)->update(['status' => 'available', 'open_order' => null]);
            }

            SaleCompleted::dispatch($sale->load('items', 'payments'));

            return $sale;
        });
    }

    /**
     * @param  array{variant_id?: int|null, unit_id?: int|null, quantity: float|int|string, price?: float|int|string|null, discount?: float|int|string|null, serials?: list<string>|null, note?: string|null}  $item
     * @return array<string, mixed>
     */
    private function buildLine(Product $product, array $item, int $branchId, bool $offline): array
    {
        $quantity = (float) $item['quantity'];
        $unit = isset($item['unit_id']) ? $product->units->firstWhere('id', $item['unit_id']) : null;
        $variant = isset($item['variant_id']) ? $product->variants->firstWhere('id', $item['variant_id']) : null;

        if ($product->type === 'variant' && $variant === null) {
            throw ValidationException::withMessages(['items' => __('Select a size / colour for :product.', ['product' => $product->translated('name')])]);
        }

        $listPrice = (float) ($unit?->sell_price ?? ($variant && (float) $variant->sell_price > 0 ? $variant->sell_price : $product->sell_price));
        $unitPrice = isset($item['price']) ? max(0, (float) $item['price']) : $listPrice;
        $unitFactor = (float) ($unit?->factor ?? 1);
        $baseQuantity = round($quantity * $unitFactor, 3);
        $discount = max(0, (float) ($item['discount'] ?? 0));
        $lineTotal = round(max(0, $unitPrice * $quantity - $discount), 2);

        $allocations = $this->allocatorFor($product)->allocate($product, [
            'variant_id' => $variant?->id,
            'serials' => $item['serials'] ?? null,
        ], $baseQuantity, $branchId, $offline);

        $name = $product->name;

        if ($variant !== null) {
            $name = array_map(fn ($value) => $value.' ('.$variant->label().')', $name);
        }

        return [
            'product_id' => $product->id,
            'product_variant_id' => $variant?->id,
            'name' => $name,
            'unit_name' => $unit?->name ?? $product->base_unit,
            'unit_factor' => $unitFactor,
            'quantity' => $quantity,
            'unit_price' => $unitPrice,
            'cost_price' => round((float) ($variant && (float) $variant->cost_price > 0 ? $variant->cost_price : $product->cost_price) * $unitFactor, 2),
            'discount' => $discount,
            'line_total' => $lineTotal,
            'allocations' => $allocations ?: null,
            'note' => $item['note'] ?? null,
            'is_taxable' => $product->is_taxable,
        ];
    }

    private function allocatorFor(Product $product): StockAllocator
    {
        return match ($product->type) {
            'batch' => app(BatchFefoAllocator::class),
            'serial' => app(SerialAllocator::class),
            'recipe' => app(RecipeAllocator::class),
            'service' => new class implements StockAllocator
            {
                public function allocate(Product $product, array $line, float $baseQuantity, int $branchId, bool $allowShortage): array
                {
                    return [];
                }
            },
            default => app(StandardAllocator::class),
        };
    }

    /**
     * Normalises tenders so that recorded payments sum to the bill total (cash is stored net of change).
     *
     * @param  list<array{method: string, amount: float|int|string, reference?: string|null}>  $payments
     * @return array{0: list<array{method: string, amount: float, reference: string|null}>, 1: float, 2: float}
     */
    private function resolvePayments(array $payments, float $total, ?Customer $customer, bool $offline): array
    {
        $tendered = round(array_sum(array_map(fn ($p) => (float) $p['amount'], $payments)), 2);

        if ($tendered + 0.001 < $total) {
            throw ValidationException::withMessages(['payments' => __('Payment is less than the bill total.')]);
        }

        $nonCash = array_sum(array_map(fn ($p) => $p['method'] === 'cash' ? 0 : (float) $p['amount'], $payments));

        if ($nonCash - 0.001 > $total) {
            throw ValidationException::withMessages(['payments' => __('Card / credit payments cannot exceed the bill total.')]);
        }

        $credit = array_sum(array_map(fn ($p) => $p['method'] === 'credit' ? (float) $p['amount'] : 0, $payments));

        if ($credit > 0) {
            if ($customer === null) {
                throw ValidationException::withMessages(['payments' => __('Select a customer for credit sales.')]);
            }

            $limit = (float) $customer->credit_limit;

            if (! $offline && $limit > 0 && (float) $customer->balance + $credit > $limit) {
                throw ValidationException::withMessages(['payments' => __('Credit limit exceeded for :customer.', ['customer' => $customer->name])]);
            }
        }

        $change = round($tendered - $total, 2);
        $remainingChange = $change;
        $normalised = [];

        foreach ($payments as $payment) {
            $amount = (float) $payment['amount'];

            if ($payment['method'] === 'cash' && $remainingChange > 0) {
                $deduct = min($amount, $remainingChange);
                $amount -= $deduct;
                $remainingChange -= $deduct;
            }

            if ($amount > 0) {
                $normalised[] = ['method' => $payment['method'], 'amount' => round($amount, 2), 'reference' => $payment['reference'] ?? null];
            }
        }

        return [$normalised, $tendered, $change];
    }

    private function nextInvoiceNumber(User $user): string
    {
        $code = $user->branch?->code ?? 'POS';
        $prefix = $code.'-'.now()->format('ymd').'-';
        $countToday = Sale::where('branch_id', $user->branch_id)->where('invoice_no', 'like', $prefix.'%')->count();

        return $prefix.str_pad((string) ($countToday + 1), 4, '0', STR_PAD_LEFT);
    }
}
