<?php

namespace App\Services\Delivery;

use App\Models\DeliveryOrder;
use App\Models\KitchenOrder;
use App\Models\Product;
use App\Models\User;
use App\Services\Ops\KitchenService;
use App\Services\Pos\CheckoutService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Accepting an online order tells the platform, sends the food to the kitchen and makes the POS bill.
 */
class DeliveryOrderService
{
    public function __construct(
        private readonly UberEatsClient $uber,
        private readonly UberEatsOrders $uberOrders,
        private readonly CheckoutService $checkout,
        private readonly KitchenService $kitchen,
    ) {}

    public function accept(DeliveryOrder $order, User $user): void
    {
        if ($order->isFromUber() && $order->items === null) {
            try {
                $this->uberOrders->loadDetails($order);
            } catch (Throwable $e) {
                report($e);
            }
            if ($order->items === null) {
                throw ValidationException::withMessages(['order' => __('The order details did not arrive from Uber Eats yet. Try again, or use the Uber Eats tablet.')]);
            }
        }

        $this->claim($order, 'accepted', $user);

        if ($order->isFromUber()) {
            $this->tellUber($order, fn () => $this->uber->accept($order->external_id, (string) $order->id), 'ACCEPTED');
        }

        $this->sendToKitchen($order, $user);

        // The platform already has our yes, so a billing problem must not undo it. Staff can press "Make bill" again.
        try {
            $this->makeBill($order, $user);
        } catch (Throwable $e) {
            if (! $e instanceof ValidationException) {
                report($e);
            }
            $order->update(['error' => Str::limit($e instanceof ValidationException ? $e->getMessage() : __('The bill was not made. Try again.'), 290)]);
        }
    }

    public function reject(DeliveryOrder $order, User $user, string $code): void
    {
        $this->claim($order, 'rejected', $user);

        if ($order->isFromUber()) {
            $this->tellUber($order, fn () => $this->uber->deny($order->external_id, $code, 'Rejected by the shop'), 'DENIED');
        }
    }

    /**
     * Saves an order the cashier typed in from the platform's own tablet or phone app.
     *
     * @param  array<string, mixed>  $data
     */
    public function createManual(User $user, array $data): DeliveryOrder
    {
        return DB::transaction(function () use ($user, $data): DeliveryOrder {
            $order = DeliveryOrder::create([
                ...$data,
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'status' => 'accepted',
                'handled_by' => $user->id,
                'placed_at' => now(),
                'total' => round(array_sum(array_map(fn (array $item) => $item['price'] * $item['quantity'], $data['items'])), 2),
            ]);
            $this->sendToKitchen($order, $user);
            $this->makeBill($order, $user);

            return $order;
        });
    }

    public function makeBill(DeliveryOrder $order, User $user): void
    {
        DB::transaction(function () use ($order, $user): void {
            $locked = DeliveryOrder::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($locked->sale_id !== null) {
                return;
            }

            $products = $this->matchProducts($locked, $user);
            $lines = collect($locked->items)->map(fn (array $item, int $index): array => [
                ...($products[$index] ? ['product_id' => $products[$index]->id] : ['custom_name' => Str::limit($item['name'], 150)]),
                'quantity' => $item['quantity'],
                'price' => $item['price'],
                'note' => $item['note'] ? Str::limit($item['note'], 150) : null,
            ])->all();

            $sale = $this->checkout->checkout($user, [
                'idempotency_key' => $locked->bill_key,
                'items' => $lines,
                'payments' => [['method' => $locked->platform, 'amount' => (float) $locked->total, 'reference' => $locked->display_no]],
                'order_type' => $locked->platform,
                'notes' => trim("#{$locked->display_no} {$locked->customer_name}"),
            ],
                offline: true, // The order is already taken: a low stock count must not stop the bill.
                taxIncluded: true, // Customers already paid the menu price, so no tax is added on top of it.
            );

            $order->update(['sale_id' => $sale->id, 'error' => null]);
        });
    }

    /** The customer or the platform cancelled the order. The bill is kept, because only a manager may void it. */
    public function cancelledByPlatform(DeliveryOrder $order): void
    {
        $updated = DeliveryOrder::whereKey($order->id)->whereNotIn('status', ['cancelled', 'rejected', 'done'])->update(['status' => 'cancelled']);

        if ($updated === 1) {
            KitchenOrder::whereKey($order->kitchen_order_id)->whereIn('status', ['pending', 'cooking'])->update(['status' => 'served']);
        }
    }

    private function sendToKitchen(DeliveryOrder $order, User $user): void
    {
        if ($order->kitchen_order_id !== null || ! $user->tenant->hasFeature('kitchen')) {
            return;
        }

        $products = $this->matchProducts($order, $user);
        // Items we cannot find in the product list still go to the kitchen, so no food is forgotten.
        $items = collect($order->items)
            ->filter(fn (array $item, int $index) => $products[$index]?->send_to_kitchen ?? true)
            ->map(fn (array $item) => ['name' => ['en' => $item['name']], 'quantity' => (float) $item['quantity'], 'note' => $item['note']])
            ->values()
            ->all();

        if ($items !== []) {
            $ticket = $this->kitchen->createTicket($order->tenant_id, $order->branch_id, $user->id, null, $order->platform, $items, $order->display_no);
            $order->update(['kitchen_order_id' => $ticket->id]);
        }
    }

    /**
     * Finds the shop's product for each order line, by code (SKU or barcode) and then by name.
     *
     * @return array<int, Product|null>
     */
    private function matchProducts(DeliveryOrder $order, User $user): array
    {
        $products = Product::where('tenant_id', $user->tenant_id)->where('is_active', true)->get();
        $normalise = fn (?string $text) => mb_strtolower(Str::squish((string) $text));

        return array_map(function (array $item) use ($products, $normalise, $user): ?Product {
            $code = $normalise($item['code'] ?? null);
            $name = $normalise($item['name']);
            $product = ($item['product_id'] ?? null) !== null
                ? $products->firstWhere('id', $item['product_id'])
                : (($code !== '' ? $products->first(fn (Product $p) => in_array($code, [$normalise($p->sku), $normalise($p->barcode)], true)) : null)
                    ?? $products->first(fn (Product $p) => Collection::make($p->name)->contains(fn ($value) => $normalise($value) === $name)));

            if ($product === null) {
                return null;
            }

            if ($product->requires_prescription || in_array($product->drug_schedule, ['rx', 'controlled'], true)) {
                throw ValidationException::withMessages(['items' => __(':product needs a prescription. Sell it in the POS Terminal.', ['product' => $product->translated('name')])]);
            }

            // A size, serial number or medicine batch must be chosen by a person, so these are billed without a stock change.
            $needsChoice = in_array($product->type, ['variant', 'serial'], true) || ($product->type === 'batch' && $user->tenant->hasFeature('pharmacy'));

            return $needsChoice ? null : $product;
        }, $order->items);
    }

    /** Only one person can answer a new order, even when two press the button together. */
    private function claim(DeliveryOrder $order, string $status, User $user): void
    {
        $claimed = DeliveryOrder::whereKey($order->id)->where('status', 'new')->update(['status' => $status, 'handled_by' => $user->id, 'error' => null]);

        if ($claimed !== 1) {
            throw ValidationException::withMessages(['order' => __('This order was already answered or cancelled.')]);
        }

        $order->refresh();
    }

    private function tellUber(DeliveryOrder $order, callable $call, string $expectedState): void
    {
        try {
            $call();
        } catch (Throwable $e) {
            report($e);

            // Uber may have received our answer although we got an error, or staff answered on the tablet.
            if ($this->uberState($order) === $expectedState) {
                return;
            }

            DeliveryOrder::whereKey($order->id)->where('status', $order->status)->update(['status' => 'new']);

            throw ValidationException::withMessages(['order' => __('Uber Eats did not take the answer. Try again, or answer on the Uber Eats tablet.')]);
        }
    }

    private function uberState(DeliveryOrder $order): ?string
    {
        try {
            return $this->uber->order($order->external_id)['current_state'] ?? null;
        } catch (Throwable) {
            return null;
        }
    }
}
