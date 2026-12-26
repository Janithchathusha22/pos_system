<?php

namespace App\Http\Controllers;

use App\Models\ClinicAppointment;
use App\Models\ClinicConsultation;
use App\Models\Customer;
use App\Models\DoctorSession;
use App\Models\Expense;
use App\Models\GymAttendance;
use App\Models\GymMember;
use App\Models\PcBuildQuote;
use App\Models\Prescription;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\RepairJob;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SalonAppointment;
use App\Models\SalonStylist;
use App\Models\StockBatch;
use App\Models\StockLevel;
use App\Models\Vehicle;
use App\Models\VehicleRental;
use App\Models\WarrantyClaim;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $branchId = $user->branch_id;
        $isPharmacy = $user->tenant->hasFeature('pharmacy');
        $isComputer = $user->tenant->hasFeature('computer');
        $isOwner = $user->hasRole('owner');
        $completed = fn () => Sale::where('branch_id', $branchId)->where('status', 'completed');

        $todaySales = $completed()->whereDate('created_at', today());
        $todayIds = (clone $todaySales)->select('id');

        $revenue = (float) (clone $todaySales)->sum('total');
        $cost = (float) SaleItem::whereIn('sale_id', $todayIds)->selectRaw('sum(cost_price * quantity) as cost')->value('cost');
        $grossProfit = round($revenue - (float) (clone $todaySales)->sum('vat') - (float) (clone $todaySales)->sum('sscl') - $cost, 2);
        $todayExpenses = Schema::hasTable('expenses')
            ? round((float) Expense::where('branch_id', $branchId)->whereDate('expense_date', today())->sum('amount'), 2)
            : 0.0;
        $netProfit = round($grossProfit - $todayExpenses, 2);

        $last7 = collect(range(6, 0))->map(function (int $daysAgo) use ($completed) {
            $day = Carbon::today()->subDays($daysAgo);

            return ['date' => $day->format('D'), 'total' => round((float) $completed()->whereDate('created_at', $day)->sum('total'), 2)];
        });

        $topProducts = SaleItem::whereIn('sale_id', $completed()->where('created_at', '>=', now()->subDays(30))->select('id'))
            ->selectRaw('product_id, sum(quantity) as qty, sum(line_total) as revenue')
            ->groupBy('product_id')
            ->orderByDesc('revenue')
            ->limit(5)
            ->get()
            ->map(fn ($row) => [
                'name' => Product::translate(Product::find($row->product_id)?->name),
                'qty' => round((float) $row->qty, 2),
                'revenue' => round((float) $row->revenue, 2),
            ]);

        $lowStock = $isPharmacy
            ? Product::query()
                ->where('track_stock', true)
                ->where('is_active', true)
                ->withSum(['productBatches as valid_stock' => fn ($q) => $q->where('branch_id', $branchId)->fefo()], 'qty_in_base_units')
                ->get(['id', 'name', 'brand_name', 'strength', 'reorder_level', 'base_unit', 'base_unit_name'])
                ->filter(fn (Product $p) => (float) ($p->valid_stock ?? 0) <= (float) $p->reorder_level)
                ->sortBy(fn (Product $p) => (float) ($p->valid_stock ?? 0))
                ->take(8)
                ->values()
                ->map(fn (Product $p) => [
                    'name' => trim(($p->brand_name ?: $p->translated('name')).' '.($p->strength ?? '')),
                    'quantity' => (float) ($p->valid_stock ?? 0),
                    'reorder_level' => (float) $p->reorder_level,
                    'unit' => $p->base_unit_name ?: $p->base_unit,
                ])
            : StockLevel::query()
                ->join('products', 'products.id', '=', 'stock_levels.product_id')
                ->where('stock_levels.branch_id', $branchId)
                ->where('products.tenant_id', $user->tenant_id)
                ->where('products.track_stock', true)
                ->whereColumn('stock_levels.quantity', '<=', 'products.reorder_level')
                ->limit(8)
                ->get(['products.name', 'stock_levels.quantity', 'products.reorder_level', 'products.base_unit'])
                ->map(fn ($row) => [
                    'name' => Product::translate(json_decode($row->getRawOriginal('name'), true)),
                    'quantity' => (float) $row->quantity,
                    'reorder_level' => (float) $row->reorder_level,
                    'unit' => $row->base_unit,
                ]);

        $expiryTabs = null;
        $expiringValue = 0.0;

        if ($isPharmacy) {
            $mapBatch = fn (ProductBatch $b) => [
                'id' => $b->id,
                'name' => $b->product?->brand_name ?: $b->product?->translated('name'),
                'strength' => $b->product?->strength,
                'batch_no' => $b->batch_no,
                'expiry_date' => $b->expiry_date?->toDateString(),
                'days' => $b->expiry_date ? (int) today()->diffInDays($b->expiry_date, false) : null,
                'quantity' => (float) $b->qty_in_base_units,
                'unit' => $b->product?->base_unit_name ?: 'unit',
                'cost_value' => round((float) $b->qty_in_base_units * $b->costPerBaseUnit($b->product), 2),
            ];

            $expired = ProductBatch::with('product')
                ->where('branch_id', $branchId)
                ->expired()
                ->limit(12)
                ->get()
                ->map($mapBatch);

            $within30 = ProductBatch::with('product')
                ->where('branch_id', $branchId)
                ->expiringWithin(30, 0)
                ->limit(12)
                ->get()
                ->map($mapBatch);

            $within90 = ProductBatch::with('product')
                ->where('branch_id', $branchId)
                ->expiringWithin(90, 30)
                ->limit(12)
                ->get()
                ->map($mapBatch);

            $expiringValue = round($expired->sum('cost_value') + $within30->sum('cost_value'), 2);
            $expiryTabs = [
                'expired' => $expired,
                'within_30' => $within30,
                'within_90' => $within90,
            ];
        }

        $expiring = ! $isPharmacy && $user->tenant->hasFeature('batches')
            ? StockBatch::with('product')
                ->where('branch_id', $branchId)
                ->where('quantity', '>', 0)
                ->whereNotNull('expiry_date')
                ->whereDate('expiry_date', '<=', today()->addDays(90))
                ->orderBy('expiry_date')
                ->limit(10)
                ->get()
                ->map(fn (StockBatch $batch) => [
                    'name' => $batch->product?->translated('name'),
                    'batch_no' => $batch->batch_no,
                    'expiry_date' => $batch->expiry_date->toDateString(),
                    'days' => (int) today()->diffInDays($batch->expiry_date, false),
                    'quantity' => (float) $batch->quantity,
                ])
            : [];

        $computerOps = null;
        if ($isComputer && Schema::hasTable('repair_jobs') && Schema::hasTable('warranty_claims') && Schema::hasTable('pc_build_quotes')) {
            $computerOps = [
                'active_repairs' => RepairJob::where('branch_id', $branchId)->whereIn('status', ['received', 'diagnosing', 'waiting_parts'])->count(),
                'ready_repairs' => RepairJob::where('branch_id', $branchId)->where('status', 'ready')->count(),
                'open_rmas' => WarrantyClaim::where('branch_id', $branchId)->whereIn('status', ['received', 'sent_to_supplier'])->count(),
                'active_quotes' => PcBuildQuote::where('branch_id', $branchId)->whereIn('status', ['draft', 'sent'])->count(),
                'recent_repairs' => RepairJob::where('branch_id', $branchId)
                    ->whereNotIn('status', ['collected', 'cancelled'])
                    ->latest()
                    ->limit(5)
                    ->get(['id', 'job_no', 'customer_name', 'device_brand_model', 'status', 'final_cost']),
                'recent_quotes' => PcBuildQuote::where('branch_id', $branchId)
                    ->latest()
                    ->limit(4)
                    ->get(['id', 'quote_no', 'build_title', 'customer_name', 'total', 'estimated_wattage', 'status']),
            ];
        }

        $vehicleOps = null;
        if ($user->tenant->hasFeature('vehicle_rental') && Schema::hasTable('vehicles') && Schema::hasTable('vehicle_rentals')) {
            $today = today();
            $in30 = today()->addDays(30);
            $fleet = Vehicle::where('branch_id', $branchId);
            $activeRentals = VehicleRental::with('vehicle:id,registration_no,make_model')
                ->where('branch_id', $branchId)
                ->whereIn('status', ['active', 'reserved'])
                ->orderBy('expected_return_date')
                ->limit(6)
                ->get()
                ->map(fn (VehicleRental $r) => [
                    'id' => $r->id,
                    'rental_no' => $r->rental_no,
                    'customer_name' => $r->customer_name,
                    'vehicle_label' => trim(($r->vehicle?->registration_no ?? '').' '.($r->vehicle?->make_model ?? '')),
                    'expected_return_date' => $r->expected_return_date?->toDateString(),
                    'days_remaining' => $r->expected_return_date ? (int) $today->diffInDays($r->expected_return_date, false) : 0,
                    'balance_due' => max(0, round((float) $r->total_amount - (float) $r->advance_paid, 2)),
                ]);

            $vehicleOps = [
                'total_fleet' => (clone $fleet)->count(),
                'available' => (clone $fleet)->where('status', 'available')->count(),
                'rented' => (clone $fleet)->where('status', 'rented')->count(),
                'overdue_rentals' => VehicleRental::where('branch_id', $branchId)
                    ->whereIn('status', ['active', 'reserved'])
                    ->whereDate('expected_return_date', '<', $today)
                    ->count(),
                'expiring_docs' => (clone $fleet)
                    ->where(fn ($q) => $q->whereDate('insurance_expiry', '<=', $in30)->orWhereDate('revenue_license_expiry', '<=', $in30))
                    ->count(),
                'active_rentals' => $activeRentals,
            ];
        }

        $gymOps = null;
        if ($user->tenant->hasFeature('gym') && Schema::hasTable('gym_members')) {
            $today = today();
            $in7 = today()->addDays(7);
            $members = GymMember::where('branch_id', $branchId);
            $paymentAlerts = (clone $members)
                ->where('status', '!=', 'frozen')
                ->whereDate('membership_expiry', '<=', $in7)
                ->orderBy('membership_expiry')
                ->limit(6)
                ->get(['id', 'member_code', 'full_name', 'phone', 'plan_name', 'plan_fee', 'membership_expiry'])
                ->map(fn (GymMember $m) => [
                    'id' => $m->id,
                    'member_code' => $m->member_code,
                    'full_name' => $m->full_name,
                    'phone' => $m->phone,
                    'plan_name' => $m->plan_name,
                    'plan_fee' => (float) $m->plan_fee,
                    'membership_expiry' => $m->membership_expiry?->toDateString(),
                    'days_until_expiry' => $m->membership_expiry ? (int) $today->diffInDays($m->membership_expiry, false) : 0,
                ]);

            $gymOps = [
                'total_members' => (clone $members)->count(),
                'active_members' => (clone $members)->where('status', 'active')->whereDate('membership_expiry', '>=', $today)->count(),
                'overdue_members' => (clone $members)->where('status', '!=', 'frozen')->whereDate('membership_expiry', '<', $today)->count(),
                'due_soon_members' => (clone $members)->where('status', '!=', 'frozen')->whereBetween('membership_expiry', [$today, $in7])->count(),
                'checkins_today' => Schema::hasTable('gym_attendances')
                    ? GymAttendance::where('branch_id', $branchId)->whereDate('check_in_at', $today)->where('access_granted', true)->count()
                    : 0,
                'payment_alerts' => $paymentAlerts,
            ];
        }

        $clinicOps = null;
        if ($user->tenant->hasFeature('clinic') && Schema::hasTable('clinic_appointments')) {
            $today = today();
            $clinicOps = [
                'total_patients' => Customer::where('tenant_id', $user->tenant_id)->count(),
                'today_bookings' => ClinicAppointment::where('branch_id', $branchId)->whereDate('appointment_date', $today)->where('status', '!=', 'cancelled')->count(),
                'waiting_queue' => ClinicAppointment::where('branch_id', $branchId)->whereDate('appointment_date', $today)->whereIn('status', ['booked', 'checked_in'])->count(),
                'consultations_total' => Schema::hasTable('clinic_consultations')
                    ? ClinicConsultation::where('branch_id', $branchId)->count()
                    : 0,
                'active_sessions' => Schema::hasTable('doctor_sessions')
                    ? DoctorSession::where('branch_id', $branchId)->whereDate('session_date', '>=', $today)->whereIn('status', ['scheduled', 'in_progress'])->count()
                    : 0,
                'recent_consultations' => Schema::hasTable('clinic_consultations')
                    ? ClinicConsultation::with('doctor:id,name')
                        ->where('branch_id', $branchId)
                        ->latest('consulted_at')
                        ->limit(5)
                        ->get()
                        ->map(fn (ClinicConsultation $c) => [
                            'id' => $c->id,
                            'consultation_no' => $c->consultation_no,
                            'patient_code' => $c->patient_code,
                            'patient_name' => $c->patient_name,
                            'doctor_name' => $c->doctor?->name,
                            'diagnosis' => $c->diagnosis,
                            'consulted_at' => $c->consulted_at?->toIso8601String(),
                        ])
                    : [],
                'today_queue' => ClinicAppointment::with('doctor:id,name')
                    ->where('branch_id', $branchId)
                    ->whereDate('appointment_date', $today)
                    ->where('status', '!=', 'cancelled')
                    ->orderBy('token_no')
                    ->limit(6)
                    ->get()
                    ->map(fn (ClinicAppointment $a) => [
                        'id' => $a->id,
                        'token_no' => $a->token_no,
                        'patient_code' => $a->patient_code,
                        'patient_name' => $a->patient_name,
                        'doctor_name' => $a->doctor?->name,
                        'status' => $a->status,
                        'payment_status' => $a->payment_status,
                        'total_fee' => (float) $a->total_fee,
                    ]),
            ];
        }

        $salonOps = null;
        if ($user->tenant->hasFeature('salon') && Schema::hasTable('salon_appointments')) {
            $today = today();
            $salonOps = [
                'today_bookings' => SalonAppointment::where('branch_id', $branchId)->whereDate('appointment_date', $today)->where('status', '!=', 'cancelled')->count(),
                'in_chair' => SalonAppointment::where('branch_id', $branchId)->whereDate('appointment_date', $today)->where('status', 'in_chair')->count(),
                'completed_today' => SalonAppointment::where('branch_id', $branchId)->whereDate('appointment_date', $today)->where('status', 'completed')->count(),
                'active_stylists' => Schema::hasTable('salon_stylists')
                    ? SalonStylist::where('branch_id', $branchId)->where('is_active', true)->count()
                    : 0,
                'upcoming' => SalonAppointment::with('stylist:id,name')
                    ->where('branch_id', $branchId)
                    ->whereDate('appointment_date', '>=', $today)
                    ->whereNotIn('status', ['cancelled', 'completed'])
                    ->orderBy('appointment_date')
                    ->orderBy('start_time')
                    ->limit(6)
                    ->get()
                    ->map(fn (SalonAppointment $a) => [
                        'id' => $a->id,
                        'booking_no' => $a->booking_no,
                        'client_name' => $a->client_name,
                        'service_name' => $a->service_name,
                        'stylist_name' => $a->stylist?->name,
                        'appointment_date' => $a->appointment_date?->toDateString(),
                        'start_time' => $a->start_time,
                        'price' => (float) $a->price,
                        'status' => $a->status,
                    ]),
            ];
        }

        return Inertia::render('Dashboard', [
            'productCount' => Product::where('is_active', true)->count(),
            'stats' => [
                'revenue' => round($revenue, 2),
                'sales_count' => (clone $todaySales)->count(),
                'gross_profit' => $isOwner ? $grossProfit : null,
                'today_expenses' => $isOwner ? $todayExpenses : null,
                'net_profit' => $isOwner ? $netProfit : null,
                'tax' => round((float) (clone $todaySales)->sum('vat') + (float) (clone $todaySales)->sum('sscl'), 2),
                'expiring_value' => $expiringValue,
                'prescriptions_today' => $isPharmacy ? Prescription::where('branch_id', $branchId)->whereDate('created_at', today())->count() : 0,
            ],
            'last7' => $last7,
            'topProducts' => $topProducts,
            'lowStock' => $lowStock,
            'expiring' => $expiring,
            'expiryTabs' => $expiryTabs,
            'computerOps' => $computerOps,
            'vehicleOps' => $vehicleOps,
            'gymOps' => $gymOps,
            'clinicOps' => $clinicOps,
            'salonOps' => $salonOps,
            'recentSales' => Sale::where('branch_id', $branchId)->latest()->limit(6)->get(['id', 'invoice_no', 'total', 'status', 'created_at']),
        ]);
    }
}
