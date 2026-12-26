<?php

namespace App\Http\Controllers\Computer;

use App\Http\Controllers\Computer\Concerns\EnsuresComputerTables;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\PcBuildQuote;
use App\Models\Product;
use App\Models\SerialNumber;
use App\Models\StockLevel;
use App\Services\Computer\PcCompatibilityService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class PcBuilderController extends Controller
{
    use EnsuresComputerTables;

    public function index(Request $request): Response
    {
        $this->ensureComputerTables();
        $user = $request->user();
        $branchId = $user->branch_id;

        $levels = StockLevel::where('branch_id', $branchId)->get()
            ->groupBy('product_id')
            ->map(fn ($group) => (float) $group->sum('quantity'));

        $serialCounts = SerialNumber::where('branch_id', $branchId)
            ->where('status', 'in_stock')
            ->selectRaw('product_id, count(*) as total')
            ->groupBy('product_id')
            ->pluck('total', 'product_id');

        $products = Product::where('is_active', true)
            ->where('type', '!=', 'service')
            ->orderBy('id')
            ->get(['id', 'category_id', 'name', 'brand_name', 'sku', 'type', 'sell_price', 'warranty_months', 'meta', 'track_stock'])
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'category_id' => $p->category_id,
                'name' => $p->translated('name'),
                'brand_name' => $p->brand_name,
                'sku' => $p->sku,
                'type' => $p->type,
                'sell_price' => (float) $p->sell_price,
                'warranty_months' => (int) ($p->warranty_months ?? 0),
                'stock' => $p->type === 'serial'
                    ? (int) ($serialCounts->get($p->id, 0) ?: $levels->get($p->id, 0))
                    : (float) $levels->get($p->id, 0),
                'meta' => $p->meta ?? [],
            ]);

        $quotes = PcBuildQuote::with(['creator:id,name', 'customer:id,name,phone'])
            ->where('branch_id', $branchId)
            ->latest()
            ->paginate(12)
            ->withQueryString();

        return Inertia::render('Computer/PcBuilder', [
            'products' => $products,
            'customers' => Customer::orderBy('name')->get(['id', 'name', 'phone']),
            'quotes' => $quotes,
        ]);
    }

    public function store(Request $request, PcCompatibilityService $compatibility): RedirectResponse
    {
        $this->ensureComputerTables();
        $user = $request->user();
        $tenantId = $user->tenant_id;

        $data = $request->validate([
            'build_title' => ['required', 'string', 'max:160'],
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'customer_name' => ['nullable', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:40'],
            'assembly_fee' => ['nullable', 'numeric', 'min:0', 'max:500000'],
            'discount' => ['nullable', 'numeric', 'min:0', 'max:5000000'],
            'valid_days' => ['nullable', 'integer', 'min:1', 'max:60'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1', 'max:25'],
            'items.*.slot' => ['required', 'string', 'max:32'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.quantity' => ['required', 'numeric', 'min:1', 'max:50'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
        ]);

        $productMap = Product::whereIn('id', collect($data['items'])->pluck('product_id')->unique())
            ->get()
            ->keyBy('id');

        $selections = [];
        $normalizedItems = [];
        $subtotal = 0.0;

        foreach ($data['items'] as $row) {
            /** @var Product $product */
            $product = $productMap->get($row['product_id']);
            $qty = max(1, (int) $row['quantity']);
            $unitPrice = isset($row['unit_price']) ? (float) $row['unit_price'] : (float) $product->sell_price;
            $lineTotal = round($unitPrice * $qty, 2);
            $subtotal += $lineTotal;

            $selections[] = [
                'slot' => $row['slot'],
                'product' => $product,
                'quantity' => $qty,
            ];

            $normalizedItems[] = [
                'slot' => $row['slot'],
                'product_id' => $product->id,
                'name' => $product->translated('name'),
                'sku' => $product->sku,
                'quantity' => $qty,
                'unit_price' => $unitPrice,
                'warranty_months' => (int) ($product->warranty_months ?? 0),
                'line_total' => $lineTotal,
                'meta' => $product->meta ?? [],
            ];
        }

        $analysis = $compatibility->analyze($selections);
        $assemblyFee = round((float) ($data['assembly_fee'] ?? 0), 2);
        $discount = round((float) ($data['discount'] ?? 0), 2);
        $total = max(0, round($subtotal + $assemblyFee - $discount, 2));

        $customer = ! empty($data['customer_id']) ? Customer::find($data['customer_id']) : null;

        $quote = DB::transaction(function () use ($user, $data, $customer, $normalizedItems, $analysis, $subtotal, $assemblyFee, $discount, $total) {
            $nextSeq = PcBuildQuote::whereDate('created_at', today())->lockForUpdate()->count() + 1;
            $quoteNo = 'QTN-'.now()->format('ymd').'-'.str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);

            return PcBuildQuote::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'customer_id' => $customer?->id,
                'user_id' => $user->id,
                'quote_no' => $quoteNo,
                'customer_name' => ($data['customer_name'] ?? null) ?: $customer?->name ?: 'Walk-in PC Client',
                'customer_phone' => ($data['customer_phone'] ?? null) ?: $customer?->phone,
                'build_title' => $data['build_title'],
                'items' => $normalizedItems,
                'estimated_wattage' => $analysis['estimated_wattage'],
                'compatibility_notes' => $analysis['warnings'],
                'subtotal' => round($subtotal, 2),
                'assembly_fee' => $assemblyFee,
                'discount' => $discount,
                'total' => $total,
                'status' => 'sent',
                'valid_until' => today()->addDays((int) ($data['valid_days'] ?? 7)),
                'notes' => $data['notes'] ?? null,
            ]);
        });

        return back()->with('success', __('PC Build Quotation :no saved.', ['no' => $quote->quote_no]));
    }

    public function updateStatus(Request $request, PcBuildQuote $quote): RedirectResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['draft', 'sent', 'converted', 'expired'])],
        ]);

        $quote->update(['status' => $data['status']]);

        return back()->with('success', __('Quotation :no marked as :status.', [
            'no' => $quote->quote_no,
            'status' => $data['status'],
        ]));
    }
}
