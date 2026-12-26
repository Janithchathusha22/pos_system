<?php

namespace App\Http\Controllers\Delivery;

use App\Http\Controllers\Controller;
use App\Models\DeliveryConnection;
use App\Models\DeliveryOrder;
use App\Models\Product;
use App\Services\Delivery\DeliveryOrderService;
use App\Services\Delivery\UberEatsClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Uber Eats and PickMe Food orders of the user's current branch.
 */
class OnlineOrderController extends Controller
{
    public function __construct(private readonly DeliveryOrderService $service) {}

    public function index(Request $request): Response
    {
        $platforms = $this->platforms($request);

        return Inertia::render('OnlineOrders/Index', [
            'platforms' => $platforms,
            'orders' => fn () => DeliveryOrder::with('sale:id,invoice_no,status')
                ->where('branch_id', $request->user()->branch_id)
                ->where(fn ($query) => $query->whereIn('status', ['new', 'accepted', 'ready'])->orWhere('updated_at', '>=', now()->subDay()))
                ->orderBy('id')
                ->get(['id', 'platform', 'external_id', 'display_no', 'status', 'customer_name', 'customer_phone', 'items', 'total', 'note', 'error', 'sale_id', 'placed_at']),
            'products' => fn () => Product::where('is_active', true)
                ->whereNotIn('type', ['variant', 'serial'])
                ->orderBy('id')
                ->get(['id', 'name', 'sell_price']),
        ]);
    }

    /** Asked every few seconds by all POS screens, for the new order alert. */
    public function count(Request $request): JsonResponse
    {
        return response()->json(['new' => DeliveryOrder::where('branch_id', $request->user()->branch_id)
            ->whereIn('platform', DeliveryConnection::platformsFor($request->user()))
            ->where('status', 'new')
            ->count()]);
    }

    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'platform' => ['required', Rule::in($this->platforms($request))],
            'display_no' => ['required', 'string', 'max:40'],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:40'],
            'note' => ['nullable', 'string', 'max:490'],
            'items' => ['required', 'array', 'min:1', 'max:60'],
            'items.*.product_id' => ['nullable', 'integer', Rule::exists('products', 'id')->where('tenant_id', $user->tenant_id)],
            'items.*.name' => ['required', 'string', 'max:150'],
            'items.*.quantity' => ['required', 'integer', 'between:1,999'],
            'items.*.price' => ['required', 'numeric', 'between:0,9999999'],
            'items.*.note' => ['nullable', 'string', 'max:150'],
        ]);

        $exists = DeliveryOrder::where('branch_id', $user->branch_id)
            ->where('platform', $data['platform'])
            ->where('display_no', $data['display_no'])
            ->where('created_at', '>=', now()->subHours(12))
            ->exists();
        if ($exists) {
            throw ValidationException::withMessages(['display_no' => __('This order number is already in the list.')]);
        }

        $data['items'] = array_map(fn (array $item): array => [
            'product_id' => $item['product_id'] ?? null,
            'name' => $item['name'],
            'code' => null,
            'quantity' => (int) $item['quantity'],
            'price' => round((float) $item['price'], 2),
            'note' => $item['note'] ?? null,
        ], $data['items']);

        $this->service->createManual($user, $data);

        return back()->with('success', __('Order :no added.', ['no' => $data['display_no']]));
    }

    public function accept(Request $request, DeliveryOrder $order): RedirectResponse
    {
        $this->authorizeOrder($request, $order);

        try {
            $this->service->accept($order, $request->user());
        } catch (ValidationException $e) {
            return back()->with('error', $e->getMessage());
        }

        return $order->error === null
            ? back()->with('success', __('Order :no accepted.', ['no' => $order->display_no]))
            : back()->with('error', __('Order accepted, but the bill was not made: :error', ['error' => $order->error]));
    }

    public function reject(Request $request, DeliveryOrder $order): RedirectResponse
    {
        $this->authorizeOrder($request, $order);
        $data = $request->validate(['reason' => ['required', Rule::in(UberEatsClient::DENY_CODES)]]);

        try {
            $this->service->reject($order, $request->user(), $data['reason']);
        } catch (ValidationException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', __('Order :no rejected.', ['no' => $order->display_no]));
    }

    public function bill(Request $request, DeliveryOrder $order): RedirectResponse
    {
        $this->authorizeOrder($request, $order);
        abort_unless(in_array($order->status, ['accepted', 'ready', 'done'], true), 409);

        try {
            $this->service->makeBill($order, $request->user());
        } catch (ValidationException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', __('Bill made.'));
    }

    public function advance(Request $request, DeliveryOrder $order): RedirectResponse
    {
        $this->authorizeOrder($request, $order);
        $data = $request->validate(['status' => ['required', Rule::in(['ready', 'done'])]]);
        $from = $data['status'] === 'ready' ? ['accepted'] : ['accepted', 'ready'];

        // Checked in the update itself, so an order cancelled a moment ago stays cancelled.
        $updated = DeliveryOrder::whereKey($order->id)->whereIn('status', $from)->update(['status' => $data['status']]);

        return $updated === 1 ? back() : back()->with('error', __('This order was already changed or cancelled.'));
    }

    /**
     * @return list<string>
     */
    private function platforms(Request $request): array
    {
        $platforms = DeliveryConnection::platformsFor($request->user());
        abort_if($platforms === [], 403);

        return $platforms;
    }

    private function authorizeOrder(Request $request, DeliveryOrder $order): void
    {
        abort_unless($order->tenant_id === $request->user()->tenant_id && $order->branch_id === $request->user()->branch_id, 404);
        abort_unless(in_array($order->platform, $this->platforms($request), true), 403);
    }
}
