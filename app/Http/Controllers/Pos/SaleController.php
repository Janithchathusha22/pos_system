<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Http\Requests\CheckoutRequest;
use App\Models\Sale;
use App\Services\Pos\CheckoutService;
use App\Services\Pos\SaleVoidService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpKernel\Exception\HttpException;

class SaleController extends Controller
{
    public function store(CheckoutRequest $request, CheckoutService $checkout): JsonResponse
    {
        $sale = $checkout->checkout($request->user(), $request->validated());

        return response()->json(['sale' => static::receipt($sale)], $sale->wasRecentlyCreated ? 201 : 200);
    }

    /**
     * Offline queue replay. Each sale is committed independently; the idempotency UUID makes retries safe.
     */
    public function sync(Request $request, CheckoutService $checkout): JsonResponse
    {
        $request->validate(['sales' => ['required', 'array', 'max:200'], ...CheckoutRequest::saleRules('sales.*.')]);

        $results = collect($request->input('sales'))->map(function (array $payload) use ($checkout, $request) {
            try {
                $sale = $checkout->checkout($request->user(), $payload, offline: true);

                return ['idempotency_key' => $payload['idempotency_key'], 'status' => 'synced', 'invoice_no' => $sale->invoice_no];
            } catch (ValidationException $exception) {
                return ['idempotency_key' => $payload['idempotency_key'], 'status' => 'rejected', 'message' => collect($exception->errors())->flatten()->first()];
            } catch (HttpException $exception) {
                return ['idempotency_key' => $payload['idempotency_key'], 'status' => 'rejected', 'message' => $exception->getMessage()];
            }
        });

        return response()->json(['results' => $results]);
    }

    public function index(Request $request): Response
    {
        $sales = Sale::query()
            ->with('user:id,name', 'customer:id,name')
            ->where('branch_id', $request->user()->branch_id)
            ->when($request->string('search')->toString(), fn ($q, $term) => $q->where('invoice_no', 'like', "%{$term}%"))
            ->when($request->string('date')->toString(), fn ($q, $date) => $q->whereDate('created_at', $date))
            ->latest()
            ->paginate(30)
            ->withQueryString();

        return Inertia::render('Pos/Sales/Index', [
            'sales' => $sales,
            'filters' => $request->only('search', 'date'),
        ]);
    }

    public function show(Sale $sale): Response
    {
        return Inertia::render('Pos/Sales/Show', ['sale' => static::receipt($sale)]);
    }

    public function void(Request $request, Sale $sale, SaleVoidService $voids): RedirectResponse
    {
        $data = $request->validate([
            'pin' => ['required', 'string', 'max:12'],
            'reason' => ['required', 'string', 'max:160'],
        ]);

        $voids->void($sale, $request->user(), $data['pin'], $data['reason']);

        return back()->with('success', __('Sale :no voided.', ['no' => $sale->invoice_no]));
    }

    /**
     * @return array<string, mixed>
     */
    public static function receipt(Sale $sale): array
    {
        $sale->loadMissing('items', 'payments', 'customer:id,name,phone,balance,loyalty_points', 'user:id,name', 'branch:id,name,address');

        return [
            ...$sale->only([
                'id', 'invoice_no', 'offline_ref', 'status', 'order_type', 'subtotal', 'discount', 'service_charge',
                'vat', 'sscl', 'total', 'paid', 'change', 'locale', 'notes', 'void_reason', 'created_at',
            ]),
            'items' => $sale->items->map(fn ($item) => $item->only([
                'id', 'product_id', 'name', 'unit_name', 'quantity', 'unit_price', 'discount', 'line_total', 'allocations', 'note',
            ])),
            'payments' => $sale->payments->map(fn ($payment) => $payment->only(['method', 'amount', 'reference'])),
            'customer' => $sale->customer,
            'cashier' => $sale->user?->name,
            'branch' => $sale->branch,
        ];
    }
}
