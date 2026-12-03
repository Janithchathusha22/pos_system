<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\ProductBatch;
use App\Models\Supplier;
use App\Models\SupplierReturn;
use App\Services\Pharmacy\SupplierReturnService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SupplierReturnController extends Controller
{
    public function index(Request $request): Response
    {
        $returns = SupplierReturn::query()
            ->with(['supplier:id,name,company_name', 'user:id,name', 'items.product:id,name,brand_name,strength', 'items.batch:id,batch_no,expiry_date'])
            ->where('branch_id', $request->user()->branch_id)
            ->latest()
            ->paginate(20);

        $returnableBatches = ProductBatch::query()
            ->with('product:id,name,brand_name,strength,base_unit_name,units_per_card,cards_per_box')
            ->where('branch_id', $request->user()->branch_id)
            ->where('qty_in_base_units', '>', 0)
            ->orderBy('expiry_date')
            ->get()
            ->map(fn (ProductBatch $b) => [
                'id' => $b->id,
                'product_id' => $b->product_id,
                'product_name' => $b->product?->brand_name ?: $b->product?->translated('name'),
                'strength' => $b->product?->strength,
                'base_unit_name' => $b->product?->base_unit_name ?: 'unit',
                'batch_no' => $b->batch_no,
                'expiry_date' => $b->expiry_date?->toDateString(),
                'days' => $b->expiry_date ? (int) today()->diffInDays($b->expiry_date, false) : null,
                'qty_in_base_units' => (float) $b->qty_in_base_units,
                'unit_cost' => round($b->costPerBaseUnit($b->product), 2),
            ]);

        return Inertia::render('Inventory/Returns', [
            'returns' => $returns,
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name', 'company_name', 'balance_due']),
            'batches' => $returnableBatches,
            'preselectedBatchId' => $request->integer('batch_id') ?: null,
        ]);
    }

    public function store(Request $request, SupplierReturnService $service): RedirectResponse
    {
        $data = $request->validate([
            'supplier_id' => ['required', 'integer', 'exists:suppliers,id'],
            'reason' => ['required', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_batch_id' => ['required', 'integer', 'exists:product_batches,id'],
            'items.*.qty_in_base_units' => ['required', 'numeric', 'gt:0'],
            'items.*.reason' => ['nullable', 'string', 'max:120'],
        ]);

        $return = $service->createReturn($data, $request->user());

        return redirect()->route('inventory.returns.index')->with('success', __('Supplier Return :no posted.', ['no' => $return->return_no]));
    }
}
