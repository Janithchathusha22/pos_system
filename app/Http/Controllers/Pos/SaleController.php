<?php

namespace App\Http\Controllers\Pos;

use App\Http\Controllers\Controller;
use App\Http\Requests\CheckoutRequest;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\SaleReturnItem;
use App\Services\Pos\CheckoutService;
use App\Services\Pos\SaleReturnService;
use App\Services\Pos\SaleVoidService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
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

    public function returnItems(Request $request, Sale $sale, SaleReturnService $returns): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.sale_item_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0'],
            'items.*.serials' => ['nullable', 'array'],
            'items.*.serials.*' => ['string', 'max:64'],
            'refund_method' => ['required', Rule::in(SaleReturn::REFUND_METHODS)],
            'reason' => ['required', 'string', 'max:255'],
            'restock' => ['boolean'],
            'pin' => ['nullable', 'string', 'max:12'],
        ]);

        $saleReturn = $returns->process($sale, $request->user(), $data);

        return back()->with('success', __('Return :no recorded (Refund: :amount).', [
            'no' => $saleReturn->return_no,
            'amount' => number_format((float) $saleReturn->refund_total, 2),
        ]));
    }

    /**
     * @return array<string, mixed>
     */
    public static function receipt(Sale $sale): array
    {
        $sale->loadMissing(
            'items.product:id,sku,type,brand_name,generic_name,strength,dosage_form,drug_schedule,warranty_months',
            'items.batch:id,batch_no,expiry_date',
            'payments',
            'customer:id,name,phone,age,gender,allergies,balance,loyalty_points',
            'prescription.doctor:id,name,slmc_reg_no',
            'user:id,name',
            'salesRep:id,name',
            'branch:id,name,address'
        );

        $hasReturnsTable = Schema::hasTable('sale_returns') && Schema::hasTable('sale_return_items');
        $returns = $hasReturnsTable
            ? $sale->returns()->with(['items.product:id,name', 'user:id,name', 'approver:id,name'])->get()
            : collect();

        $returnedByItem = $hasReturnsTable
            ? SaleReturnItem::whereIn('sale_item_id', $sale->items->pluck('id'))
                ->get()
                ->groupBy('sale_item_id')
            : collect();

        return [
            ...$sale->only([
                'id', 'invoice_no', 'offline_ref', 'status', 'order_type', 'subtotal', 'discount', 'service_charge',
                'vat', 'sscl', 'total', 'paid', 'change', 'locale', 'notes', 'meter_reading', 'next_meter_reading', 'void_reason', 'created_at', 'prescription_id',
            ]),
            'items' => $sale->items->map(function ($item) use ($returnedByItem) {
                $retRows = $returnedByItem->get($item->id) ?? collect();
                $returnedQty = round((float) $retRows->sum('quantity'), 3);
                $returnedSerials = $retRows->flatMap(fn ($r) => $r->returned_serials ?? [])->values()->all();

                return [
                    ...$item->only([
                        'id', 'product_id', 'product_batch_id', 'name', 'unit_name', 'sold_unit_type', 'quantity',
                        'sold_qty', 'deducted_base_qty', 'unit_price', 'discount', 'line_total', 'allocations',
                        'dosage_instruction_json', 'note',
                    ]),
                    'sku' => $item->product?->sku,
                    'product_type' => $item->product?->type,
                    'brand_name' => $item->product?->brand_name,
                    'generic_name' => $item->product?->generic_name,
                    'strength' => $item->product?->strength,
                    'dosage_form' => $item->product?->dosage_form,
                    'drug_schedule' => $item->product?->drug_schedule,
                    'warranty_months' => (int) ($item->product?->warranty_months ?? 0),
                    'batch_no' => $item->batch?->batch_no ?? ($item->allocations[0]['batch_no'] ?? null),
                    'expiry_date' => $item->batch?->expiry_date?->toDateString() ?? ($item->allocations[0]['expiry_date'] ?? null),
                    'returned_qty' => $returnedQty,
                    'returned_serials' => $returnedSerials,
                ];
            }),
            'returns' => $returns->map(fn (SaleReturn $r) => [
                'id' => $r->id,
                'return_no' => $r->return_no,
                'refund_method' => $r->refund_method,
                'refund_total' => (float) $r->refund_total,
                'reason' => $r->reason,
                'restock' => (bool) $r->restock,
                'created_at' => $r->created_at?->toIso8601String(),
                'user_name' => $r->user?->name,
                'approver_name' => $r->approver?->name,
                'items' => $r->items->map(fn (SaleReturnItem $ri) => [
                    'id' => $ri->id,
                    'product_name' => $ri->product?->translated('name') ?? 'Item',
                    'quantity' => (float) $ri->quantity,
                    'refund_amount' => (float) $ri->refund_amount,
                    'returned_serials' => $ri->returned_serials ?? [],
                    'restocked' => (bool) $ri->restocked,
                ]),
            ]),
            'payments' => $sale->payments->map(fn ($payment) => $payment->only(['method', 'amount', 'reference'])),
            'customer' => $sale->customer,
            'prescription' => $sale->prescription ? [
                'id' => $sale->prescription->id,
                'doctor_name' => $sale->prescription->doctor?->name ?? $sale->prescription->doctor_name_manual,
                'slmc_no' => $sale->prescription->slmc_no ?? $sale->prescription->doctor?->slmc_reg_no,
                'notes' => $sale->prescription->notes,
                'image_path' => $sale->prescription->image_path,
            ] : null,
            'cashier' => $sale->user?->name,
            'sales_rep' => $sale->salesRep?->name,
            'branch' => $sale->branch,
        ];
    }
}
