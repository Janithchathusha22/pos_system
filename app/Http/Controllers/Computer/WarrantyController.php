<?php

namespace App\Http\Controllers\Computer;

use App\Http\Controllers\Computer\Concerns\EnsuresComputerTables;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Product;
use App\Models\SerialNumber;
use App\Models\Supplier;
use App\Models\WarrantyClaim;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class WarrantyController extends Controller
{
    use EnsuresComputerTables;

    public function index(Request $request): Response
    {
        $this->ensureComputerTables();
        $user = $request->user();
        $branchId = $user->branch_id;
        $tenantBranchIds = Branch::where('tenant_id', $user->tenant_id)->pluck('id');

        $lookup = trim($request->string('lookup')->toString());
        $statusFilter = $request->string('status')->toString();
        $lookupResults = [];

        if ($lookup !== '') {
            $lookupResults = SerialNumber::with([
                'product:id,name,brand_name,sku,warranty_months',
                'sale:id,invoice_no,customer_id,created_at',
                'sale.customer:id,name,phone',
            ])
                ->whereIn('branch_id', $tenantBranchIds)
                ->where(function ($q) use ($lookup) {
                    $q->where('serial', 'like', "%{$lookup}%")
                        ->orWhere('serial_2', 'like', "%{$lookup}%")
                        ->orWhereHas('sale', function ($sq) use ($lookup) {
                            $sq->where('invoice_no', 'like', "%{$lookup}%")
                                ->orWhereHas('customer', function ($cq) use ($lookup) {
                                    $cq->where('phone', 'like', "%{$lookup}%")
                                        ->orWhere('name', 'like', "%{$lookup}%");
                                });
                        });
                })
                ->orderByRaw("case when status = 'sold' then 0 else 1 end")
                ->latest('sold_at')
                ->limit(12)
                ->get()
                ->map(function (SerialNumber $sn) {
                    $months = (int) ($sn->product?->warranty_months ?? 0);
                    $purchasedAt = $sn->sold_at ?? $sn->sale?->created_at;
                    $expiresAt = ($sn->status === 'sold' && $purchasedAt && $months > 0)
                        ? Carbon::parse($purchasedAt)->copy()->addMonths($months)
                        : null;
                    $daysRemaining = $expiresAt ? (int) today()->diffInDays($expiresAt, false) : null;

                    $state = match (true) {
                        $sn->status !== 'sold' => 'in_stock',
                        $months <= 0 => 'no_warranty',
                        $daysRemaining !== null && $daysRemaining >= 0 => 'active',
                        default => 'expired',
                    };

                    return [
                        'id' => $sn->id,
                        'serial' => $sn->serial,
                        'serial_2' => $sn->serial_2,
                        'status' => $sn->status,
                        'product_id' => $sn->product_id,
                        'product_name' => $sn->product?->translated('name') ?? 'Hardware Item',
                        'sku' => $sn->product?->sku,
                        'warranty_months' => $months,
                        'sale_id' => $sn->sale_id,
                        'invoice_no' => $sn->sale?->invoice_no,
                        'customer_id' => $sn->sale?->customer_id,
                        'customer_name' => $sn->sale?->customer?->name ?? 'Walk-in Customer',
                        'customer_phone' => $sn->sale?->customer?->phone,
                        'purchased_at' => $purchasedAt ? Carbon::parse($purchasedAt)->toDateString() : null,
                        'expires_at' => $expiresAt?->toDateString(),
                        'days_remaining' => $daysRemaining,
                        'warranty_state' => $state,
                    ];
                })
                ->values();
        }

        $claims = WarrantyClaim::with([
            'product:id,name,sku,warranty_months',
            'sale:id,invoice_no',
            'supplier:id,name',
        ])
            ->where('branch_id', $branchId)
            ->when($statusFilter && $statusFilter !== 'all', fn ($q) => $q->where('status', $statusFilter))
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Computer/Warranties', [
            'lookup' => $lookup,
            'lookupResults' => $lookupResults,
            'claims' => $claims,
            'statusFilter' => $statusFilter ?: 'all',
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name']),
            'products' => Product::where('is_active', true)
                ->orderBy('id')
                ->get(['id', 'name', 'sku', 'warranty_months'])
                ->map(fn (Product $p) => [
                    'id' => $p->id,
                    'name' => $p->translated('name'),
                    'sku' => $p->sku,
                    'warranty_months' => (int) ($p->warranty_months ?? 0),
                ]),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->ensureComputerTables();
        $user = $request->user();
        $tenantId = $user->tenant_id;
        $tenantBranchIds = Branch::where('tenant_id', $tenantId)->pluck('id');

        $data = $request->validate([
            'serial_number_id' => ['nullable', 'integer'],
            'product_id' => ['nullable', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'sale_id' => ['nullable', 'integer'],
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'serial_number' => ['required', 'string', 'max:120'],
            'customer_name' => ['required', 'string', 'max:120'],
            'customer_phone' => ['nullable', 'string', 'max:40'],
            'fault_description' => ['required', 'string', 'max:1000'],
            'purchased_at' => ['nullable', 'date'],
            'warranty_expires_at' => ['nullable', 'date'],
        ]);

        $sn = ! empty($data['serial_number_id'])
            ? SerialNumber::with(['product', 'sale.customer'])
                ->whereIn('branch_id', $tenantBranchIds)
                ->find($data['serial_number_id'])
            : null;

        $purchasedAt = $data['purchased_at'] ?? ($sn?->sold_at ?? $sn?->sale?->created_at)?->toDateString();
        $expiresAt = $data['warranty_expires_at'] ?? null;

        if (! $expiresAt && $purchasedAt && ($sn?->product?->warranty_months ?? 0) > 0) {
            $expiresAt = Carbon::parse($purchasedAt)->addMonths((int) $sn->product->warranty_months)->toDateString();
        }

        $productId = $data['product_id'] ?? $sn?->product_id;
        if (! $productId) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'product_id' => __('Select the product for this RMA claim.'),
            ]);
        }

        $claim = DB::transaction(function () use ($user, $data, $sn, $purchasedAt, $expiresAt, $productId) {
            $nextSeq = WarrantyClaim::whereDate('created_at', today())->lockForUpdate()->count() + 1;
            $claimNo = 'RMA-'.now()->format('ymd').'-'.str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);

            return WarrantyClaim::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'serial_number_id' => $sn?->id,
                'product_id' => $productId,
                'sale_id' => $data['sale_id'] ?? $sn?->sale_id,
                'customer_id' => $data['customer_id'] ?? $sn?->sale?->customer_id,
                'supplier_id' => $data['supplier_id'] ?? null,
                'user_id' => $user->id,
                'claim_no' => $claimNo,
                'serial_number' => $data['serial_number'],
                'customer_name' => $data['customer_name'],
                'customer_phone' => $data['customer_phone'] ?? $sn?->sale?->customer?->phone,
                'fault_description' => $data['fault_description'],
                'status' => 'received',
                'purchased_at' => $purchasedAt,
                'warranty_expires_at' => $expiresAt,
            ]);
        });

        return back()->with('success', __('RMA claim :no registered.', ['no' => $claim->claim_no]));
    }

    public function update(Request $request, WarrantyClaim $claim): RedirectResponse
    {
        $tenantId = $request->user()->tenant_id;

        $data = $request->validate([
            'status' => ['required', Rule::in(WarrantyClaim::STATUSES)],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'resolution_notes' => ['nullable', 'string', 'max:1000'],
            'replacement_serial' => ['nullable', 'string', 'max:120'],
        ]);

        $resolvedAt = $claim->resolved_at;
        if (in_array($data['status'], ['repaired', 'replaced', 'rejected', 'closed'], true) && ! $resolvedAt) {
            $resolvedAt = now();
        }

        $claim->update([
            'status' => $data['status'],
            'supplier_id' => $data['supplier_id'] ?? $claim->supplier_id,
            'resolution_notes' => $data['resolution_notes'] ?? $claim->resolution_notes,
            'replacement_serial' => $data['replacement_serial'] ?? $claim->replacement_serial,
            'resolved_at' => $resolvedAt,
        ]);

        return back()->with('success', __('RMA claim :no updated.', ['no' => $claim->claim_no]));
    }
}
