<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockBatch;
use App\Models\StockMovement;
use App\Services\Inventory\StockService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class StockController extends Controller
{
    public function index(Request $request): Response
    {
        $branchId = $request->user()->branch_id;

        return Inertia::render('Inventory/Stock', [
            'movements' => StockMovement::with('product:id,name,base_unit')
                ->where('branch_id', $branchId)
                ->latest('id')
                ->limit(50)
                ->get(),
            'batches' => StockBatch::with('product:id,name,base_unit')
                ->where('branch_id', $branchId)
                ->where('quantity', '>', 0)
                ->orderByRaw('expiry_date is null')
                ->orderBy('expiry_date')
                ->limit(100)
                ->get(),
            'products' => Product::where('track_stock', true)->whereNotIn('type', ['serial', 'batch'])->orderBy('id')->get(['id', 'name', 'base_unit']),
        ]);
    }

    public function adjust(Request $request, StockService $stock): RedirectResponse
    {
        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $request->user()->tenant_id)],
            'quantity' => ['required', 'numeric', 'not_in:0'],
            'note' => ['required', 'string', 'max:160'],
        ]);

        $stock->adjust($request->user()->branch_id, Product::findOrFail($data['product_id']), null, (float) $data['quantity'], 'ADJUST', ['note' => $data['note']]);

        return back()->with('success', __('Stock adjusted.'));
    }
}
