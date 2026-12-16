<?php

namespace App\Services;

use App\Models\Category;
use App\Models\ClinicAppointment;
use App\Models\ClinicConsultation;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\DoctorSession;
use App\Models\Expense;
use App\Models\GymAttendance;
use App\Models\GymIotDevice;
use App\Models\GymMember;
use App\Models\GymSchedule;
use App\Models\PcBuildQuote;
use App\Models\Product;
use App\Models\RepairJob;
use App\Models\RestaurantTable;
use App\Models\SalonAppointment;
use App\Models\SalonStylist;
use App\Models\SerialNumber;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleRental;
use App\Models\WarrantyClaim;
use App\Services\Inventory\StockService;
use App\Services\Pharmacy\PharmacyGrnService;
use App\Services\Pos\CheckoutService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Idempotent 1-click sample data generator for ANY registered tenant across all 9 industries.
 * Safely populates realistic Sri Lankan products, serials/batches, customers, suppliers,
 * sales, expenses, and industry-specific records (repairs, PC quotes, Rx, tables).
 */
class SampleDataSeederService
{
    public function __construct(
        private StockService $stock,
        private PharmacyGrnService $pharmacyGrn,
        private CheckoutService $checkout,
    ) {}

    /**
     * @return array{products: int, customers: int, suppliers: int, expenses: int, extras: int}
     */
    public function populateFor(User $owner): array
    {
        // Ensure all new migrations (computer shop, sale returns, expenses, audit_logs) exist
        Artisan::call('migrate', ['--force' => true]);

        return DB::transaction(function () use ($owner): array {
            $tenant = $owner->tenant;
            $industry = $tenant->industry ?? 'supermarket';
            $branchId = $owner->branch_id;
            $categories = Category::where('tenant_id', $tenant->id)->orderBy('sort_order')->pluck('id')->all();

            $stats = ['products' => 0, 'customers' => 0, 'suppliers' => 0, 'expenses' => 0, 'extras' => 0];

            if ($industry === 'computer') {
                $stats = $this->seedComputerShop($owner, $branchId, $categories);
            } elseif ($industry === 'pharmacy') {
                $stats = $this->seedPharmacy($owner, $branchId, $categories);
            } else {
                $stats = $this->seedGeneralIndustry($owner, $branchId, $industry, $categories);
            }

            AuditLogger::record(
                'sample_data.loaded',
                "Loaded sample {$industry} data ({$stats['products']} products, {$stats['expenses']} expenses)",
                ['industry' => $industry, ...$stats],
                'info',
                'tenant',
                $tenant->id,
                $owner,
            );

            return $stats;
        });
    }

    /**
     * @param  list<int>  $categories
     * @return array{products: int, customers: int, suppliers: int, expenses: int, extras: int}
     */
    private function seedComputerShop(User $owner, int $branchId, array $categories): array
    {
        $tenantId = $owner->tenant_id;
        $stats = ['products' => 0, 'customers' => 0, 'suppliers' => 0, 'expenses' => 0, 'extras' => 0];

        $nanotek = Supplier::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'Nanotek Distribution'],
            ['company_name' => 'Nanotek Computer Solutions (Pvt) Ltd', 'phone' => '0117 555 888', 'email' => 'b2b@nanotek.lk', 'credit_days' => 30]
        );
        if ($nanotek->wasRecentlyCreated) {
            $stats['suppliers']++;
        }

        $epsi = Supplier::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'EPSI Computers (ASUS SL)'],
            ['company_name' => 'EPSI Computers (Pvt) Ltd', 'phone' => '0112 580 580', 'email' => 'rma@epsi.lk', 'credit_days' => 30]
        );
        if ($epsi->wasRecentlyCreated) {
            $stats['suppliers']++;
        }

        $kasun = Customer::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'Kasun Bandara'],
            ['phone' => '0772345678', 'credit_limit' => 150000]
        );
        $tharindu = Customer::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'Tharindu Silva'],
            ['phone' => '0719876543', 'credit_limit' => 50000]
        );
        $dinesh = Customer::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'Dinesh Wijesinghe'],
            ['phone' => '0765544332', 'credit_limit' => 75000]
        );
        foreach ([$kasun, $tharindu, $dinesh] as $c) {
            if ($c->wasRecentlyCreated) {
                $stats['customers']++;
            }
        }

        $bTag = 'B'.$branchId;
        $catalog = [
            [
                'sku' => 'CPU-R5-7600X', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 68000, 'price' => 78500, 'wholesale' => 74000,
                'name' => ['en' => 'AMD Ryzen 5 7600X 6-Core Processor', 'si' => 'AMD Ryzen 5 7600X ප්‍රොසෙසරය', 'ta' => 'AMD Ryzen 5 7600X செயலி'],
                'meta' => ['pc_slot' => 'cpu', 'socket' => 'AM5', 'wattage' => 105],
                'serials' => ["RYZ7600X-{$bTag}-001", "RYZ7600X-{$bTag}-002", "RYZ7600X-{$bTag}-003"],
            ],
            [
                'sku' => 'CPU-I5-14400F', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 62500, 'price' => 72000, 'wholesale' => 68500,
                'name' => ['en' => 'Intel Core i5-14400F 10-Core Processor', 'si' => 'Intel Core i5-14400F ප්‍රොසෙසරය', 'ta' => 'Intel Core i5-14400F செயலி'],
                'meta' => ['pc_slot' => 'cpu', 'socket' => 'LGA1700', 'wattage' => 65],
                'serials' => ["I514400F-{$bTag}-001", "I514400F-{$bTag}-002"],
            ],
            [
                'sku' => 'MB-MSI-B650', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 59000, 'price' => 68500, 'wholesale' => 65000,
                'name' => ['en' => 'MSI B650 Gaming Plus WiFi Motherboard', 'si' => 'MSI B650 Gaming මවුපුවරුව', 'ta' => 'MSI B650 Gaming மதர்போர்டு'],
                'meta' => ['pc_slot' => 'motherboard', 'socket' => 'AM5', 'ram_type' => 'DDR5', 'wattage' => 45],
                'serials' => ["MSIB650-{$bTag}-001", "MSIB650-{$bTag}-002"],
            ],
            [
                'sku' => 'RAM-COR-16D5', 'cat' => 1, 'type' => 'serial', 'warranty' => 60, 'cost' => 18000, 'price' => 21500, 'wholesale' => 20000,
                'name' => ['en' => 'Corsair Vengeance 16GB DDR5 5200MHz', 'si' => 'Corsair 16GB DDR5 රැම්', 'ta' => 'Corsair 16GB DDR5 ரேம்'],
                'meta' => ['pc_slot' => 'ram', 'ram_type' => 'DDR5', 'wattage' => 10],
                'serials' => ["COR16D5-{$bTag}-001", "COR16D5-{$bTag}-002", "COR16D5-{$bTag}-003", "COR16D5-{$bTag}-004"],
            ],
            [
                'sku' => 'GPU-ASUS-4060', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 104000, 'price' => 118500, 'wholesale' => 113000,
                'name' => ['en' => 'ASUS Dual GeForce RTX 4060 OC 8GB', 'si' => 'ASUS RTX 4060 8GB ග්‍රැෆික් කාඩ්පත', 'ta' => 'ASUS RTX 4060 8GB கிராபிக்ஸ் அட்டை'],
                'meta' => ['pc_slot' => 'gpu', 'wattage' => 115],
                'serials' => ["RTX4060-{$bTag}-001", "RTX4060-{$bTag}-002", "RTX4060-{$bTag}-003"],
            ],
            [
                'sku' => 'SSD-KNG-NV2-1T', 'cat' => 1, 'type' => 'serial', 'warranty' => 36, 'cost' => 20500, 'price' => 24500, 'wholesale' => 23000,
                'name' => ['en' => 'Kingston NV2 1TB PCIe 4.0 NVMe SSD', 'si' => 'Kingston 1TB NVMe SSD', 'ta' => 'Kingston 1TB NVMe SSD'],
                'meta' => ['pc_slot' => 'storage', 'wattage' => 8],
                'serials' => ["KNGNV2-{$bTag}-001", "KNGNV2-{$bTag}-002"],
            ],
            [
                'sku' => 'PSU-COR-CX650', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 19500, 'price' => 24000, 'wholesale' => 22500,
                'name' => ['en' => 'Corsair CX650 650W 80+ Bronze PSU', 'si' => 'Corsair 650W බල සැපයුම', 'ta' => 'Corsair 650W பவர் சப்ளை'],
                'meta' => ['pc_slot' => 'psu', 'wattage' => 650],
                'serials' => ["CX650-{$bTag}-001", "CX650-{$bTag}-002"],
            ],
            [
                'sku' => 'CASE-LL-205M', 'cat' => 2, 'type' => 'standard', 'warranty' => 12, 'cost' => 23500, 'price' => 28500, 'stock' => 8,
                'name' => ['en' => 'Lian Li Lancool 205 Mesh C Casing', 'si' => 'Lian Li 205 Mesh කේසිං', 'ta' => 'Lian Li 205 Mesh கேசிங்'],
                'meta' => ['pc_slot' => 'casing', 'wattage' => 10],
            ],
            [
                'sku' => 'COOL-DC-AK400', 'cat' => 2, 'type' => 'standard', 'warranty' => 12, 'cost' => 11500, 'price' => 14500, 'stock' => 12,
                'name' => ['en' => 'DeepCool AK400 Digital CPU Cooler', 'si' => 'DeepCool AK400 CPU කූලරය', 'ta' => 'DeepCool AK400 CPU கூலர்'],
                'meta' => ['pc_slot' => 'cooler', 'wattage' => 8],
            ],
            [
                'sku' => 'MON-ASUS-VG249', 'cat' => 3, 'type' => 'serial', 'warranty' => 36, 'cost' => 48500, 'price' => 56500, 'wholesale' => 53500,
                'name' => ['en' => 'ASUS TUF VG249Q3A 24" 180Hz IPS Monitor', 'si' => 'ASUS TUF 24" 180Hz මොනිටරය', 'ta' => 'ASUS TUF 24" 180Hz மானிட்டர்'],
                'meta' => ['pc_slot' => 'monitor', 'wattage' => 22],
                'serials' => ["VG249-{$bTag}-001", "VG249-{$bTag}-002"],
            ],
            [
                'sku' => 'PER-LOGI-G102', 'cat' => 2, 'type' => 'standard', 'warranty' => 24, 'cost' => 5400, 'price' => 7200, 'stock' => 20, 'wholesale' => 6500,
                'name' => ['en' => 'Logitech G102 Lightsync Gaming Mouse', 'si' => 'Logitech G102 ගේමින් මවුසය', 'ta' => 'Logitech G102 கேமிங் மவுஸ்'],
                'meta' => ['pc_slot' => 'peripheral', 'wattage' => 2],
            ],
            [
                'sku' => 'SRV-TECH-LABOUR', 'cat' => 4, 'type' => 'service', 'warranty' => 0, 'cost' => 0, 'price' => 3500,
                'name' => ['en' => 'PC Assembly & Technical Service Labour', 'si' => 'පරිගණක එකලස් කිරීම සහ තාක්ෂණික සේවාව', 'ta' => 'கணினி அசெம்பிளி & தொழில்நுட்ப சேவை'],
                'meta' => [],
            ],
        ];

        $bySku = [];
        foreach ($catalog as $idx => $row) {
            $existing = Product::where('tenant_id', $tenantId)->where('sku', $row['sku'])->first();
            if ($existing) {
                $bySku[$row['sku']] = $existing;
                continue;
            }

            $product = Product::create([
                'category_id' => $categories[$row['cat'] ?? 0] ?? ($categories[0] ?? null),
                'name' => $row['name'],
                'sku' => $row['sku'],
                'barcode' => '479'.$tenantId.str_pad((string) ($idx + 1), 6, '0', STR_PAD_LEFT),
                'type' => $row['type'],
                'base_unit' => 'pcs',
                'cost_price' => $row['cost'],
                'sell_price' => $row['price'],
                'wholesale_price' => $row['wholesale'] ?? null,
                'track_stock' => $row['type'] !== 'service',
                'reorder_level' => $row['type'] === 'serial' ? 2 : 5,
                'warranty_months' => $row['warranty'],
                'meta' => $row['meta'],
            ]);

            if ($row['type'] === 'serial') {
                $this->stock->receiveGrn([
                    'branch_id' => $branchId,
                    'supplier_id' => $nanotek->id,
                    'paid_amount' => 50000,
                    'items' => [[
                        'product_id' => $product->id,
                        'quantity' => 0,
                        'cost_price' => $row['cost'],
                        'serials' => $row['serials'],
                    ]],
                ], $owner);
            } elseif ($row['type'] === 'standard') {
                $this->stock->adjust($branchId, $product, null, $row['stock'], 'ADJUST', ['note' => 'Sample opening stock']);
            }

            $bySku[$row['sku']] = $product;
            $stats['products']++;
        }

        // Seed 1 serial sale if none exists yet on this tenant
        $gpu = $bySku['GPU-ASUS-4060'] ?? null;
        $cpu = $bySku['CPU-R5-7600X'] ?? null;
        $firstGpuSerial = "RTX4060-{$bTag}-001";
        $firstCpuSerial = "RYZ7600X-{$bTag}-001";
        $sale = null;

        if ($gpu && $cpu && SerialNumber::where('branch_id', $branchId)->where('serial', $firstGpuSerial)->where('status', 'in_stock')->exists()) {
            $sale = $this->checkout->checkout($owner, [
                'idempotency_key' => (string) Str::uuid(),
                'customer_id' => $kasun->id,
                'order_type' => 'retail',
                'locale' => 'en',
                'items' => [
                    ['product_id' => $gpu->id, 'quantity' => 1, 'serials' => [$firstGpuSerial]],
                    ['product_id' => $cpu->id, 'quantity' => 1, 'serials' => [$firstCpuSerial]],
                ],
                'payments' => [['method' => 'card', 'amount' => $gpu->sell_price + $cpu->sell_price]],
            ]);
            $stats['extras']++;
        }

        // Seed PC Build Quote if none
        if (Schema::hasTable('pc_build_quotes') && PcBuildQuote::where('tenant_id', $tenantId)->count() === 0 && isset($bySku['CPU-R5-7600X'], $bySku['MB-MSI-B650'])) {
            $quoteParts = [
                ['slot' => 'cpu', 'sku' => 'CPU-R5-7600X', 'qty' => 1],
                ['slot' => 'motherboard', 'sku' => 'MB-MSI-B650', 'qty' => 1],
                ['slot' => 'ram', 'sku' => 'RAM-COR-16D5', 'qty' => 2],
                ['slot' => 'gpu', 'sku' => 'GPU-ASUS-4060', 'qty' => 1],
                ['slot' => 'storage', 'sku' => 'SSD-KNG-NV2-1T', 'qty' => 1],
                ['slot' => 'psu', 'sku' => 'PSU-COR-CX650', 'qty' => 1],
                ['slot' => 'casing', 'sku' => 'CASE-LL-205M', 'qty' => 1],
                ['slot' => 'cooler', 'sku' => 'COOL-DC-AK400', 'qty' => 1],
            ];
            $qItems = [];
            $subtotal = 0;
            foreach ($quoteParts as $part) {
                $p = $bySku[$part['sku']] ?? null;
                if (! $p) {
                    continue;
                }
                $line = round((float) $p->sell_price * $part['qty'], 2);
                $subtotal += $line;
                $qItems[] = [
                    'slot' => $part['slot'],
                    'product_id' => $p->id,
                    'name' => $p->translated('name'),
                    'sku' => $p->sku,
                    'quantity' => $part['qty'],
                    'unit_price' => (float) $p->sell_price,
                    'warranty_months' => (int) $p->warranty_months,
                    'line_total' => $line,
                    'meta' => $p->meta,
                ];
            }

            PcBuildQuote::create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'customer_id' => $tharindu->id,
                'user_id' => $owner->id,
                'quote_no' => 'QTN-'.now()->format('ymd').'-0001',
                'customer_name' => $tharindu->name,
                'customer_phone' => $tharindu->phone,
                'build_title' => 'Ryzen 5 7600X + RTX 4060 32GB Gaming Rig',
                'items' => $qItems,
                'estimated_wattage' => 351,
                'compatibility_notes' => [],
                'subtotal' => $subtotal,
                'assembly_fee' => 3500,
                'discount' => 5000,
                'total' => $subtotal + 3500 - 5000,
                'status' => 'sent',
                'valid_until' => today()->addDays(7),
                'notes' => 'Includes BIOS update, EXPO 5200MHz setup & 2-hour stress test.',
            ]);
            $stats['extras']++;
        }

        // Seed 3 Repair Bench Jobs if none
        if (Schema::hasTable('repair_jobs') && RepairJob::where('tenant_id', $tenantId)->count() === 0) {
            RepairJob::create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'customer_id' => $dinesh->id,
                'user_id' => $owner->id,
                'job_no' => 'JOB-'.now()->format('ymd').'-0001',
                'customer_name' => $dinesh->name,
                'customer_phone' => $dinesh->phone,
                'device_type' => 'Laptop',
                'device_brand_model' => 'MacBook Pro 14" M3 / ASUS TUF F15',
                'device_serial' => 'C02YM392LVDQ',
                'accessories_received' => 'MagSafe / 180W Charger + Sleeve',
                'reported_issue' => 'Overheating under heavy load, right cooling fan rattling loudly.',
                'diagnosis_notes' => 'Cleaned heatsink fins and applied fresh PTM7950 thermal pad.',
                'status' => 'ready',
                'estimated_cost' => 11500,
                'final_cost' => 11500,
                'advance_paid' => 3000,
                'promised_date' => today()->toDateString(),
                'completed_at' => now(),
            ]);
            RepairJob::create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'user_id' => $owner->id,
                'job_no' => 'JOB-'.now()->format('ymd').'-0002',
                'customer_name' => 'Shehan Jayasinghe',
                'customer_phone' => '0774455667',
                'device_type' => 'Laptop',
                'device_brand_model' => 'HP Pavilion 15-eg2000',
                'device_serial' => '5CD2184H9K',
                'accessories_received' => '65W Charger',
                'reported_issue' => 'No power after power surge; charging LED blinks.',
                'diagnosis_notes' => 'Shorted 19V MOSFET on primary rail; awaiting replacement IC.',
                'status' => 'waiting_parts',
                'estimated_cost' => 16500,
                'final_cost' => 16500,
                'advance_paid' => 5000,
                'promised_date' => today()->addDays(2)->toDateString(),
            ]);
            RepairJob::create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'user_id' => $owner->id,
                'job_no' => 'JOB-'.now()->format('ymd').'-0003',
                'customer_name' => 'Nadeesha Fernando',
                'customer_phone' => '0718899001',
                'device_type' => 'Desktop PC',
                'device_brand_model' => 'Custom B550 / Ryzen 5 5600X Tower',
                'accessories_received' => 'Tower unit only',
                'reported_issue' => 'DRAM debug LED lit yellow; no display output.',
                'diagnosis_notes' => 'Testing DIMM slots and CMOS battery reset.',
                'status' => 'diagnosing',
                'estimated_cost' => 4500,
                'final_cost' => 4500,
                'advance_paid' => 0,
                'promised_date' => today()->addDay()->toDateString(),
            ]);
            $stats['extras'] += 3;
        }

        // Seed 1 RMA claim if none
        if (Schema::hasTable('warranty_claims') && WarrantyClaim::where('tenant_id', $tenantId)->count() === 0 && $gpu) {
            $soldSerial = SerialNumber::where('branch_id', $branchId)->where('serial', $firstGpuSerial)->first();
            WarrantyClaim::create([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'serial_number_id' => $soldSerial?->id,
                'product_id' => $gpu->id,
                'sale_id' => $sale?->id ?? $soldSerial?->sale_id,
                'customer_id' => $kasun->id,
                'supplier_id' => $epsi->id,
                'user_id' => $owner->id,
                'claim_no' => 'RMA-'.now()->format('ymd').'-0001',
                'serial_number' => $firstGpuSerial,
                'customer_name' => $kasun->name,
                'customer_phone' => $kasun->phone,
                'fault_description' => 'Intermittent DisplayPort signal drop at 180Hz under load.',
                'status' => 'sent_to_supplier',
                'resolution_notes' => 'Dispatched to EPSI ASUS RMA Desk.',
                'purchased_at' => today()->toDateString(),
                'warranty_expires_at' => today()->addMonths(36)->toDateString(),
            ]);
            $stats['extras']++;
        }

        $stats['expenses'] = $this->seedSampleExpenses($owner, $branchId);

        return $stats;
    }

    /**
     * @param  list<int>  $categories
     * @return array{products: int, customers: int, suppliers: int, expenses: int, extras: int}
     */
    private function seedPharmacy(User $owner, int $branchId, array $categories): array
    {
        $tenantId = $owner->tenant_id;
        $stats = ['products' => 0, 'customers' => 0, 'suppliers' => 0, 'expenses' => 0, 'extras' => 0];

        $hemas = Supplier::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'Hemas Pharma'],
            ['company_name' => 'Hemas Pharmaceuticals (Pvt) Ltd', 'phone' => '0114 731 731', 'credit_days' => 45]
        );
        if ($hemas->wasRecentlyCreated) {
            $stats['suppliers']++;
        }

        if (Doctor::where('tenant_id', $tenantId)->count() === 0) {
            Doctor::create(['name' => 'Dr. Nalin Wijesinghe', 'slmc_reg_no' => 'SLMC-24810', 'specialization' => 'General Physician', 'phone' => '0771 452 890']);
            Doctor::create(['name' => 'Dr. Anoma Jayawardena', 'slmc_reg_no' => 'SLMC-31945', 'specialization' => 'Cardiologist', 'phone' => '0772 881 304']);
            $stats['extras'] += 2;
        }

        $p1 = Customer::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'Nimal Perera'],
            ['phone' => '0771234567', 'age' => 54, 'gender' => 'male', 'allergies' => 'Penicillin', 'credit_limit' => 25000]
        );
        $p2 = Customer::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'Malkanthi De Silva'],
            ['phone' => '0714567890', 'age' => 66, 'gender' => 'female', 'chronic_conditions' => 'Diabetes', 'credit_limit' => 20000]
        );
        foreach ([$p1, $p2] as $c) {
            if ($c->wasRecentlyCreated) {
                $stats['customers']++;
            }
        }

        $meds = [
            ['brand' => 'Panadol', 'generic' => 'Paracetamol', 'strength' => '500mg', 'form' => 'tablet', 'rack' => 'A-01', 'schedule' => 'otc', 'cat' => 0, 'sku' => 'PAN-500', 'upc' => 12, 'cpb' => 8, 'cost_box' => 320, 'mrp_box' => 432, 'mrp_card' => 54, 'mrp_unit' => 4.5],
            ['brand' => 'Cetamol', 'generic' => 'Paracetamol', 'strength' => '500mg', 'form' => 'tablet', 'rack' => 'A-02', 'schedule' => 'otc', 'cat' => 0, 'sku' => 'CET-500', 'upc' => 10, 'cpb' => 10, 'cost_box' => 210, 'mrp_box' => 300, 'mrp_card' => 30, 'mrp_unit' => 3.0],
            ['brand' => 'Amoxil', 'generic' => 'Amoxicillin', 'strength' => '500mg', 'form' => 'capsule', 'rack' => 'B-01', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'AMX-500', 'upc' => 10, 'cpb' => 10, 'cost_box' => 1450, 'mrp_box' => 2200, 'mrp_card' => 220, 'mrp_unit' => 22.0],
            ['brand' => 'Metformin SPC', 'generic' => 'Metformin', 'strength' => '500mg', 'form' => 'tablet', 'rack' => 'B-05', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'MET-500', 'upc' => 10, 'cpb' => 10, 'cost_box' => 420, 'mrp_box' => 650, 'mrp_card' => 65, 'mrp_unit' => 6.5],
            ['brand' => 'Losec', 'generic' => 'Omeprazole', 'strength' => '20mg', 'form' => 'capsule', 'rack' => 'B-07', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'OME-20', 'upc' => 10, 'cpb' => 10, 'cost_box' => 950, 'mrp_box' => 1500, 'mrp_card' => 150, 'mrp_unit' => 15.0],
            ['brand' => 'Xanax', 'generic' => 'Alprazolam', 'strength' => '0.25mg', 'form' => 'tablet', 'rack' => 'SAFE-1', 'schedule' => 'controlled', 'cat' => 2, 'sku' => 'ALP-025', 'upc' => 10, 'cpb' => 5, 'cost_box' => 1100, 'mrp_box' => 1750, 'mrp_card' => 350, 'mrp_unit' => 35.0],
        ];

        $grnItems = [];
        foreach ($meds as $idx => $m) {
            if (Product::where('tenant_id', $tenantId)->where('sku', $m['sku'])->exists()) {
                continue;
            }

            $product = Product::create([
                'category_id' => $categories[$m['cat']] ?? ($categories[0] ?? null),
                'name' => ['en' => "{$m['brand']} {$m['strength']}", 'si' => "{$m['brand']} {$m['strength']}", 'ta' => "{$m['brand']} {$m['strength']}"],
                'brand_name' => $m['brand'],
                'generic_name' => $m['generic'],
                'strength' => $m['strength'],
                'dosage_form' => $m['form'],
                'rack_location' => $m['rack'],
                'drug_schedule' => $m['schedule'],
                'requires_prescription' => $m['schedule'] !== 'otc',
                'sku' => $m['sku'],
                'barcode' => '479'.$tenantId.str_pad((string) ($idx + 1), 6, '0', STR_PAD_LEFT),
                'type' => 'batch',
                'base_unit' => $m['form'],
                'base_unit_name' => $m['form'],
                'units_per_card' => $m['upc'],
                'cards_per_box' => $m['cpb'],
                'allow_loose_selling' => true,
                'cost_price' => round($m['cost_box'] / ($m['upc'] * $m['cpb']), 2),
                'sell_price' => $m['mrp_unit'],
                'track_stock' => true,
                'is_taxable' => false,
                'reorder_level' => $m['upc'] * 2,
            ]);

            $grnItems[] = [
                'product_id' => $product->id,
                'unit_type' => 'box',
                'paid_qty' => 3,
                'free_bonus_qty' => $idx < 2 ? 1 : 0,
                'unit_cost' => $m['cost_box'],
                'mrp_per_box' => $m['mrp_box'],
                'mrp_per_card' => $m['mrp_card'],
                'mrp_per_unit' => $m['mrp_unit'],
                'batch_no' => 'B27'.str_pad((string) ($idx + 10), 3, '0', STR_PAD_LEFT),
                'expiry_date' => now()->addMonths(14)->toDateString(),
            ];
            $stats['products']++;
        }

        if (count($grnItems) > 0) {
            $this->pharmacyGrn->receive([
                'branch_id' => $branchId,
                'supplier_id' => $hemas->id,
                'supplier_invoice' => 'HEM-DEMO-01',
                'paid_amount' => 10000,
                'items' => $grnItems,
            ], $owner);
        }

        $stats['expenses'] = $this->seedSampleExpenses($owner, $branchId);

        return $stats;
    }

    /**
     * @param  list<int>  $categories
     * @return array{products: int, customers: int, suppliers: int, expenses: int, extras: int}
     */
    private function seedGeneralIndustry(User $owner, int $branchId, string $industry, array $categories): array
    {
        $tenantId = $owner->tenant_id;
        $stats = ['products' => 0, 'customers' => 0, 'suppliers' => 0, 'expenses' => 0, 'extras' => 0];

        $sup = Supplier::firstOrCreate(
            ['tenant_id' => $tenantId, 'name' => 'Lanka Trade Distributors'],
            ['company_name' => 'Lanka Trade Distributors (Pvt) Ltd', 'phone' => '0112 445 566', 'credit_days' => 30]
        );
        if ($sup->wasRecentlyCreated) {
            $stats['suppliers']++;
        }

        $c1 = Customer::firstOrCreate(['tenant_id' => $tenantId, 'name' => 'Nimal Perera'], ['phone' => '0771234567', 'credit_limit' => 25000]);
        $c2 = Customer::firstOrCreate(['tenant_id' => $tenantId, 'name' => 'Kumaran Selvam'], ['phone' => '0779876543', 'credit_limit' => 15000]);
        foreach ([$c1, $c2] as $c) {
            if ($c->wasRecentlyCreated) {
                $stats['customers']++;
            }
        }

        $bTag = 'B'.$branchId;
        $presets = [
            'restaurant' => [
                ['sku' => 'RC-CHKN', 'type' => 'standard', 'cost' => 450, 'price' => 950, 'stock' => 40, 'kitchen' => true, 'name' => ['en' => 'Chicken Rice & Curry', 'si' => 'කුකුළු මස් බත් සහ කරි', 'ta' => 'கோழிக் கறி சோறு']],
                ['sku' => 'KT-CHKN', 'type' => 'standard', 'cost' => 500, 'price' => 1100, 'stock' => 35, 'kitchen' => true, 'cat' => 1, 'name' => ['en' => 'Chicken Kottu', 'si' => 'කුකුළු කොත්තු', 'ta' => 'கோழிக் கொத்து']],
                ['sku' => 'KT-CHS', 'type' => 'standard', 'cost' => 600, 'price' => 1450, 'stock' => 25, 'kitchen' => true, 'cat' => 1, 'name' => ['en' => 'Cheese Kottu', 'si' => 'චීස් කොත්තු', 'ta' => 'சீஸ் கொத்து']],
                ['sku' => 'BV-LIME', 'type' => 'standard', 'cost' => 80, 'price' => 350, 'stock' => 60, 'kitchen' => true, 'cat' => 2, 'name' => ['en' => 'Fresh Lime Juice', 'si' => 'දෙහි යුෂ', 'ta' => 'எலுமிச்சை சாறு']],
                ['sku' => 'BV-COKE', 'type' => 'standard', 'cost' => 180, 'price' => 300, 'stock' => 48, 'cat' => 2, 'name' => ['en' => 'Coca-Cola 400ml', 'si' => 'කොකා කෝලා 400ml', 'ta' => 'கோகா கோலா 400ml']],
            ],
            'hotel' => [
                ['sku' => 'BF-SL', 'type' => 'standard', 'cost' => 700, 'price' => 2200, 'stock' => 50, 'kitchen' => true, 'name' => ['en' => 'Sri Lankan Breakfast', 'si' => 'ශ්‍රී ලාංකේය උදෑසන ආහාරය', 'ta' => 'இலங்கை காலை உணவு']],
                ['sku' => 'MB-LION', 'type' => 'standard', 'cost' => 650, 'price' => 1200, 'stock' => 36, 'cat' => 1, 'name' => ['en' => 'Lion Lager 625ml', 'si' => 'ලයන් ලාගර් 625ml', 'ta' => 'லயன் லாகர் 625ml']],
                ['sku' => 'SV-AIR', 'type' => 'service', 'cost' => 0, 'price' => 18000, 'cat' => 2, 'name' => ['en' => 'Airport Transfer', 'si' => 'ගුවන්තොටුපළ ප්‍රවාහනය', 'ta' => 'விமான நிலைய போக்குவரத்து']],
            ],
            'phone' => [
                ['sku' => 'SM-A55', 'type' => 'serial', 'cost' => 118000, 'price' => 134900, 'warranty' => 12, 'serials' => ["A55-{$bTag}-001", "A55-{$bTag}-002"], 'name' => ['en' => 'Samsung Galaxy A55 5G', 'si' => 'සැම්සුන් ගැලැක්සි A55', 'ta' => 'சாம்சங் கேலக்ஸி A55']],
                ['sku' => 'RN-14', 'type' => 'serial', 'cost' => 62000, 'price' => 72500, 'warranty' => 12, 'serials' => ["RN14-{$bTag}-001", "RN14-{$bTag}-002"], 'name' => ['en' => 'Redmi Note 14', 'si' => 'රෙඩ්මි නෝට් 14', 'ta' => 'ரெட்மி நோட் 14']],
                ['sku' => 'ACC-CHG', 'type' => 'standard', 'cost' => 1800, 'price' => 3500, 'stock' => 30, 'warranty' => 3, 'cat' => 1, 'name' => ['en' => 'Type-C 25W Fast Charger', 'si' => 'Type-C චාජරය', 'ta' => 'Type-C சார்ஜர்']],
                ['sku' => 'SRV-SCR', 'type' => 'service', 'cost' => 0, 'price' => 4500, 'cat' => 1, 'name' => ['en' => 'Screen Replacement Service', 'si' => 'තිර අලුත්වැඩියාව', 'ta' => 'திரை பழுதுபார்ப்பு']],
            ],
            'clothing' => [
                ['sku' => 'LS-01', 'type' => 'standard', 'cost' => 2200, 'price' => 3990, 'stock' => 24, 'name' => ['en' => 'Linen Shirt (L / Navy)', 'si' => 'ලිනන් කමිසය', 'ta' => 'லினன் சட்டை']],
                ['sku' => 'BS-01', 'type' => 'standard', 'cost' => 6500, 'price' => 11500, 'stock' => 12, 'cat' => 1, 'name' => ['en' => 'Handloom Batik Saree', 'si' => 'බතික් සාරිය', 'ta' => 'பத்திக் சேலை']],
                ['sku' => 'TS-01', 'type' => 'standard', 'cost' => 1100, 'price' => 2100, 'stock' => 40, 'name' => ['en' => 'Polo Cotton T-Shirt', 'si' => 'පෝලෝ ටී-ෂර්ට්', 'ta' => 'போலோ டீ-சர்ட்']],
            ],
            'hardware' => [
                ['sku' => 'CEM-50', 'type' => 'standard', 'unit' => 'bag', 'cost' => 2350, 'price' => 2600, 'wholesale' => 2480, 'stock' => 120, 'name' => ['en' => 'Tokyo Super Cement 50kg', 'si' => 'සිමෙන්ති 50kg', 'ta' => 'சீமெந்து 50kg']],
                ['sku' => 'PVC-05', 'type' => 'standard', 'unit' => 'ft', 'cost' => 35, 'price' => 52, 'wholesale' => 46, 'stock' => 600, 'cat' => 2, 'name' => ['en' => 'S-Lon PVC Pipe 1/2"', 'si' => 'PVC බට 1/2"', 'ta' => 'PVC குழாய் 1/2"']],
                ['sku' => 'HAM-01', 'type' => 'standard', 'cost' => 950, 'price' => 1450, 'wholesale' => 1300, 'stock' => 20, 'cat' => 1, 'name' => ['en' => 'Steel Claw Hammer', 'si' => 'මිටිය', 'ta' => 'சுத்தியல்']],
            ],
            'grocery' => [
                ['sku' => 'RICE-RED', 'type' => 'standard', 'cost' => 210, 'price' => 240, 'stock' => 100, 'name' => ['en' => 'Red Kakulu Rice 1kg', 'si' => 'රතු කැකුළු 1kg', 'ta' => 'சிவப்பு அரிசி 1kg']],
                ['sku' => 'SUGAR', 'type' => 'weighed', 'unit' => 'kg', 'cost' => 260, 'price' => 290, 'stock' => 80, 'name' => ['en' => 'White Sugar', 'si' => 'සුදු සීනි', 'ta' => 'வெள்ளை சீனி']],
                ['sku' => 'COCO-OIL', 'type' => 'standard', 'cost' => 720, 'price' => 820, 'stock' => 35, 'cat' => 2, 'name' => ['en' => 'Coconut Oil 1L', 'si' => 'පොල් තෙල් 1L', 'ta' => 'தேங்காய் எண்ணெய் 1L']],
                ['sku' => 'TEA-200', 'type' => 'standard', 'cost' => 480, 'price' => 560, 'stock' => 45, 'cat' => 2, 'name' => ['en' => 'Ceylon BOPF Tea 200g', 'si' => 'ලංකා තේ 200g', 'ta' => 'இலங்கை தேநீர் 200g']],
            ],
            'agriculture' => [
                ['sku' => 'FERT-UREA50', 'type' => 'standard', 'unit' => 'bag', 'cost' => 8900, 'price' => 9800, 'wholesale' => 9400, 'stock' => 60, 'cat' => 0, 'name' => ['en' => 'Urea Fertilizer 50kg Bag', 'si' => 'යූරියා පොහොර 50kg බෑගය', 'ta' => 'யூரியா உரம் 50kg மூட்டை']],
                ['sku' => 'FERT-NPK', 'type' => 'weighed', 'unit' => 'kg', 'cost' => 240, 'price' => 290, 'wholesale' => 265, 'stock' => 250, 'cat' => 0, 'name' => ['en' => 'NPK Vegetable Fertilizer (Loose)', 'si' => 'NPK එළවළු පොහොර (කිලෝ)', 'ta' => 'NPK காய்கறி உரம் (கிலோ)']],
                ['sku' => 'SEED-CHIL', 'type' => 'standard', 'unit' => 'pkt', 'cost' => 1400, 'price' => 1850, 'wholesale' => 1650, 'stock' => 45, 'cat' => 1, 'name' => ['en' => 'F1 Hybrid Chilli Seeds 10g', 'si' => 'F1 මිරිස් බීජ 10g', 'ta' => 'F1 கலப்பின மிளகாய் விதை 10g']],
                ['sku' => 'AGRO-NEEM', 'type' => 'standard', 'unit' => 'btl', 'cost' => 1150, 'price' => 1550, 'wholesale' => 1380, 'stock' => 30, 'cat' => 2, 'name' => ['en' => 'Organic Neem Oil Pesticide 500ml', 'si' => 'කොහොඹ තෙල් පළිබෝධනාශක 500ml', 'ta' => 'வேப்பெண்ணெய் பூச்சிக்கொல்லி 500ml']],
                ['sku' => 'TOOL-SPRY', 'type' => 'standard', 'unit' => 'pcs', 'cost' => 7800, 'price' => 10500, 'wholesale' => 9500, 'stock' => 12, 'cat' => 3, 'name' => ['en' => '16L Manual Knapsack Sprayer', 'si' => '16L ඉසින යන්ත්‍රය', 'ta' => '16L தெளிப்பான்']],
                ['sku' => 'FEED-PLTY', 'type' => 'standard', 'unit' => 'bag', 'cost' => 6200, 'price' => 6950, 'wholesale' => 6650, 'stock' => 40, 'cat' => 4, 'name' => ['en' => 'Poultry Layer Mash 25kg', 'si' => 'කුකුළු ආහාර 25kg', 'ta' => 'கோழித் தீவனம் 25kg']],
            ],
            'vehicle' => [
                ['sku' => 'OIL-5W30', 'type' => 'standard', 'unit' => 'can', 'cost' => 10500, 'price' => 12800, 'wholesale' => 11800, 'stock' => 30, 'cat' => 1, 'name' => ['en' => 'Toyota Genuine 5W-30 Synthetic 4L', 'si' => 'ටොයොටා 5W-30 එන්ජින් තෙල් 4L', 'ta' => 'டொயோட்டா 5W-30 என்ஜின் எண்ணெய் 4L']],
                ['sku' => 'BAT-EXD45', 'type' => 'serial', 'cost' => 26500, 'price' => 32000, 'wholesale' => 29800, 'warranty' => 24, 'serials' => ["EXD-{$bTag}-001", "EXD-{$bTag}-002", "EXD-{$bTag}-003"], 'cat' => 2, 'name' => ['en' => 'Exide 12V 45Ah Maintenance-Free Battery', 'si' => 'Exide 12V 45Ah බැටරිය', 'ta' => 'Exide 12V 45Ah பேட்டரி']],
                ['sku' => 'PRT-BRKPAD', 'type' => 'standard', 'unit' => 'set', 'cost' => 5800, 'price' => 7800, 'wholesale' => 6900, 'stock' => 25, 'cat' => 0, 'name' => ['en' => 'Front Brake Pad Set (Aqua / Axio)', 'si' => 'ඉදිරිපස බ්‍රේක් පෑඩ් කට්ටලය', 'ta' => 'முன் பிரேக் பேட் செட்']],
                ['sku' => 'ACC-DASH', 'type' => 'standard', 'unit' => 'pcs', 'cost' => 9200, 'price' => 13500, 'wholesale' => 11900, 'warranty' => 12, 'stock' => 15, 'cat' => 3, 'name' => ['en' => 'Full HD Dual Dashcam 1080p', 'si' => 'වාහන ඩෑෂ් කැමරාව 1080p', 'ta' => 'வாகன டேஷ்கேம் 1080p']],
                ['sku' => 'SRV-RENT', 'type' => 'service', 'cost' => 0, 'price' => 9500, 'cat' => 4, 'name' => ['en' => 'Vehicle Rental / Service Charge', 'si' => 'වාහන කුලී / සේවා ගාස්තුව', 'ta' => 'வாகன வாடகை / சேவை கட்டணம்']],
            ],
            'gym' => [
                ['sku' => 'GYM-MEM', 'type' => 'service', 'cost' => 0, 'price' => 5500, 'cat' => 0, 'name' => ['en' => 'Gym Membership Renewal / Plan', 'si' => 'ජිම් සාමාජිකත්ව ගාස්තුව', 'ta' => 'ஜிம் உறுப்பினர் கட்டணம்']],
                ['sku' => 'GYM-DAY', 'type' => 'service', 'cost' => 0, 'price' => 1000, 'cat' => 0, 'name' => ['en' => 'Single Day Gym Pass', 'si' => 'දින 1 ජිම් පාස්', 'ta' => 'ஒரு நாள் ஜிம் பாஸ்']],
                ['sku' => 'SUP-WHEY', 'type' => 'standard', 'unit' => 'tub', 'cost' => 24500, 'price' => 29500, 'stock' => 12, 'cat' => 1, 'name' => ['en' => 'Gold Standard Whey Protein 2lb', 'si' => 'වේ ප්‍රෝටීන් 2lb', 'ta' => 'வே புரோட்டீன் 2lb']],
                ['sku' => 'SUP-CREA', 'type' => 'standard', 'unit' => 'tub', 'cost' => 6500, 'price' => 8500, 'stock' => 20, 'cat' => 1, 'name' => ['en' => 'Creatine Monohydrate 300g', 'si' => 'ක්‍රියේටීන් 300g', 'ta' => 'கிரியேட்டின் 300g']],
                ['sku' => 'GEAR-GLV', 'type' => 'standard', 'unit' => 'pair', 'cost' => 1400, 'price' => 2200, 'stock' => 25, 'cat' => 3, 'name' => ['en' => 'Leather Gym Lifting Gloves', 'si' => 'ව්‍යායාම අත්වැසුම්', 'ta' => 'ஜிம் கையுறைகள்']],
                ['sku' => 'DRK-WTR', 'type' => 'standard', 'unit' => 'btl', 'cost' => 90, 'price' => 150, 'stock' => 100, 'cat' => 4, 'name' => ['en' => 'Chilled Mineral Water 1L', 'si' => 'සිසිල් ජලය 1L', 'ta' => 'குளிர்ந்த நீர் 1L']],
            ],
            'clinic' => [
                ['sku' => 'CLN-CHAN-GEN', 'type' => 'service', 'cost' => 0, 'price' => 2000, 'cat' => 0, 'name' => ['en' => 'OPD Doctor Channeling Fee', 'si' => 'වෛද්‍ය චැනල් ගාස්තුව', 'ta' => 'மருத்துவர் ஆலோசனைக் கட்டணம்']],
                ['sku' => 'CLN-ECG-TEST', 'type' => 'service', 'cost' => 500, 'price' => 1800, 'cat' => 2, 'name' => ['en' => '12-Lead Digital ECG Test', 'si' => 'ECG පරීක්ෂණය', 'ta' => 'ECG பரிசோதனை']],
                ['sku' => 'CLN-FBS-TEST', 'type' => 'service', 'cost' => 250, 'price' => 750, 'cat' => 2, 'name' => ['en' => 'Fasting Blood Sugar (FBS) Lab Test', 'si' => 'රුධිර සීනි පරීක්ෂණය', 'ta' => 'இரத்த சர்க்கரை சோதனை']],
                ['sku' => 'CLN-NEB-CARE', 'type' => 'service', 'cost' => 200, 'price' => 950, 'cat' => 3, 'name' => ['en' => 'Nebulizer & Nursing Dressing', 'si' => 'නෙබියුලයිසර් සහ සත්කාර', 'ta' => 'நெபுலைசர் சிகிச்சை']],
            ],
            'salon' => [
                ['sku' => 'SLN-HAIRCUT', 'type' => 'service', 'cost' => 0, 'price' => 1800, 'cat' => 0, 'name' => ['en' => 'Executive Haircut & Blow Dry', 'si' => 'කොණ්ඩා කැපීම සහ සැකසීම', 'ta' => 'முடி வெட்டுதல் & ஸ்டைலிங்']],
                ['sku' => 'SLN-COLOR-FULL', 'type' => 'service', 'cost' => 1800, 'price' => 6500, 'cat' => 0, 'name' => ['en' => 'Hair Coloring & Gloss Treatment', 'si' => 'හිසකෙස් වර්ණ ගැන්වීම', 'ta' => 'முடி சாயம் & சிகிச்சை']],
                ['sku' => 'SLN-FACIAL-GLD', 'type' => 'service', 'cost' => 1200, 'price' => 4500, 'cat' => 1, 'name' => ['en' => 'Gold Glow Facial & Cleanup', 'si' => 'ගෝල්ඩ් ෆේෂල් සත්කාරය', 'ta' => 'தங்க முகம் பராமரிப்பு']],
                ['sku' => 'SLN-SERUM-100', 'type' => 'standard', 'unit' => 'btl', 'cost' => 1650, 'price' => 2600, 'stock' => 18, 'cat' => 4, 'name' => ['en' => 'Argan Oil Anti-Frizz Serum 100ml', 'si' => 'ආර්ගන් හෙයාර් සීරම් 100ml', 'ta' => 'ஆர்கன் ஹேர் சீரம் 100ml']],
            ],
        ];

        $rows = $presets[$industry] ?? [
            ['sku' => 'MILK-1L', 'type' => 'standard', 'cost' => 420, 'price' => 495, 'stock' => 45, 'cat' => 1, 'name' => ['en' => 'Fresh Milk 1L', 'si' => 'නැවුම් කිරි 1L', 'ta' => 'புதிய பால் 1L']],
            ['sku' => 'CARROT', 'type' => 'weighed', 'unit' => 'kg', 'cost' => 380, 'price' => 450, 'stock' => 35, 'name' => ['en' => 'Fresh Carrots', 'si' => 'කැරට්', 'ta' => 'கேரட்']],
            ['sku' => 'DISH-500', 'type' => 'standard', 'cost' => 310, 'price' => 375, 'stock' => 50, 'cat' => 2, 'name' => ['en' => 'Dish Wash Liquid 500ml', 'si' => 'පිඟන් සෝදන දියර', 'ta' => 'பாத்திரம் கழுவும் திரவம்']],
        ];

        $firstProduct = null;
        foreach ($rows as $idx => $row) {
            if (Product::where('tenant_id', $tenantId)->where('sku', $row['sku'])->exists()) {
                continue;
            }
            $product = Product::create([
                'category_id' => $categories[$row['cat'] ?? 0] ?? ($categories[0] ?? null),
                'name' => $row['name'],
                'sku' => $row['sku'],
                'barcode' => '479'.$tenantId.str_pad((string) ($idx + 1), 6, '0', STR_PAD_LEFT),
                'type' => $row['type'],
                'base_unit' => $row['unit'] ?? 'pcs',
                'cost_price' => $row['cost'],
                'sell_price' => $row['price'],
                'wholesale_price' => $row['wholesale'] ?? null,
                'track_stock' => $row['type'] !== 'service',
                'send_to_kitchen' => $row['kitchen'] ?? false,
                'reorder_level' => 5,
                'warranty_months' => $row['warranty'] ?? 0,
            ]);

            if ($row['type'] === 'serial' && ! empty($row['serials'])) {
                $this->stock->receiveGrn([
                    'branch_id' => $branchId,
                    'supplier_id' => $sup->id,
                    'paid_amount' => 50000,
                    'items' => [['product_id' => $product->id, 'quantity' => 0, 'cost_price' => $row['cost'], 'serials' => $row['serials']]],
                ], $owner);
            } elseif ($row['type'] !== 'service') {
                $this->stock->adjust($branchId, $product, null, $row['stock'] ?? 25, 'ADJUST', ['note' => 'Sample opening stock']);
            }

            if ($firstProduct === null && $row['type'] === 'standard') {
                $firstProduct = $product;
            }
            $stats['products']++;
        }

        if (in_array($industry, ['restaurant', 'hotel'], true) && RestaurantTable::where('branch_id', $branchId)->count() === 0) {
            foreach (['T1', 'T2', 'T3', 'T4', 'T5', 'T6'] as $index => $name) {
                RestaurantTable::create(['branch_id' => $branchId, 'name' => $name, 'zone' => $index < 4 ? 'Indoor' : 'Garden']);
                $stats['extras']++;
            }
        }

        if ($industry === 'vehicle' && Schema::hasTable('vehicles') && Vehicle::where('branch_id', $branchId)->count() === 0) {
            $aqua = Vehicle::create([
                'branch_id' => $branchId,
                'registration_no' => "WP CAB-{$branchId}582",
                'make_model' => 'Toyota Aqua G-Grade 2018',
                'vehicle_type' => 'car',
                'fuel_type' => 'hybrid',
                'transmission' => 'auto',
                'color' => 'Pearl White',
                'year' => 2018,
                'daily_rate' => 9500,
                'extra_km_rate' => 90,
                'km_limit_per_day' => 100,
                'deposit_amount' => 25000,
                'odometer_km' => 64200,
                'status' => 'rented',
                'insurance_expiry' => now()->addMonths(8)->toDateString(),
                'revenue_license_expiry' => now()->addMonths(6)->toDateString(),
            ]);

            Vehicle::create([
                'branch_id' => $branchId,
                'registration_no' => "WP KDH-{$branchId}910",
                'make_model' => 'Toyota HiAce KDH Super GL',
                'vehicle_type' => 'van',
                'fuel_type' => 'diesel',
                'transmission' => 'auto',
                'color' => 'Silver',
                'year' => 2019,
                'daily_rate' => 16500,
                'extra_km_rate' => 140,
                'km_limit_per_day' => 120,
                'deposit_amount' => 40000,
                'odometer_km' => 98400,
                'status' => 'available',
                'insurance_expiry' => now()->addMonths(10)->toDateString(),
                'revenue_license_expiry' => now()->addMonths(9)->toDateString(),
            ]);

            Vehicle::create([
                'branch_id' => $branchId,
                'registration_no' => "WP BHE-{$branchId}304",
                'make_model' => 'Honda Dio 110 Scooter',
                'vehicle_type' => 'bike',
                'fuel_type' => 'petrol',
                'transmission' => 'auto',
                'color' => 'Matte Grey',
                'year' => 2022,
                'daily_rate' => 2500,
                'extra_km_rate' => 35,
                'km_limit_per_day' => 80,
                'deposit_amount' => 10000,
                'odometer_km' => 18250,
                'status' => 'available',
                'insurance_expiry' => now()->addMonths(7)->toDateString(),
                'revenue_license_expiry' => now()->addMonths(7)->toDateString(),
            ]);

            if (Schema::hasTable('vehicle_rentals')) {
                VehicleRental::create([
                    'branch_id' => $branchId,
                    'vehicle_id' => $aqua->id,
                    'customer_id' => $c1->id,
                    'user_id' => $owner->id,
                    'rental_no' => 'RNT-00001',
                    'customer_name' => $c1->name,
                    'customer_phone' => $c1->phone,
                    'customer_nic' => '199421801234',
                    'driving_license_no' => 'B5548120',
                    'start_date' => now()->subDay()->toDateString(),
                    'expected_return_date' => now()->addDays(2)->toDateString(),
                    'rental_days' => 3,
                    'start_odometer_km' => 64200,
                    'km_limit_per_day' => 100,
                    'daily_rate' => 9500,
                    'extra_km_rate' => 90,
                    'security_deposit' => 25000,
                    'advance_paid' => 10000,
                    'total_amount' => 28500,
                    'status' => 'active',
                    'notes' => 'Kandy family trip — full tank handed over.',
                ]);
            }

            $stats['extras'] += 4;
        }

        if ($industry === 'gym' && Schema::hasTable('gym_members') && GymMember::where('branch_id', $branchId)->count() === 0) {
            $m1 = GymMember::create([
                'branch_id' => $branchId,
                'member_code' => 'GYM-00001',
                'full_name' => 'Kavinda Perera',
                'phone' => '0771234567',
                'gender' => 'male',
                'blood_group' => 'O+',
                'height_cm' => 176,
                'weight_kg' => 74,
                'plan_name' => 'Monthly',
                'plan_fee' => 5500,
                'plan_days' => 30,
                'join_date' => now()->subDays(10)->toDateString(),
                'membership_start' => now()->subDays(10)->toDateString(),
                'membership_expiry' => now()->addDays(20)->toDateString(),
                'next_payment_due' => now()->addDays(20)->toDateString(),
                'status' => 'active',
                'biometric_template_id' => 'FP-101',
                'rfid_card_uid' => 'RFID-1001',
                'portal_pin' => '1234',
                'last_check_in_at' => now()->subHours(2),
            ]);

            $m2 = GymMember::create([
                'branch_id' => $branchId,
                'member_code' => 'GYM-00002',
                'full_name' => 'Nethmi Fernando',
                'phone' => '0719876543',
                'gender' => 'female',
                'blood_group' => 'A+',
                'height_cm' => 163,
                'weight_kg' => 56,
                'plan_name' => 'Quarterly (3 Months)',
                'plan_fee' => 14500,
                'plan_days' => 90,
                'join_date' => now()->subDays(87)->toDateString(),
                'membership_start' => now()->subDays(87)->toDateString(),
                'membership_expiry' => now()->addDays(3)->toDateString(),
                'next_payment_due' => now()->addDays(3)->toDateString(),
                'status' => 'active',
                'biometric_template_id' => 'FP-102',
                'rfid_card_uid' => 'RFID-1002',
                'portal_pin' => '1234',
            ]);

            GymMember::create([
                'branch_id' => $branchId,
                'member_code' => 'GYM-00003',
                'full_name' => 'Tharindu Bandara',
                'phone' => '0765544332',
                'gender' => 'male',
                'blood_group' => 'B+',
                'height_cm' => 172,
                'weight_kg' => 81,
                'plan_name' => 'Monthly',
                'plan_fee' => 5500,
                'plan_days' => 30,
                'join_date' => now()->subDays(35)->toDateString(),
                'membership_start' => now()->subDays(35)->toDateString(),
                'membership_expiry' => now()->subDays(5)->toDateString(),
                'next_payment_due' => now()->subDays(5)->toDateString(),
                'status' => 'expired',
                'biometric_template_id' => 'FP-103',
                'portal_pin' => '1234',
            ]);

            if (Schema::hasTable('gym_schedules')) {
                GymSchedule::create([
                    'branch_id' => $branchId,
                    'gym_member_id' => $m1->id,
                    'title' => 'Push / Pull / Legs — Strength Split',
                    'schedule_type' => 'workout_plan',
                    'trainer_name' => 'Coach Chamara',
                    'day_of_week' => 'monday',
                    'start_time' => '06:30',
                    'end_time' => '07:45',
                    'exercises_json' => ['Flat Bench Press — 4 × 10', 'Incline Dumbbell Press — 3 × 12', 'Overhead Shoulder Press — 3 × 10', 'Tricep Rope Pushdown — 3 × 15'],
                ]);
                GymSchedule::create([
                    'branch_id' => $branchId,
                    'title' => 'Morning HIIT & Fat Burn Class',
                    'schedule_type' => 'group_class',
                    'trainer_name' => 'Coach Dilshan',
                    'day_of_week' => 'daily',
                    'start_time' => '07:00',
                    'end_time' => '07:45',
                    'exercises_json' => ['Warmup Mobility 5m', 'Kettlebell Swings — 4 × 15', 'Battle Ropes — 4 × 30s', 'Core Plank Circuit — 3 × 60s'],
                ]);
                GymSchedule::create([
                    'branch_id' => $branchId,
                    'gym_member_id' => $m2->id,
                    'title' => 'Toning & Core Personal Training',
                    'schedule_type' => 'personal_training',
                    'trainer_name' => 'Coach Anushka',
                    'day_of_week' => 'wednesday',
                    'start_time' => '17:30',
                    'end_time' => '18:30',
                    'exercises_json' => ['Goblet Squats — 4 × 12', 'Romanian Deadlifts — 3 × 12', 'Cable Lat Pulldown — 3 × 12'],
                ]);
            }

            if (Schema::hasTable('gym_iot_devices')) {
                $dev = GymIotDevice::create([
                    'branch_id' => $branchId,
                    'name' => 'Main Door ZKTeco Fingerprint',
                    'device_type' => 'fingerprint',
                    'device_uid' => "ZK-GYM-{$branchId}01",
                    'ip_address' => '192.168.1.201',
                    'api_token' => 'iot_'.Str::random(48),
                    'status' => 'online',
                    'last_ping_at' => now(),
                ]);

                if (Schema::hasTable('gym_attendances')) {
                    GymAttendance::create([
                        'branch_id' => $branchId,
                        'gym_member_id' => $m1->id,
                        'gym_iot_device_id' => $dev->id,
                        'check_in_at' => now()->subHours(2),
                        'auth_method' => 'fingerprint',
                        'access_granted' => true,
                    ]);
                }
            }

            $stats['extras'] += 7;
        }

        if ($industry === 'clinic' && Schema::hasTable('doctor_sessions') && DoctorSession::where('branch_id', $branchId)->count() === 0) {
            $doc1 = Doctor::firstOrCreate(
                ['tenant_id' => $tenantId, 'slmc_reg_no' => 'SLMC-24810'],
                ['name' => 'Dr. Asiri Indrajith', 'specialization' => 'Consultant Physician (MBBS, MD)', 'hospital' => 'National Hospital', 'phone' => '0772211334', 'is_active' => true]
            );
            $doc2 = Doctor::firstOrCreate(
                ['tenant_id' => $tenantId, 'slmc_reg_no' => 'SLMC-31904'],
                ['name' => 'Dr. Nethmi Perera', 'specialization' => 'Paediatrician (DCH, MD)', 'hospital' => 'Lady Ridgeway', 'phone' => '0713344556', 'is_active' => true]
            );

            $sess1 = DoctorSession::create([
                'branch_id' => $branchId,
                'doctor_id' => $doc1->id,
                'title' => 'Evening OPD & General Channeling',
                'session_date' => today()->toDateString(),
                'start_time' => '16:30',
                'end_time' => '19:30',
                'room_no' => 'Room 01',
                'doctor_fee' => 2000,
                'clinic_fee' => 500,
                'max_tokens' => 25,
                'status' => 'in_progress',
            ]);
            DoctorSession::create([
                'branch_id' => $branchId,
                'doctor_id' => $doc2->id,
                'title' => 'Child Care & Vaccination Clinic',
                'session_date' => today()->addDay()->toDateString(),
                'start_time' => '09:00',
                'end_time' => '12:00',
                'room_no' => 'Room 02',
                'doctor_fee' => 2200,
                'clinic_fee' => 500,
                'max_tokens' => 20,
                'status' => 'scheduled',
            ]);

            if (Schema::hasTable('clinic_appointments')) {
                $appt1 = ClinicAppointment::create([
                    'branch_id' => $branchId,
                    'doctor_session_id' => $sess1->id,
                    'doctor_id' => $doc1->id,
                    'customer_id' => $c1->id,
                    'appointment_no' => 'CHN-'.now()->format('ymd').'-001',
                    'patient_code' => 'M'.str_pad((string) $c1->id, 4, '0', STR_PAD_LEFT),
                    'patient_name' => $c1->name,
                    'patient_phone' => $c1->phone ?? '0771112233',
                    'patient_age' => 34,
                    'patient_gender' => 'female',
                    'appointment_date' => today()->toDateString(),
                    'token_no' => 1,
                    'status' => 'completed',
                    'payment_status' => 'unpaid',
                    'total_fee' => 2500,
                    'source' => 'counter',
                ]);
                ClinicAppointment::create([
                    'branch_id' => $branchId,
                    'doctor_session_id' => $sess1->id,
                    'doctor_id' => $doc1->id,
                    'customer_id' => $c2->id,
                    'appointment_no' => 'CHN-'.now()->format('ymd').'-002',
                    'patient_code' => 'M'.str_pad((string) $c2->id, 4, '0', STR_PAD_LEFT),
                    'patient_name' => $c2->name,
                    'patient_phone' => $c2->phone ?? '0712223344',
                    'patient_age' => 41,
                    'patient_gender' => 'male',
                    'appointment_date' => today()->toDateString(),
                    'token_no' => 2,
                    'status' => 'checked_in',
                    'payment_status' => 'unpaid',
                    'total_fee' => 2500,
                    'source' => 'online',
                    'checked_in_at' => now()->subMinutes(15),
                ]);

                if (Schema::hasTable('clinic_consultations')) {
                    ClinicConsultation::create([
                        'branch_id' => $branchId,
                        'clinic_appointment_id' => $appt1->id,
                        'doctor_id' => $doc1->id,
                        'customer_id' => $c1->id,
                        'user_id' => $owner->id,
                        'consultation_no' => 'CNS-0001',
                        'patient_code' => $appt1->patient_code,
                        'patient_name' => $c1->name,
                        'vitals_json' => ['bp' => '120/80', 'temp_c' => '37.1', 'pulse' => '76', 'weight_kg' => '58'],
                        'symptoms' => 'Mild fever and seasonal throat irritation for 2 days',
                        'diagnosis' => 'Acute Upper Respiratory Tract Infection (URTI)',
                        'medications_json' => [
                            ['name' => 'Paracetamol 500mg', 'dosage' => '1-1-1 After Meal', 'duration' => '5 days'],
                            ['name' => 'Cetirizine 10mg', 'dosage' => '0-0-1 Night', 'duration' => '5 days'],
                        ],
                        'lab_notes' => 'Hydration & rest advised. Review if fever persists > 72h.',
                        'follow_up_date' => today()->addDays(5)->toDateString(),
                        'consulted_at' => now()->subHour(),
                    ]);
                }
            }

            $stats['extras'] += 5;
        }

        if ($industry === 'salon' && Schema::hasTable('salon_stylists') && SalonStylist::where('branch_id', $branchId)->count() === 0) {
            $st1 = SalonStylist::create([
                'branch_id' => $branchId,
                'name' => 'Dilini Jayawardena',
                'phone' => '0774455667',
                'specialty' => 'Bridal, Coloring & Keratin Expert',
                'commission_rate' => 25,
                'working_hours' => '09:00 - 19:00',
                'is_active' => true,
            ]);
            $st2 = SalonStylist::create([
                'branch_id' => $branchId,
                'name' => 'Kavin Fernando',
                'phone' => '0718899001',
                'specialty' => 'Precision Cuts & Men\'s Grooming',
                'commission_rate' => 20,
                'working_hours' => '10:00 - 20:00',
                'is_active' => true,
            ]);

            if (Schema::hasTable('salon_appointments')) {
                SalonAppointment::create([
                    'branch_id' => $branchId,
                    'salon_stylist_id' => $st1->id,
                    'customer_id' => $c1->id,
                    'booking_no' => 'SLN-'.now()->format('ymd').'-001',
                    'client_name' => $c1->name,
                    'client_phone' => $c1->phone ?? '0771112233',
                    'service_name' => 'Gold Glow Facial & Cleanup',
                    'appointment_date' => today()->toDateString(),
                    'start_time' => '11:00',
                    'end_time' => '12:00',
                    'duration_minutes' => 60,
                    'price' => 4500,
                    'commission_amount' => 1125,
                    'status' => 'in_chair',
                    'payment_status' => 'unpaid',
                    'source' => 'counter',
                ]);
                SalonAppointment::create([
                    'branch_id' => $branchId,
                    'salon_stylist_id' => $st2->id,
                    'customer_id' => $c2->id,
                    'booking_no' => 'SLN-'.now()->format('ymd').'-002',
                    'client_name' => $c2->name,
                    'client_phone' => $c2->phone ?? '0712223344',
                    'service_name' => 'Executive Haircut & Beard Trim',
                    'appointment_date' => today()->toDateString(),
                    'start_time' => '14:30',
                    'end_time' => '15:15',
                    'duration_minutes' => 45,
                    'price' => 2200,
                    'commission_amount' => 440,
                    'status' => 'confirmed',
                    'payment_status' => 'unpaid',
                    'source' => 'online',
                ]);
            }

            $stats['extras'] += 4;
        }

        if ($firstProduct !== null) {
            $this->checkout->checkout($owner, [
                'idempotency_key' => (string) Str::uuid(),
                'customer_id' => $c1->id,
                'items' => [['product_id' => $firstProduct->id, 'quantity' => 1]],
                'payments' => [['method' => 'cash', 'amount' => $firstProduct->sell_price]],
            ]);
            $stats['extras']++;
        }

        $stats['expenses'] = $this->seedSampleExpenses($owner, $branchId);

        return $stats;
    }

    private function seedSampleExpenses(User $owner, int $branchId): int
    {
        if (! Schema::hasTable('expenses') || Expense::where('tenant_id', $owner->tenant_id)->count() > 0) {
            return 0;
        }

        $samples = [
            ['category' => 'CEB Electricity & Water', 'title' => 'Monthly CEB Electricity Bill', 'amount' => 4850, 'method' => 'bank', 'ref' => 'CEB-2026-01'],
            ['category' => 'Courier & Delivery', 'title' => 'PickMe Flash & PromptX Dispatch', 'amount' => 1450, 'method' => 'cash', 'ref' => 'CR-114'],
            ['category' => 'Shop Supplies & Packaging', 'title' => '80mm Thermal Rolls & Packing Bags', 'amount' => 1200, 'method' => 'cash', 'ref' => 'SUP-09'],
        ];

        foreach ($samples as $s) {
            Expense::create([
                'tenant_id' => $owner->tenant_id,
                'branch_id' => $branchId,
                'user_id' => $owner->id,
                'expense_date' => today()->toDateString(),
                'category' => $s['category'],
                'title' => $s['title'],
                'amount' => $s['amount'],
                'payment_method' => $s['method'],
                'reference' => $s['ref'],
            ]);
        }

        return count($samples);
    }
}
