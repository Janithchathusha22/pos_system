<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Grn;
use App\Models\Product;
use App\Models\Supplier;
use App\Services\Inventory\StockService;
use App\Services\Pharmacy\PharmacyGrnService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Goods Received Notes: procurement-to-stock-in, creating product_batches (pharmacy with bonus stock) and IMEIs.
 */
class GrnController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Inventory/Grns/Index', [
            'grns' => Grn::with([
                'supplier:id,name,company_name',
                'items.product:id,name,brand_name,strength,base_unit,base_unit_name',
            ])->withCount('items')->latest()->paginate(25),
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('Inventory/Grns/Create', [
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name', 'company_name', 'credit_days']),
            'products' => Product::with('variants:id,product_id,options')
                ->where('track_stock', true)
                ->where('is_active', true)
                ->orderBy('id')
                ->get([
                    'id', 'name', 'brand_name', 'generic_name', 'strength', 'type', 'base_unit',
                    'base_unit_name', 'units_per_card', 'cards_per_box', 'cost_price', 'sell_price', 'barcode', 'sku',
                ]),
        ]);
    }

    public function store(Request $request, StockService $stock, PharmacyGrnService $pharmacyGrn): RedirectResponse
    {
        $user = $request->user();
        $tenantId = $user->tenant_id;

        if ($user->tenant->hasFeature('pharmacy')) {
            $data = $request->validate([
                'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
                'supplier_invoice' => ['nullable', 'string', 'max:64'],
                'paid_amount' => ['nullable', 'numeric', 'min:0'],
                'notes' => ['nullable', 'string', 'max:500'],
                'items' => ['required', 'array', 'min:1'],
                'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
                'items.*.unit_type' => ['nullable', Rule::in(['box', 'card', 'unit'])],
                'items.*.paid_qty' => ['required', 'numeric', 'min:0'],
                'items.*.free_bonus_qty' => ['nullable', 'numeric', 'min:0'],
                'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
                'items.*.mrp_per_box' => ['nullable', 'numeric', 'min:0'],
                'items.*.mrp_per_card' => ['nullable', 'numeric', 'min:0'],
                'items.*.mrp_per_unit' => ['nullable', 'numeric', 'min:0'],
                'items.*.batch_no' => ['required', 'string', 'max:64'],
                'items.*.expiry_date' => ['required', 'date'],
            ]);

            $grn = $pharmacyGrn->receive([...$data, 'branch_id' => $user->branch_id], $user);

            return redirect()->route('inventory.grns.index')->with('success', __('GRN :no posted.', ['no' => $grn->grn_no]));
        }

        $data = $request->validate([
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'supplier_invoice' => ['nullable', 'string', 'max:64'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'paid_amount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['nullable', 'numeric', 'min:0'],
            'items.*.free_bonus_qty' => ['nullable', 'numeric', 'min:0'],
            'items.*.cost_price' => ['required', 'numeric', 'min:0'],
            'items.*.new_sell_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.batch_no' => ['nullable', 'string', 'max:64'],
            'items.*.expiry_date' => ['nullable', 'date'],
            'items.*.serials' => ['nullable', 'array'],
            'items.*.serials.*' => ['string', 'max:64'],
        ]);

        $grn = $stock->receiveGrn([...$data, 'branch_id' => $user->branch_id], $user);

        return redirect()->route('inventory.grns.index')->with('success', __('GRN :no posted.', ['no' => $grn->grn_no]));
    }
}
