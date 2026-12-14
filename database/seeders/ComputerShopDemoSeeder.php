<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Customer;
use App\Models\PcBuildQuote;
use App\Models\Product;
use App\Models\RepairJob;
use App\Models\SerialNumber;
use App\Models\Supplier;
use App\Models\User;
use App\Models\WarrantyClaim;
use App\Services\Inventory\StockService;
use App\Services\Pos\CheckoutService;
use App\Services\TenantOnboarding;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

/**
 * Production-ready Sri Lankan Computer Shop & Custom PC Studio demo dataset.
 * Login: owner@computer.demo / password  (cashier@computer.demo / password, manager PIN 1234)
 */
class ComputerShopDemoSeeder extends Seeder
{
    public function run(TenantOnboarding $onboarding, StockService $stock, CheckoutService $checkout): void
    {
        $owner = $onboarding->onboard([
            'shop_name' => 'Altrix Tech & Custom PCs',
            'industry' => 'computer',
            'locale' => 'en',
            'owner_name' => 'Janith Perera',
            'email' => 'owner@computer.demo',
            'password' => 'password',
            'phone' => '078 335 6601',
        ]);

        Auth::login($owner);

        $cashier = User::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'name' => 'Kavindu Silva (Tech Sales)',
            'email' => 'cashier@computer.demo',
            'password' => 'password',
            'locale' => 'en',
        ]);
        $cashier->assignRole('cashier');

        $categories = Category::orderBy('sort_order')->pluck('id')->all();

        $nanotek = Supplier::create([
            'name' => 'Nanotek Distribution',
            'company_name' => 'Nanotek Computer Solutions (Pvt) Ltd',
            'phone' => '0117 555 888',
            'email' => 'b2b@nanotek.lk',
            'address' => 'Dehiwala, Colombo',
            'credit_days' => 30,
        ]);

        $epsi = Supplier::create([
            'name' => 'EPSI Computers (ASUS SL)',
            'company_name' => 'EPSI Computers (Pvt) Ltd',
            'phone' => '0112 580 580',
            'email' => 'rma@epsi.lk',
            'address' => 'Colombo 03',
            'credit_days' => 30,
        ]);

        Supplier::create([
            'name' => 'Barclays Distribution',
            'company_name' => 'Barclays Computers (Pvt) Ltd',
            'phone' => '0112 505 050',
            'email' => 'dealer@barclays.lk',
            'address' => 'Unity Plaza, Bambalapitiya',
            'credit_days' => 14,
        ]);

        $kasun = Customer::create(['name' => 'Kasun Bandara', 'phone' => '0772345678', 'credit_limit' => 150000]);
        $tharindu = Customer::create(['name' => 'Tharindu Silva', 'phone' => '0719876543', 'credit_limit' => 50000]);
        $dinesh = Customer::create(['name' => 'Dinesh Wijesinghe', 'phone' => '0765544332', 'credit_limit' => 75000]);

        $catalog = [
            [
                'sku' => 'CPU-R5-7600X', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 68000, 'price' => 78500, 'wholesale' => 74000,
                'name' => ['en' => 'AMD Ryzen 5 7600X 6-Core Processor', 'si' => 'AMD Ryzen 5 7600X ප්‍රොසෙසරය', 'ta' => 'AMD Ryzen 5 7600X செயலி'],
                'meta' => ['pc_slot' => 'cpu', 'socket' => 'AM5', 'wattage' => 105],
                'serials' => ['RYZ7600X-SL-001', 'RYZ7600X-SL-002', 'RYZ7600X-SL-003', 'RYZ7600X-SL-004'],
            ],
            [
                'sku' => 'CPU-I5-14400F', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 62500, 'price' => 72000, 'wholesale' => 68500,
                'name' => ['en' => 'Intel Core i5-14400F 10-Core Processor', 'si' => 'Intel Core i5-14400F ප්‍රොසෙසරය', 'ta' => 'Intel Core i5-14400F செயலி'],
                'meta' => ['pc_slot' => 'cpu', 'socket' => 'LGA1700', 'wattage' => 65],
                'serials' => ['I514400F-SL-001', 'I514400F-SL-002', 'I514400F-SL-003'],
            ],
            [
                'sku' => 'MB-MSI-B650', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 59000, 'price' => 68500, 'wholesale' => 65000,
                'name' => ['en' => 'MSI B650 Gaming Plus WiFi Motherboard', 'si' => 'MSI B650 Gaming මවුපුවරුව', 'ta' => 'MSI B650 Gaming மதர்போர்டு'],
                'meta' => ['pc_slot' => 'motherboard', 'socket' => 'AM5', 'ram_type' => 'DDR5', 'wattage' => 45],
                'serials' => ['MSIB650-SL-001', 'MSIB650-SL-002', 'MSIB650-SL-003'],
            ],
            [
                'sku' => 'MB-ASUS-B760D4', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 44000, 'price' => 52000, 'wholesale' => 49000,
                'name' => ['en' => 'ASUS Prime B760M-A D4 Motherboard', 'si' => 'ASUS B760M-A මවුපුවරුව', 'ta' => 'ASUS B760M-A மதர்போர்டு'],
                'meta' => ['pc_slot' => 'motherboard', 'socket' => 'LGA1700', 'ram_type' => 'DDR4', 'wattage' => 45],
                'serials' => ['ASUSB760-SL-001', 'ASUSB760-SL-002'],
            ],
            [
                'sku' => 'RAM-COR-16D5', 'cat' => 1, 'type' => 'serial', 'warranty' => 60, 'cost' => 18000, 'price' => 21500, 'wholesale' => 20000,
                'name' => ['en' => 'Corsair Vengeance 16GB DDR5 5200MHz', 'si' => 'Corsair 16GB DDR5 රැම්', 'ta' => 'Corsair 16GB DDR5 ரேம்'],
                'meta' => ['pc_slot' => 'ram', 'ram_type' => 'DDR5', 'wattage' => 10],
                'serials' => ['COR16D5-SL-001', 'COR16D5-SL-002', 'COR16D5-SL-003', 'COR16D5-SL-004'],
            ],
            [
                'sku' => 'GPU-ASUS-4060', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 104000, 'price' => 118500, 'wholesale' => 113000,
                'name' => ['en' => 'ASUS Dual GeForce RTX 4060 OC 8GB', 'si' => 'ASUS RTX 4060 8GB ග්‍රැෆික් කාඩ්පත', 'ta' => 'ASUS RTX 4060 8GB கிராபிக்ஸ் அட்டை'],
                'meta' => ['pc_slot' => 'gpu', 'wattage' => 115],
                'serials' => ['RTX4060-SL-202601', 'RTX4060-SL-202602', 'RTX4060-SL-202603'],
            ],
            [
                'sku' => 'SSD-KNG-NV2-1T', 'cat' => 1, 'type' => 'serial', 'warranty' => 36, 'cost' => 20500, 'price' => 24500, 'wholesale' => 23000,
                'name' => ['en' => 'Kingston NV2 1TB PCIe 4.0 NVMe SSD', 'si' => 'Kingston 1TB NVMe SSD', 'ta' => 'Kingston 1TB NVMe SSD'],
                'meta' => ['pc_slot' => 'storage', 'wattage' => 8],
                'serials' => ['KNGNV2-SL-001', 'KNGNV2-SL-002', 'KNGNV2-SL-003'],
            ],
            [
                'sku' => 'PSU-COR-CX650', 'cat' => 0, 'type' => 'serial', 'warranty' => 36, 'cost' => 19500, 'price' => 24000, 'wholesale' => 22500,
                'name' => ['en' => 'Corsair CX650 650W 80+ Bronze PSU', 'si' => 'Corsair 650W බල සැපයුම', 'ta' => 'Corsair 650W பவர் சப்ளை'],
                'meta' => ['pc_slot' => 'psu', 'wattage' => 650],
                'serials' => ['CX650-SL-001', 'CX650-SL-002', 'CX650-SL-003'],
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
                'serials' => ['VG249-SL-001', 'VG249-SL-002', 'VG249-SL-003'],
            ],
            [
                'sku' => 'PER-LOGI-G102', 'cat' => 2, 'type' => 'standard', 'warranty' => 24, 'cost' => 5400, 'price' => 7200, 'stock' => 20,
                'name' => ['en' => 'Logitech G102 Lightsync Gaming Mouse', 'si' => 'Logitech G102 ගේමින් මවුසය', 'ta' => 'Logitech G102 கேமிங் மவுஸ்'],
                'meta' => ['pc_slot' => 'peripheral', 'wattage' => 2],
            ],
            [
                'sku' => 'SRV-TECH-LABOUR', 'cat' => 4, 'type' => 'service', 'warranty' => 0, 'cost' => 0, 'price' => 3500,
                'name' => ['en' => 'PC Assembly & Technical Service Labour', 'si' => 'පරිගණක එකලස් කිරීම සහ තාක්ෂණික සේවාව', 'ta' => 'கணினி அசெம்பிளி & தொழில்நுட்ப சேவை'],
                'meta' => [],
            ],
        ];

        $productsBySku = [];

        foreach ($catalog as $row) {
            $product = Product::create([
                'category_id' => $categories[$row['cat'] ?? 0] ?? null,
                'name' => $row['name'],
                'sku' => $row['sku'],
                'barcode' => '4798800'.str_pad((string) (count($productsBySku) + 1), 6, '0', STR_PAD_LEFT),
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
                $stock->receiveGrn([
                    'branch_id' => $owner->branch_id,
                    'supplier_id' => $nanotek->id,
                    'items' => [[
                        'product_id' => $product->id,
                        'quantity' => 0,
                        'cost_price' => $row['cost'],
                        'serials' => $row['serials'],
                    ]],
                ], $owner);
            } elseif ($row['type'] === 'standard') {
                $stock->adjust($owner->branch_id, $product, null, $row['stock'], 'ADJUST', ['note' => 'Opening stock']);
            }

            $productsBySku[$row['sku']] = $product;
        }

        // Seed 1 completed serial sale so Warranty Verifier works immediately on RTX4060-SL-202601 & RYZ7600X-SL-001
        $gpu = $productsBySku['GPU-ASUS-4060'];
        $cpu = $productsBySku['CPU-R5-7600X'];

        $sale = $checkout->checkout($owner, [
            'idempotency_key' => (string) Str::uuid(),
            'customer_id' => $kasun->id,
            'order_type' => 'retail',
            'locale' => 'en',
            'items' => [
                ['product_id' => $gpu->id, 'quantity' => 1, 'serials' => ['RTX4060-SL-202601']],
                ['product_id' => $cpu->id, 'quantity' => 1, 'serials' => ['RYZ7600X-SL-001']],
            ],
            'payments' => [
                ['method' => 'card', 'amount' => $gpu->sell_price + $cpu->sell_price],
            ],
        ]);

        // Seed 1 saved Custom PC Build Quotation ready to print or 1-click load into POS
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
        $quoteItems = [];
        $subtotal = 0;
        foreach ($quoteParts as $part) {
            $p = $productsBySku[$part['sku']];
            $line = round((float) $p->sell_price * $part['qty'], 2);
            $subtotal += $line;
            $quoteItems[] = [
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
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'customer_id' => $tharindu->id,
            'user_id' => $owner->id,
            'quote_no' => 'QTN-'.now()->format('ymd').'-0001',
            'customer_name' => $tharindu->name,
            'customer_phone' => $tharindu->phone,
            'build_title' => 'Ryzen 5 7600X + RTX 4060 32GB Gaming Rig',
            'items' => $quoteItems,
            'estimated_wattage' => 351,
            'compatibility_notes' => [],
            'subtotal' => $subtotal,
            'assembly_fee' => 3500,
            'discount' => 5000,
            'total' => $subtotal + 3500 - 5000,
            'status' => 'sent',
            'valid_until' => today()->addDays(7),
            'notes' => 'Includes BIOS update, EXPO 5200MHz setup, cable management & 2-hour OCCT burn-in.',
        ]);

        // Seed 3 Repair Bench Jobs across Kanban stages
        RepairJob::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'customer_id' => $dinesh->id,
            'user_id' => $owner->id,
            'job_no' => 'JOB-'.now()->format('ymd').'-0001',
            'customer_name' => $dinesh->name,
            'customer_phone' => $dinesh->phone,
            'device_type' => 'Laptop',
            'device_brand_model' => 'ASUS TUF Gaming F15 (FX506)',
            'device_serial' => 'M4NRCX092811',
            'accessories_received' => 'Original 180W Charger + Backpack',
            'reported_issue' => 'Overheating to 96°C in games, right cooling fan rattling loudly.',
            'diagnosis_notes' => 'Dry factory thermal paste + worn GPU fan bearing. Cleaned heatsink, applied PTM7950.',
            'status' => 'ready',
            'estimated_cost' => 11500,
            'final_cost' => 11500,
            'advance_paid' => 3000,
            'promised_date' => today()->toDateString(),
            'completed_at' => now(),
        ]);

        RepairJob::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'user_id' => $owner->id,
            'job_no' => 'JOB-'.now()->format('ymd').'-0002',
            'customer_name' => 'Shehan Jayasinghe',
            'customer_phone' => '0774455667',
            'device_type' => 'Laptop',
            'device_brand_model' => 'HP Pavilion 15-eg2000',
            'device_serial' => '5CD2184H9K',
            'accessories_received' => '65W Charger',
            'reported_issue' => 'No power after thunderstorm; charging LED blinks white.',
            'diagnosis_notes' => 'Shorted 19V MOSFET on primary power rail; awaiting BQ24780S charging IC.',
            'status' => 'waiting_parts',
            'estimated_cost' => 16500,
            'final_cost' => 16500,
            'advance_paid' => 5000,
            'promised_date' => today()->addDays(2)->toDateString(),
        ]);

        RepairJob::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'user_id' => $owner->id,
            'job_no' => 'JOB-'.now()->format('ymd').'-0003',
            'customer_name' => 'Nadeesha Fernando',
            'customer_phone' => '0718899001',
            'device_type' => 'Desktop PC',
            'device_brand_model' => 'Custom B550 / Ryzen 5 5600X Tower',
            'device_serial' => null,
            'accessories_received' => 'Tower unit only',
            'reported_issue' => 'DRAM debug LED lit yellow; no display output.',
            'diagnosis_notes' => 'Testing DIMM slots A2/B2 and CMOS battery reset.',
            'status' => 'diagnosing',
            'estimated_cost' => 4500,
            'final_cost' => 4500,
            'advance_paid' => 0,
            'promised_date' => today()->addDay()->toDateString(),
        ]);

        // Seed 1 active RMA Warranty Claim linked to the sold GPU serial
        $soldGpuSerial = SerialNumber::where('serial', 'RTX4060-SL-202601')->first();
        WarrantyClaim::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'serial_number_id' => $soldGpuSerial?->id,
            'product_id' => $gpu->id,
            'sale_id' => $sale->id,
            'customer_id' => $kasun->id,
            'supplier_id' => $epsi->id,
            'user_id' => $owner->id,
            'claim_no' => 'RMA-'.now()->format('ymd').'-0001',
            'serial_number' => 'RTX4060-SL-202601',
            'customer_name' => $kasun->name,
            'customer_phone' => $kasun->phone,
            'fault_description' => 'Intermittent DisplayPort signal drop at 180Hz under FurMark stress test.',
            'status' => 'sent_to_supplier',
            'resolution_notes' => 'Dispatched to EPSI ASUS RMA Desk with Job Ref #EP-88412.',
            'purchased_at' => today()->toDateString(),
            'warranty_expires_at' => today()->addMonths(36)->toDateString(),
        ]);

        Auth::logout();
    }
}
