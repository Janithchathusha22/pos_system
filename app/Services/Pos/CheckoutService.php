<?php

namespace App\Services\Pos;

use App\Events\SaleCompleted;
use App\Models\CashShift;
use App\Models\Cheque;
use App\Models\ClinicAppointment;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\GymMember;
use App\Models\PcBuildQuote;
use App\Models\Prescription;
use App\Models\Product;
use App\Models\RepairJob;
use App\Models\RestaurantTable;
use App\Models\Sale;
use App\Models\SalonAppointment;
use App\Models\Tenant;
use App\Models\User;
use App\Models\VehicleRental;
use App\Services\AuditLogger;
use App\Services\Pharmacy\ControlledDrugAuditService;
use App\Services\Pharmacy\FefoBatchService;
use App\Services\Pharmacy\UnitConversionService;
use App\Services\Pos\Allocators\BatchFefoAllocator;
use App\Services\Pos\Allocators\RecipeAllocator;
use App\Services\Pos\Allocators\SerialAllocator;
use App\Services\Pos\Allocators\StandardAllocator;
use App\Services\Pos\Allocators\StockAllocator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

/**
 * Checkout pipeline: idempotency guard -> price lines -> validate & allocate stock (FEFO / pharmacy / per-industry)
 * -> Rx & Controlled Drug gate -> taxes & service charge -> tender validation -> persist -> publish SaleCompleted.
 */
class CheckoutService
{
    public function __construct(
        private TaxCalculator $taxCalculator,
        private FefoBatchService $fefoBatches,
        private UnitConversionService $unitConverter,
        private ControlledDrugAuditService $controlledAudit,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     * @param  bool  $taxIncluded  prices already contain tax, whatever the shop's own setting is
     */
    public function checkout(User $user, array $payload, bool $offline = false, bool $taxIncluded = false): Sale
    {
        $existing = Sale::withoutGlobalScopes()->where('idempotency_key', $payload['idempotency_key'])->first();

        if ($existing !== null) {
            abort_if($existing->tenant_id !== $user->tenant_id, 409, 'Idempotency key conflict.');

            return $existing;
        }

        $tenant = $user->tenant;
        $branchId = $user->branch_id;

        return DB::transaction(function () use ($user, $tenant, $branchId, $payload, $offline, $taxIncluded): Sale {
            $productIds = collect($payload['items'])->pluck('product_id')->filter()->values();
            $products = $productIds->isNotEmpty()
                ? Product::query()
                    ->with(['units', 'variants', 'recipeItems'])
                    ->whereIn('id', $productIds)
                    ->get()
                    ->keyBy('id')
                : collect();

            $customProduct = null;
            $lines = [];
            $needsPrescription = false;
            $hasControlled = false;

            foreach ($payload['items'] as $item) {
                $customName = trim((string) ($item['custom_name'] ?? ''));

                if (empty($item['product_id']) && $customName !== '') {
                    $product = $customProduct ??= $this->resolveCustomItemProduct($tenant);
                } else {
                    $product = $products->get($item['product_id']);
                }

                if ($product === null) {
                    throw ValidationException::withMessages(['items' => __('Product not found.')]);
                }

                if ($product->requires_prescription || $product->drug_schedule === 'rx' || $product->drug_schedule === 'controlled') {
                    $needsPrescription = true;
                }
                if ($product->drug_schedule === 'controlled') {
                    $hasControlled = true;
                }

                $lines[] = $this->buildLine($tenant, $product, $item, $branchId, $offline);
            }

            $customer = isset($payload['customer_id']) ? Customer::findOrFail($payload['customer_id']) : null;
            $prescription = $this->resolvePrescription($tenant, $user, $branchId, $customer, $payload, $needsPrescription, $hasControlled, $offline);

            $applyServiceCharge = $tenant->hasFeature('service_charge')
                && ($payload['service_charge'] ?? true)
                && in_array($payload['order_type'] ?? 'retail', ['dine_in', 'retail'], true);

            $taxTenant = $taxIncluded ? (clone $tenant)->forceFill(['prices_include_tax' => true]) : $tenant;
            $totals = $this->taxCalculator->calculate($taxTenant, $lines, (float) ($payload['discount'] ?? 0), $applyServiceCharge);

            $this->enforceDiscountLimit($user, $lines, (float) ($payload['discount'] ?? 0), $payload['discount_pin'] ?? null, $offline);

            [$payments, $tendered, $change] = $this->resolvePayments($payload['payments'], $totals['total'], $customer, $offline);

            $createdAt = $offline && ! empty($payload['created_at']) ? Carbon::parse($payload['created_at']) : now();

            $salesRepId = ! empty($payload['sales_rep_id'])
                ? User::where('tenant_id', $user->tenant_id)->whereKey((int) $payload['sales_rep_id'])->value('id')
                : $user->id;

            $sale = Sale::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $branchId,
                'user_id' => $user->id,
                'sales_rep_id' => $salesRepId,
                'cash_shift_id' => CashShift::where('user_id', $user->id)->where('branch_id', $branchId)->whereNull('closed_at')->value('id'),
                'customer_id' => $customer?->id,
                'prescription_id' => $prescription?->id,
                'restaurant_table_id' => $payload['restaurant_table_id'] ?? null,
                'idempotency_key' => $payload['idempotency_key'],
                'invoice_no' => $this->nextInvoiceNumber($user),
                'offline_ref' => $payload['offline_ref'] ?? null,
                'status' => 'completed',
                'order_type' => $payload['order_type'] ?? 'retail',
                'locale' => $payload['locale'] ?? $user->locale ?? $tenant->default_locale ?? 'en',
                'notes' => $payload['notes'] ?? null,
                'meter_reading' => $payload['meter_reading'] ?? null,
                'next_meter_reading' => $payload['next_meter_reading'] ?? null,
                'paid' => $tendered,
                'change' => $change,
                ...$totals,
            ]);
            $sale->created_at = $createdAt;
            $sale->save();

            foreach ($lines as $line) {
                unset($line['is_taxable']);
                $sale->items()->create($line);
            }

            $sale->payments()->createMany($payments);

            if (Schema::hasTable('cheques')) {
                foreach ($payload['payments'] as $rawPayment) {
                    if (($rawPayment['method'] ?? '') === 'cheque' && (float) ($rawPayment['amount'] ?? 0) > 0) {
                        Cheque::create([
                            'tenant_id' => $user->tenant_id,
                            'branch_id' => $branchId,
                            'direction' => 'received',
                            'cheque_no' => trim((string) ($rawPayment['cheque_no'] ?? $rawPayment['reference'] ?? 'CHQ-'.$sale->id)),
                            'bank_name' => trim((string) ($rawPayment['bank_name'] ?? 'Bank')),
                            'cheque_date' => ! empty($rawPayment['cheque_date']) ? $rawPayment['cheque_date'] : today()->toDateString(),
                            'amount' => round((float) $rawPayment['amount'], 2),
                            'status' => 'pending',
                            'customer_id' => $customer?->id,
                            'sale_id' => $sale->id,
                            'user_id' => $user->id,
                            'notes' => "POS Invoice {$sale->invoice_no}",
                        ]);
                    }
                }
            }

            if ($sale->restaurant_table_id) {
                RestaurantTable::whereKey($sale->restaurant_table_id)->update(['status' => 'available', 'open_order' => null]);
            }

            if (! empty($payload['pc_build_quote_id']) && Schema::hasTable('pc_build_quotes')) {
                PcBuildQuote::whereKey((int) $payload['pc_build_quote_id'])
                    ->update(['status' => 'converted', 'converted_sale_id' => $sale->id]);
            }

            if (! empty($payload['repair_job_id']) && Schema::hasTable('repair_jobs')) {
                $repairJob = RepairJob::whereKey((int) $payload['repair_job_id'])->first();
                if ($repairJob !== null) {
                    $repairJob->update([
                        'status' => 'collected',
                        'sale_id' => $sale->id,
                        'completed_at' => $repairJob->completed_at ?? now(),
                    ]);
                }
            }

            if (! empty($payload['vehicle_rental_id']) && Schema::hasTable('vehicle_rentals')) {
                $rental = VehicleRental::with('vehicle')->whereKey((int) $payload['vehicle_rental_id'])->first();
                if ($rental !== null) {
                    $rental->update([
                        'sale_id' => $sale->id,
                        'status' => 'returned',
                        'actual_return_date' => $rental->actual_return_date ?? now()->toDateString(),
                    ]);
                    if ($rental->vehicle && $rental->vehicle->status === 'rented') {
                        $rental->vehicle->update(['status' => 'available']);
                    }
                }
            }

            if (! empty($payload['gym_member_id']) && Schema::hasTable('gym_members')) {
                $gymMember = GymMember::whereKey((int) $payload['gym_member_id'])->first();
                if ($gymMember !== null) {
                    $baseDate = ($gymMember->membership_expiry && $gymMember->membership_expiry->gte(today()))
                        ? $gymMember->membership_expiry
                        : today();
                    $newExpiry = $baseDate->copy()->addDays(max(1, (int) $gymMember->plan_days ?: 30));
                    $gymMember->update([
                        'status' => 'active',
                        'membership_expiry' => $newExpiry->toDateString(),
                        'next_payment_due' => $newExpiry->toDateString(),
                    ]);
                }
            }

            if (! empty($payload['clinic_appointment_id']) && Schema::hasTable('clinic_appointments')) {
                ClinicAppointment::whereKey((int) $payload['clinic_appointment_id'])
                    ->update(['payment_status' => 'paid', 'sale_id' => $sale->id]);
            }

            if (! empty($payload['salon_appointment_id']) && Schema::hasTable('salon_appointments')) {
                SalonAppointment::whereKey((int) $payload['salon_appointment_id'])
                    ->update(['payment_status' => 'paid', 'status' => 'completed', 'sale_id' => $sale->id]);
            }

            SaleCompleted::dispatch($sale->load('items', 'payments'));

            if ($hasControlled) {
                $this->controlledAudit->recordForSale($sale, $prescription, $user);
            }

            $totalDiscount = round((float) $sale->discount + (float) $sale->items->sum('discount'), 2);
            if ($totalDiscount > 0.01) {
                AuditLogger::record(
                    'sale.discount_granted',
                    "Discount of {$totalDiscount} granted on {$sale->invoice_no} (Total: {$sale->total})",
                    ['invoice_no' => $sale->invoice_no, 'discount' => $totalDiscount, 'sale_total' => (float) $sale->total],
                    'warn',
                    'sale',
                    $sale->id,
                    $user,
                );
            }

            return $sale;
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function resolvePrescription(
        Tenant $tenant,
        User $user,
        int $branchId,
        ?Customer $customer,
        array $payload,
        bool $needsPrescription,
        bool $hasControlled,
        bool $offline,
    ): ?Prescription {
        if (! empty($payload['prescription_id'])) {
            return Prescription::findOrFail($payload['prescription_id']);
        }

        $rxData = $payload['prescription'] ?? null;

        if ($tenant->hasFeature('pharmacy') && ! $offline && $hasControlled) {
            $hasDoctor = ! empty($rxData['doctor_id']) || ! empty($rxData['doctor_name_manual']);
            $hasSlmc = ! empty($rxData['slmc_no']) || (! empty($rxData['doctor_id']) && filled(Doctor::whereKey($rxData['doctor_id'])->value('slmc_reg_no')));

            if ($customer === null || ! $hasDoctor || ! $hasSlmc) {
                throw ValidationException::withMessages([
                    'prescription' => __('Controlled drug dispensing requires Patient details, Doctor name, and SLMC Registration No.'),
                ]);
            }
        } elseif ($tenant->hasFeature('pharmacy') && ! $offline && $needsPrescription && $rxData === null && $customer === null) {
            throw ValidationException::withMessages([
                'prescription' => __('Prescription (Rx) medicines require Patient & Doctor details.'),
            ]);
        }

        if ($rxData === null) {
            return null;
        }

        $doctor = ! empty($rxData['doctor_id']) ? Doctor::find($rxData['doctor_id']) : null;

        return Prescription::create([
            'tenant_id' => $user->tenant_id,
            'branch_id' => $branchId,
            'patient_id' => $customer?->id,
            'doctor_id' => $doctor?->id,
            'doctor_name_manual' => $rxData['doctor_name_manual'] ?? $doctor?->name,
            'slmc_no' => $rxData['slmc_no'] ?? $doctor?->slmc_reg_no,
            'image_path' => $rxData['image_path'] ?? null,
            'notes' => $rxData['notes'] ?? null,
            'dispensed_by' => $user->id,
        ]);
    }

    /**
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>
     */
    private function buildLine(Tenant $tenant, Product $product, array $item, int $branchId, bool $offline): array
    {
        $quantity = (float) $item['quantity'];
        $usePharmacyBatch = $tenant->hasFeature('pharmacy') && $product->track_stock && $product->type === 'batch';

        if ($usePharmacyBatch) {
            $soldUnitType = $item['sold_unit_type'] ?? 'unit';
            if ($soldUnitType === 'unit' && ! $product->allow_loose_selling) {
                throw ValidationException::withMessages([
                    'items' => __('Loose unit selling is disabled for :product.', ['product' => $product->translated('name')]),
                ]);
            }

            $unitFactor = (float) $this->unitConverter->factorFor($product, $soldUnitType);
            $baseQuantity = $this->unitConverter->toBaseUnits($product, $soldUnitType, $quantity);
            $requestedBatchId = isset($item['product_batch_id']) ? (int) $item['product_batch_id'] : null;

            $allocationResult = $this->fefoBatches->allocateForSale($product, $branchId, $baseQuantity, $requestedBatchId, $offline);
            $primaryBatch = $allocationResult['primary_batch'];

            $listPrice = $this->unitConverter->unitPriceFor($product, $primaryBatch, $soldUnitType);
            $unitPrice = isset($item['price']) ? max(0, (float) $item['price']) : $listPrice;
            $discount = max(0, (float) ($item['discount'] ?? 0));
            $lineTotal = round(max(0, $unitPrice * $quantity - $discount), 2);

            $unitLabel = match ($soldUnitType) {
                'box' => 'box',
                'card' => 'card',
                default => $product->base_unit_name ?: $product->base_unit,
            };

            return [
                'product_id' => $product->id,
                'product_variant_id' => null,
                'product_batch_id' => $primaryBatch->id,
                'name' => $product->name,
                'unit_name' => $unitLabel,
                'sold_unit_type' => $soldUnitType,
                'unit_factor' => $unitFactor,
                'quantity' => $quantity,
                'sold_qty' => $quantity,
                'deducted_base_qty' => $baseQuantity,
                'unit_price' => $unitPrice,
                'cost_price' => round($allocationResult['effective_cost_per_base'] * $unitFactor, 2),
                'discount' => $discount,
                'line_total' => $lineTotal,
                'allocations' => $allocationResult['allocations'],
                'dosage_instruction_json' => $item['dosage_instruction_json'] ?? null,
                'note' => $item['note'] ?? null,
                'is_taxable' => $product->is_taxable,
            ];
        }

        $unit = isset($item['unit_id']) ? $product->units->firstWhere('id', $item['unit_id']) : null;
        $variant = isset($item['variant_id']) ? $product->variants->firstWhere('id', $item['variant_id']) : null;

        if ($product->type === 'variant' && $variant === null) {
            throw ValidationException::withMessages(['items' => __('Select a size / colour for :product.', ['product' => $product->translated('name')])]);
        }

        $listPrice = (float) ($unit?->sell_price ?? ($variant && (float) $variant->sell_price > 0 ? $variant->sell_price : $product->sell_price));
        $unitPrice = isset($item['price']) ? max(0, (float) $item['price']) : $listPrice;
        $unitFactor = (float) ($unit?->factor ?? 1);
        $baseQuantity = round($quantity * $unitFactor, 3);
        $discount = max(0, (float) ($item['discount'] ?? 0));
        $lineTotal = round(max(0, $unitPrice * $quantity - $discount), 2);

        $allocations = $this->allocatorFor($product)->allocate($product, [
            'variant_id' => $variant?->id,
            'serials' => $item['serials'] ?? null,
        ], $baseQuantity, $branchId, $offline);

        $name = $product->name;

        $customName = trim((string) ($item['custom_name'] ?? ''));
        if ($customName !== '') {
            $name = ['en' => $customName, 'si' => $customName, 'ta' => $customName];
        } elseif ($variant !== null) {
            $name = array_map(fn ($value) => $value.' ('.$variant->label().')', $name);
        }

        return [
            'product_id' => $product->id,
            'product_variant_id' => $variant?->id,
            'product_batch_id' => null,
            'name' => $name,
            'unit_name' => $unit?->name ?? $product->base_unit,
            'sold_unit_type' => $item['sold_unit_type'] ?? null,
            'unit_factor' => $unitFactor,
            'quantity' => $quantity,
            'sold_qty' => $quantity,
            'deducted_base_qty' => $baseQuantity,
            'unit_price' => $unitPrice,
            'cost_price' => round((float) ($variant && (float) $variant->cost_price > 0 ? $variant->cost_price : $product->cost_price) * $unitFactor, 2),
            'discount' => $discount,
            'line_total' => $lineTotal,
            'allocations' => $allocations ?: null,
            'dosage_instruction_json' => $item['dosage_instruction_json'] ?? null,
            'note' => $item['note'] ?? null,
            'is_taxable' => $product->is_taxable,
        ];
    }

    private function allocatorFor(Product $product): StockAllocator
    {
        return match ($product->type) {
            'batch' => app(BatchFefoAllocator::class),
            'serial' => app(SerialAllocator::class),
            'recipe' => app(RecipeAllocator::class),
            'service' => new class implements StockAllocator
            {
                public function allocate(Product $product, array $line, float $baseQuantity, int $branchId, bool $allowShortage): array
                {
                    return [];
                }
            },
            default => app(StandardAllocator::class),
        };
    }

    /**
     * @param  list<array{method: string, amount: float|int|string, reference?: string|null}>  $payments
     * @return array{0: list<array{method: string, amount: float, reference: string|null}>, 1: float, 2: float}
     */
    private function resolvePayments(array $payments, float $total, ?Customer $customer, bool $offline): array
    {
        $tendered = round(array_sum(array_map(fn ($p) => (float) $p['amount'], $payments)), 2);

        if ($tendered + 0.001 < $total) {
            throw ValidationException::withMessages(['payments' => __('Payment is less than the bill total.')]);
        }

        $nonCash = array_sum(array_map(fn ($p) => $p['method'] === 'cash' ? 0 : (float) $p['amount'], $payments));

        if ($nonCash - 0.001 > $total) {
            throw ValidationException::withMessages(['payments' => __('Card / credit payments cannot exceed the bill total.')]);
        }

        $credit = array_sum(array_map(fn ($p) => $p['method'] === 'credit' ? (float) $p['amount'] : 0, $payments));

        if ($credit > 0) {
            if ($customer === null) {
                throw ValidationException::withMessages(['payments' => __('Select a customer for credit sales.')]);
            }

            $limit = (float) $customer->credit_limit;

            if (! $offline && $limit > 0 && (float) $customer->balance + $credit > $limit) {
                throw ValidationException::withMessages(['payments' => __('Credit limit exceeded for :customer.', ['customer' => $customer->name])]);
            }
        }

        $change = round($tendered - $total, 2);
        $remainingChange = $change;
        $normalised = [];

        foreach ($payments as $payment) {
            $amount = (float) $payment['amount'];

            if ($payment['method'] === 'cash' && $remainingChange > 0) {
                $deduct = min($amount, $remainingChange);
                $amount -= $deduct;
                $remainingChange -= $deduct;
            }

            if ($amount > 0) {
                $normalised[] = ['method' => $payment['method'], 'amount' => round($amount, 2), 'reference' => $payment['reference'] ?? null];
            }
        }

        return [$normalised, $tendered, $change];
    }

    /**
     * Cashiers cannot grant > 5% total discount (line + bill) without a valid Manager / Owner PIN.
     *
     * @param  list<array<string, mixed>>  $lines
     */
    private function enforceDiscountLimit(User $user, array $lines, float $billDiscount, ?string $pin, bool $offline): void
    {
        if ($offline || $user->isManager()) {
            return;
        }

        $gross = 0.0;
        $lineDiscounts = 0.0;
        foreach ($lines as $line) {
            $lineDiscounts += (float) ($line['discount'] ?? 0);
            $gross += ((float) $line['unit_price'] * (float) $line['quantity']);
        }

        $totalDiscount = round($billDiscount + $lineDiscounts, 2);
        if ($totalDiscount <= 0.01 || $gross <= 0) {
            return;
        }

        $maxAllowed = round($gross * 0.05, 2);
        if ($totalDiscount <= $maxAllowed + 0.01) {
            return;
        }

        $approved = filled($pin) && User::query()
            ->where('tenant_id', $user->tenant_id)
            ->role(['owner', 'manager'])
            ->get()
            ->contains(fn (User $manager) => $manager->pinMatches((string) $pin));

        if (! $approved) {
            throw ValidationException::withMessages([
                'discount_pin' => __('Discounts above 5% require a valid Manager PIN.'),
            ]);
        }
    }

    private function resolveCustomItemProduct(Tenant $tenant): Product
    {
        return Product::withoutGlobalScopes()->firstOrCreate(
            ['tenant_id' => $tenant->id, 'sku' => 'MISC-ITEM'],
            [
                'name' => [
                    'en' => 'Custom / Quick Item',
                    'si' => 'වෙනත් අයිතමය',
                    'ta' => 'தனிப்பயன் பொருள்',
                ],
                'type' => 'service',
                'base_unit' => 'pcs',
                'cost_price' => 0,
                'sell_price' => 0,
                'track_stock' => false,
                'is_taxable' => true,
                'is_active' => false,
            ]
        );
    }

    private function nextInvoiceNumber(User $user): string
    {
        $code = $user->branch?->code ?? 'POS';
        $prefix = $code.'-'.now()->format('ymd').'-';
        $countToday = Sale::where('branch_id', $user->branch_id)->where('invoice_no', 'like', $prefix.'%')->count();

        return $prefix.str_pad((string) ($countToday + 1), 4, '0', STR_PAD_LEFT);
    }
}
