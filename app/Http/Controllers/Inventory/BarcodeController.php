<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class BarcodeController extends Controller
{
    public function index(Request $request): Response
    {
        $products = Product::where('is_active', true)
            ->orderBy('id')
            ->get([
                'id', 'category_id', 'name', 'brand_name', 'strength', 'sku', 'barcode',
                'sell_price', 'warranty_months', 'rack_location', 'base_unit',
            ])
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'category_id' => $p->category_id,
                'name' => $p->brand_name ? trim($p->brand_name.' '.($p->strength ?? '')) : $p->translated('name'),
                'sku' => $p->sku,
                'barcode' => $p->barcode ?: $p->sku ?: ('PRD-'.str_pad((string) $p->id, 5, '0', STR_PAD_LEFT)),
                'sell_price' => (float) $p->sell_price,
                'warranty_months' => (int) ($p->warranty_months ?? 0),
                'rack_location' => $p->rack_location,
                'base_unit' => $p->base_unit,
            ]);

        return Inertia::render('Inventory/Barcodes', [
            'products' => $products,
            'categories' => Category::orderBy('sort_order')->get(['id', 'name']),
        ]);
    }
}
