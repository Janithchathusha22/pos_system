<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Grn;
use App\Models\Product;
use App\Models\Supplier;
use App\Services\Inventory\StockService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Goods Received Notes: procurement-to-stock-in, creating batches (pharmacy) and IMEIs (phone shops).
 */
class GrnController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Inventory/Grns/Index', [
            'grns' => Grn::with('supplier:id,name')->withCount('items')->latest()->paginate(25),
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('Inventory/Grns/Create', [
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name']),
            'products' => Product::with('variants:id,product_id,options')
                ->where('track_stock', true)
                ->where('is_active', true)
                ->orderBy('id')
                ->get(['id', 'name', 'type', 'base_unit', 'cost_price', 'barcode', 'sku']),
        ]);
    }

    public function store(Request $request, StockService $stock): RedirectResponse
    {
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'supplier_invoice' => ['nullable', 'string', 'max:64'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['nullable', 'numeric', 'min:0'],
            'items.*.cost_price' => ['required', 'numeric', 'min:0'],
            'items.*.batch_no' => ['nullable', 'string', 'max:64'],
            'items.*.expiry_date' => ['nullable', 'date'],
            'items.*.serials' => ['nullable', 'array'],
            'items.*.serials.*' => ['string', 'max:64'],
        ]);

        $grn = $stock->receiveGrn([...$data, 'branch_id' => $request->user()->branch_id], $request->user());

        return redirect()->route('inventory.grns.index')->with('success', __('GRN :no posted.', ['no' => $grn->grn_no]));
    }
}
