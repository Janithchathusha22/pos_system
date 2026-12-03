<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Doctor;
use App\Models\Product;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Pharmacy\PharmacyGrnService;
use App\Services\TenantOnboarding;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

/**
 * Production-grade Sri Lankan Pharmacy demo dataset:
 * Login: owner@pharmacy.demo / password  (cashier@pharmacy.demo / password, manager PIN 1234)
 */
class PharmacyDemoSeeder extends Seeder
{
    public function run(TenantOnboarding $onboarding, PharmacyGrnService $grnService): void
    {
        $owner = $onboarding->onboard([
            'shop_name' => 'Suwa Pharmacy & Dispensary',
            'industry' => 'pharmacy',
            'locale' => 'en',
            'owner_name' => 'Dr. Kasun Perera',
            'email' => 'owner@pharmacy.demo',
            'password' => 'password',
            'phone' => '0112 584 210',
            'pharmacy_license_no' => 'NMRA/PH/2026/00142',
        ]);

        Auth::login($owner);

        $cashier = User::create([
            'tenant_id' => $owner->tenant_id,
            'branch_id' => $owner->branch_id,
            'name' => 'Dilini Fernando (Pharmacist)',
            'email' => 'cashier@pharmacy.demo',
            'password' => 'password',
            'locale' => 'si',
        ]);
        $cashier->assignRole('cashier');

        $categories = Category::orderBy('sort_order')->pluck('id')->all();

        $spc = Supplier::create([
            'name' => 'SPC Distribution',
            'company_name' => 'State Pharmaceuticals Corporation of Sri Lanka',
            'phone' => '0112 320 356',
            'email' => 'orders@spc.lk',
            'address' => '75 Sir Baron Jayatilaka Mawatha, Colombo 01',
            'credit_days' => 30,
        ]);

        $hemas = Supplier::create([
            'name' => 'Hemas Pharma',
            'company_name' => 'Hemas Pharmaceuticals (Pvt) Ltd',
            'phone' => '0114 731 731',
            'email' => 'sales@hemaspharma.lk',
            'address' => 'Hemas House, Braybrooke Place, Colombo 02',
            'credit_days' => 45,
        ]);

        $gsh = Supplier::create([
            'name' => 'George Steuart Health',
            'company_name' => 'George Steuart Health (Pvt) Ltd',
            'phone' => '0112 326 411',
            'email' => 'dispatch@gshealth.lk',
            'address' => 'Colombo 03',
            'credit_days' => 30,
        ]);

        Doctor::create(['name' => 'Dr. Nalin Wijesinghe', 'slmc_reg_no' => 'SLMC-24810', 'specialization' => 'General Physician', 'hospital' => 'National Hospital Colombo', 'phone' => '0771 452 890']);
        Doctor::create(['name' => 'Dr. Anoma Jayawardena', 'slmc_reg_no' => 'SLMC-31945', 'specialization' => 'Consultant Cardiologist', 'hospital' => 'Asiri Central Hospital', 'phone' => '0772 881 304']);
        Doctor::create(['name' => 'Dr. S. Ravindran', 'slmc_reg_no' => 'SLMC-19402', 'specialization' => 'Diabetologist', 'hospital' => 'Lanka Hospitals', 'phone' => '0776 310 922']);
        Doctor::create(['name' => 'Dr. Chaminda Bandara', 'slmc_reg_no' => 'SLMC-28711', 'specialization' => 'Psychiatrist', 'hospital' => 'Nawaloka Hospital', 'phone' => '0714 552 109']);

        Customer::create([
            'name' => 'Nimal Perera', 'phone' => '0771234567', 'age' => 54, 'gender' => 'male', 'nic_no' => '197214502311',
            'allergies' => 'Penicillin, Sulfa drugs', 'chronic_conditions' => 'Type 2 Diabetes, Hypertension',
            'next_refill_date' => now()->addDays(12)->toDateString(), 'credit_limit' => 25000,
        ]);
        Customer::create([
            'name' => 'Kumaran Selvam', 'phone' => '0779876543', 'age' => 41, 'gender' => 'male', 'nic_no' => '198520103452',
            'allergies' => 'NSAIDs (Ibuprofen)', 'chronic_conditions' => 'Asthma',
            'next_refill_date' => now()->addDays(20)->toDateString(), 'credit_limit' => 15000,
        ]);
        Customer::create([
            'name' => 'Malkanthi De Silva', 'phone' => '0714567890', 'age' => 66, 'gender' => 'female', 'nic_no' => '196061201189',
            'allergies' => null, 'chronic_conditions' => 'Hyperlipidemia, Gastritis',
            'next_refill_date' => now()->addDays(5)->toDateString(), 'credit_limit' => 20000,
        ]);
        Customer::create([
            'name' => 'Fathima Rizna', 'phone' => '0763321987', 'age' => 29, 'gender' => 'female', 'nic_no' => '199755402210',
            'allergies' => 'Aspirin', 'chronic_conditions' => null, 'credit_limit' => 10000,
        ]);

        $medicines = [
            // OTC + Generic pair (Paracetamol 500mg)
            ['brand' => 'Panadol', 'generic' => 'Paracetamol', 'strength' => '500mg', 'form' => 'tablet', 'rack' => 'A-01', 'schedule' => 'otc', 'cat' => 0, 'sku' => 'PAN-500', 'barcode' => '4794444000011', 'upc' => 12, 'cpb' => 8, 'cost_box' => 320, 'mrp_box' => 432, 'mrp_card' => 54, 'mrp_unit' => 4.5, 'si' => 'පැනඩෝල් 500mg', 'ta' => 'பனடோல் 500mg'],
            ['brand' => 'Cetamol', 'generic' => 'Paracetamol', 'strength' => '500mg', 'form' => 'tablet', 'rack' => 'A-02', 'schedule' => 'otc', 'cat' => 0, 'sku' => 'CET-500', 'barcode' => '4794444000028', 'upc' => 10, 'cpb' => 10, 'cost_box' => 210, 'mrp_box' => 300, 'mrp_card' => 30, 'mrp_unit' => 3.0, 'si' => 'සෙටමෝල් 500mg', 'ta' => 'செட்டமோல் 500mg'],
            ['brand' => 'Piriton', 'generic' => 'Chlorpheniramine', 'strength' => '4mg', 'form' => 'tablet', 'rack' => 'A-05', 'schedule' => 'otc', 'cat' => 0, 'sku' => 'PIR-4', 'barcode' => '4794444000035', 'upc' => 10, 'cpb' => 10, 'cost_box' => 260, 'mrp_box' => 400, 'mrp_card' => 40, 'mrp_unit' => 4.0, 'si' => 'පිරිටන් 4mg', 'ta' => 'பிரிடன் 4mg'],
            ['brand' => 'Redoxon', 'generic' => 'Ascorbic Acid (Vitamin C)', 'strength' => '1000mg', 'form' => 'tablet', 'rack' => 'A-08', 'schedule' => 'otc', 'cat' => 0, 'sku' => 'VITC-1000', 'barcode' => '4794444000042', 'upc' => 10, 'cpb' => 5, 'cost_box' => 1250, 'mrp_box' => 1750, 'mrp_card' => 350, 'mrp_unit' => 35.0, 'si' => 'විටමින් C 1000mg', 'ta' => 'விட்டமின் C 1000mg'],

            // Rx Medicines + Generic pair (Metformin 500mg)
            ['brand' => 'Amoxil', 'generic' => 'Amoxicillin', 'strength' => '500mg', 'form' => 'capsule', 'rack' => 'B-01', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'AMX-500', 'barcode' => '4794444000059', 'upc' => 10, 'cpb' => 10, 'cost_box' => 1450, 'mrp_box' => 2200, 'mrp_card' => 220, 'mrp_unit' => 22.0, 'si' => 'ඇමොක්සිසිලින් 500mg', 'ta' => 'அமோக்சிசிலின் 500mg'],
            ['brand' => 'Augmentin', 'generic' => 'Co-Amoxiclav', 'strength' => '625mg', 'form' => 'tablet', 'rack' => 'B-02', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'AUG-625', 'barcode' => '4794444000066', 'upc' => 7, 'cpb' => 2, 'cost_box' => 1680, 'mrp_box' => 2240, 'mrp_card' => 1120, 'mrp_unit' => 160.0, 'si' => 'ඔග්මෙන්ටින් 625mg', 'ta' => 'ஆக்மென்டின் 625mg'],
            ['brand' => 'Glucophage', 'generic' => 'Metformin', 'strength' => '500mg', 'form' => 'tablet', 'rack' => 'B-04', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'GLU-500', 'barcode' => '4794444000073', 'upc' => 10, 'cpb' => 10, 'cost_box' => 880, 'mrp_box' => 1300, 'mrp_card' => 130, 'mrp_unit' => 13.0, 'si' => 'ග්ලූකොෆේජ් 500mg', 'ta' => 'குளுக்கோபேஜ் 500mg'],
            ['brand' => 'Metformin SPC', 'generic' => 'Metformin', 'strength' => '500mg', 'form' => 'tablet', 'rack' => 'B-05', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'MET-500', 'barcode' => '4794444000080', 'upc' => 10, 'cpb' => 10, 'cost_box' => 420, 'mrp_box' => 650, 'mrp_card' => 65, 'mrp_unit' => 6.5, 'si' => 'මෙට්ෆෝමින් 500mg', 'ta' => 'மெட்ஃபார்மின் 500mg'],
            ['brand' => 'Losec', 'generic' => 'Omeprazole', 'strength' => '20mg', 'form' => 'capsule', 'rack' => 'B-07', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'OME-20', 'barcode' => '4794444000097', 'upc' => 10, 'cpb' => 10, 'cost_box' => 950, 'mrp_box' => 1500, 'mrp_card' => 150, 'mrp_unit' => 15.0, 'si' => 'ඔමෙප්‍රසෝල් 20mg', 'ta' => 'ஒமேப்ரஸோல் 20mg'],
            ['brand' => 'Lipitor', 'generic' => 'Atorvastatin', 'strength' => '10mg', 'form' => 'tablet', 'rack' => 'B-09', 'schedule' => 'rx', 'cat' => 1, 'sku' => 'ATO-10', 'barcode' => '4794444000103', 'upc' => 10, 'cpb' => 3, 'cost_box' => 960, 'mrp_box' => 1440, 'mrp_card' => 480, 'mrp_unit' => 48.0, 'si' => 'ඇටෝවස්ටැටින් 10mg', 'ta' => 'அடோர்வாஸ்டாடின் 10mg'],

            // Controlled Drugs (Schedule II-B)
            ['brand' => 'Xanax', 'generic' => 'Alprazolam', 'strength' => '0.25mg', 'form' => 'tablet', 'rack' => 'SAFE-1', 'schedule' => 'controlled', 'cat' => 2, 'sku' => 'ALP-025', 'barcode' => '4794444000110', 'upc' => 10, 'cpb' => 5, 'cost_box' => 1100, 'mrp_box' => 1750, 'mrp_card' => 350, 'mrp_unit' => 35.0, 'si' => 'ඇල්ප්‍රසොලැම් 0.25mg', 'ta' => 'அல்ப்ராசோலம் 0.25mg'],
            ['brand' => 'Tramadol SPC', 'generic' => 'Tramadol HCl', 'strength' => '50mg', 'form' => 'capsule', 'rack' => 'SAFE-2', 'schedule' => 'controlled', 'cat' => 2, 'sku' => 'TRM-50', 'barcode' => '4794444000127', 'upc' => 10, 'cpb' => 5, 'cost_box' => 900, 'mrp_box' => 1500, 'mrp_card' => 300, 'mrp_unit' => 30.0, 'si' => 'ට්‍රැමඩෝල් 50mg', 'ta' => 'டிராமடோல் 50mg'],
        ];

        $grnItemsValid = [];
        $grnItemsExpiryTest = [];

        foreach ($medicines as $index => $m) {
            $product = Product::create([
                'category_id' => $categories[$m['cat']] ?? null,
                'name' => ['en' => "{$m['brand']} {$m['strength']}", 'si' => $m['si'], 'ta' => $m['ta']],
                'brand_name' => $m['brand'],
                'generic_name' => $m['generic'],
                'strength' => $m['strength'],
                'dosage_form' => $m['form'],
                'rack_location' => $m['rack'],
                'drug_schedule' => $m['schedule'],
                'requires_prescription' => $m['schedule'] !== 'otc',
                'sku' => $m['sku'],
                'barcode' => $m['barcode'],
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

            // Fresh valid batch (12-18 months out) with free bonus box on first 3 items
            $grnItemsValid[] = [
                'product_id' => $product->id,
                'unit_type' => 'box',
                'paid_qty' => 4,
                'free_bonus_qty' => $index < 3 ? 1 : 0,
                'unit_cost' => $m['cost_box'],
                'mrp_per_box' => $m['mrp_box'],
                'mrp_per_card' => $m['mrp_card'],
                'mrp_per_unit' => $m['mrp_unit'],
                'batch_no' => 'B27'.str_pad((string) ($index + 10), 3, '0', STR_PAD_LEFT),
                'expiry_date' => now()->addMonths(14 + ($index % 6))->toDateString(),
            ];

            // Seed 1 expired batch, 2 <=30-day batches, and 2 <=90-day batches for immediate testing
            if ($index === 0) {
                $grnItemsExpiryTest[] = [
                    'product_id' => $product->id, 'unit_type' => 'box', 'paid_qty' => 1, 'free_bonus_qty' => 0,
                    'unit_cost' => $m['cost_box'], 'mrp_per_box' => $m['mrp_box'], 'mrp_per_card' => $m['mrp_card'], 'mrp_per_unit' => $m['mrp_unit'],
                    'batch_no' => 'EXP-2501', 'expiry_date' => now()->subDays(18)->toDateString(),
                ];
            } elseif ($index === 4 || $index === 6) {
                $grnItemsExpiryTest[] = [
                    'product_id' => $product->id, 'unit_type' => 'box', 'paid_qty' => 1, 'free_bonus_qty' => 0,
                    'unit_cost' => $m['cost_box'], 'mrp_per_box' => $m['mrp_box'], 'mrp_per_card' => $m['mrp_card'], 'mrp_per_unit' => $m['mrp_unit'],
                    'batch_no' => 'NEAR-30'.($index), 'expiry_date' => now()->addDays(15 + $index)->toDateString(),
                ];
            } elseif ($index === 2 || $index === 8) {
                $grnItemsExpiryTest[] = [
                    'product_id' => $product->id, 'unit_type' => 'box', 'paid_qty' => 2, 'free_bonus_qty' => 0,
                    'unit_cost' => $m['cost_box'], 'mrp_per_box' => $m['mrp_box'], 'mrp_per_card' => $m['mrp_card'], 'mrp_per_unit' => $m['mrp_unit'],
                    'batch_no' => 'WARN-75'.($index), 'expiry_date' => now()->addDays(65 + $index)->toDateString(),
                ];
            }
        }

        $grnService->receive([
            'branch_id' => $owner->branch_id,
            'supplier_id' => $hemas->id,
            'supplier_invoice' => 'HEM-2026-8841',
            'paid_amount' => 15000,
            'notes' => 'Opening stock with 4+1 bonus offer on OTC lines',
            'items' => $grnItemsValid,
        ], $owner);

        $grnService->receive([
            'branch_id' => $owner->branch_id,
            'supplier_id' => $spc->id,
            'supplier_invoice' => 'SPC-2026-1042',
            'paid_amount' => 0,
            'notes' => 'Prior stock batches (includes expired & near-expiry for FEFO / return testing)',
            'items' => $grnItemsExpiryTest,
        ], $owner);

        // Give GSH a small sample balance
        $gsh->update(['balance_due' => 8400]);

        Auth::logout();
    }
}
