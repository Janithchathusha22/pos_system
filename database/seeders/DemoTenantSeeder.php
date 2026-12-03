<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\RestaurantTable;
use App\Models\User;
use App\Services\Inventory\StockService;
use App\Services\TenantOnboarding;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

/**
 * One demo shop per industry preset with Sri Lankan trilingual sample catalogs.
 * Login: owner@{industry}.demo / password  (manager PIN 1234)
 */
class DemoTenantSeeder extends Seeder
{
    public function run(TenantOnboarding $onboarding, StockService $stock): void
    {
        foreach ($this->catalogs() as $industry => $shop) {
            if ($industry === 'pharmacy') {
                continue;
            }
            $owner = $onboarding->onboard([
                'shop_name' => $shop['name'],
                'industry' => $industry,
                'locale' => $shop['locale'],
                'owner_name' => 'Demo Owner',
                'email' => "owner@{$industry}.demo",
                'password' => 'password',
                'phone' => '0112 345 678',
            ]);

            Auth::login($owner);

            $cashier = User::create([
                'tenant_id' => $owner->tenant_id,
                'branch_id' => $owner->branch_id,
                'name' => 'Demo Cashier',
                'email' => "cashier@{$industry}.demo",
                'password' => 'password',
                'locale' => 'si',
            ]);
            $cashier->assignRole('cashier');

            $categories = Category::orderBy('sort_order')->pluck('id')->all();

            foreach ($shop['products'] as $row) {
                $product = Product::create([
                    'category_id' => $categories[$row['cat'] ?? 0] ?? null,
                    'name' => $row['name'],
                    'sku' => $row['sku'],
                    'barcode' => $row['barcode'] ?? null,
                    'type' => $row['type'] ?? 'standard',
                    'base_unit' => $row['unit'] ?? 'pcs',
                    'cost_price' => $row['cost'],
                    'sell_price' => $row['price'],
                    'wholesale_price' => $row['wholesale'] ?? null,
                    'track_stock' => ! in_array($row['type'] ?? 'standard', ['service', 'recipe'], true),
                    'send_to_kitchen' => $row['kitchen'] ?? false,
                    'reorder_level' => $row['reorder'] ?? 5,
                    'warranty_months' => $row['warranty'] ?? 0,
                ]);

                foreach ($row['units'] ?? [] as $unit) {
                    $product->units()->create($unit);
                }

                foreach ($row['variants'] ?? [] as $variant) {
                    $created = $product->variants()->create($variant);
                    $stock->adjust($owner->branch_id, $product, $created->id, 6, 'ADJUST', ['note' => 'Opening stock']);
                }

                match ($product->type) {
                    'batch' => $stock->receiveGrn(['branch_id' => $owner->branch_id, 'items' => [
                        ['product_id' => $product->id, 'quantity' => 200, 'cost_price' => $row['cost'], 'batch_no' => 'B'.random_int(1000, 9999), 'expiry_date' => now()->addDays(45)->toDateString()],
                        ['product_id' => $product->id, 'quantity' => 300, 'cost_price' => $row['cost'], 'batch_no' => 'B'.random_int(1000, 9999), 'expiry_date' => now()->addYear()->toDateString()],
                    ]], $owner),
                    'serial' => $stock->receiveGrn(['branch_id' => $owner->branch_id, 'items' => [
                        ['product_id' => $product->id, 'quantity' => 0, 'cost_price' => $row['cost'], 'serials' => collect(range(1, 3))->map(fn () => (string) random_int(350000000000000, 359999999999999))->all()],
                    ]], $owner),
                    'standard', 'weighed' => $stock->adjust($owner->branch_id, $product, null, $row['stock'] ?? 50, 'ADJUST', ['note' => 'Opening stock']),
                    default => null,
                };

                if (isset($row['recipe'])) {
                    foreach ($row['recipe'] as $sku => $quantity) {
                        $product->recipeItems()->create(['ingredient_id' => Product::where('sku', $sku)->value('id'), 'quantity' => $quantity]);
                    }
                }
            }

            if (in_array('tables', $owner->tenant->features, true)) {
                foreach (['T1', 'T2', 'T3', 'T4', 'T5', 'T6'] as $index => $name) {
                    RestaurantTable::create(['branch_id' => $owner->branch_id, 'name' => $name, 'zone' => $index < 4 ? 'Indoor' : 'Garden']);
                }
            }

            Customer::create(['name' => 'Nimal Perera', 'phone' => '0771234567', 'credit_limit' => 25000]);
            Customer::create(['name' => 'Kumaran Selvam', 'phone' => '0779876543', 'credit_limit' => 10000]);

            Auth::logout();
        }
    }

    /**
     * @return array<string, array{name: string, locale: string, products: list<array<string, mixed>>}>
     */
    private function catalogs(): array
    {
        return [
            'grocery' => ['name' => 'Lanka Grocery', 'locale' => 'si', 'products' => [
                ['name' => ['en' => 'Red Rice 1kg', 'si' => 'රතු කැකුළු 1kg', 'ta' => 'சிவப்பு அரிசி 1kg'], 'sku' => 'RICE-RED', 'barcode' => '4791111000011', 'cost' => 210, 'price' => 240],
                ['name' => ['en' => 'White Sugar', 'si' => 'සුදු සීනි', 'ta' => 'வெள்ளை சீனி'], 'sku' => 'SUGAR', 'barcode' => '00001', 'type' => 'weighed', 'unit' => 'kg', 'cost' => 260, 'price' => 290, 'stock' => 80,
                    'units' => [['name' => 'bag', 'factor' => 50, 'sell_price' => 14000]]],
                ['name' => ['en' => 'Big Onion', 'si' => 'ලොකු ළූණු', 'ta' => 'பெரிய வெங்காயம்'], 'sku' => 'ONION', 'barcode' => '00002', 'type' => 'weighed', 'unit' => 'kg', 'cost' => 300, 'price' => 360, 'cat' => 1],
                ['name' => ['en' => 'Dhal (Mysore)', 'si' => 'පරිප්පු', 'ta' => 'பருப்பு'], 'sku' => 'DHAL', 'barcode' => '00003', 'type' => 'weighed', 'unit' => 'kg', 'cost' => 320, 'price' => 380, 'cat' => 2],
                ['name' => ['en' => 'Coconut Oil 1L', 'si' => 'පොල් තෙල් 1L', 'ta' => 'தேங்காய் எண்ணெய் 1L'], 'sku' => 'COCO-OIL', 'barcode' => '4792222000028', 'cost' => 720, 'price' => 820, 'cat' => 2],
                ['name' => ['en' => 'Ceylon Tea 200g', 'si' => 'ලංකා තේ 200g', 'ta' => 'இலங்கை தேநீர் 200g'], 'sku' => 'TEA-200', 'barcode' => '4793333000035', 'cost' => 480, 'price' => 560, 'cat' => 2],
            ]],
            'pharmacy' => ['name' => 'Suwa Pharmacy', 'locale' => 'en', 'products' => [
                ['name' => ['en' => 'Paracetamol 500mg', 'si' => 'පැරසිටමෝල් 500mg', 'ta' => 'பாராசிட்டமால் 500mg'], 'sku' => 'PCM-500', 'barcode' => '4794444000042', 'type' => 'batch', 'unit' => 'tablet', 'cost' => 2, 'price' => 3,
                    'units' => [['name' => 'strip', 'factor' => 10, 'sell_price' => 30], ['name' => 'box', 'factor' => 100, 'sell_price' => 280]]],
                ['name' => ['en' => 'Amoxicillin 250mg', 'si' => 'ඇමොක්සිසිලින් 250mg', 'ta' => 'அமோக்சிசிலின் 250mg'], 'sku' => 'AMX-250', 'barcode' => '4794444000059', 'type' => 'batch', 'unit' => 'capsule', 'cost' => 12, 'price' => 18,
                    'units' => [['name' => 'strip', 'factor' => 10, 'sell_price' => 175]]],
                ['name' => ['en' => 'Vitamin C 1000mg', 'si' => 'විටමින් C 1000mg', 'ta' => 'விட்டமின் C 1000mg'], 'sku' => 'VITC', 'barcode' => '4794444000066', 'type' => 'batch', 'unit' => 'tablet', 'cost' => 15, 'price' => 25],
                ['name' => ['en' => 'Baby Soap', 'si' => 'ළදරු සබන්', 'ta' => 'குழந்தை சோப்'], 'sku' => 'BSOAP', 'barcode' => '4794444000073', 'cost' => 150, 'price' => 195, 'cat' => 2],
            ]],
            'restaurant' => ['name' => 'Colombo Kitchen', 'locale' => 'en', 'products' => [
                ['name' => ['en' => 'Basmati Rice (kg)', 'si' => 'බාස්මතී සහල්', 'ta' => 'பாஸ்மதி அரிசி'], 'sku' => 'ING-RICE', 'unit' => 'kg', 'cost' => 650, 'price' => 0, 'stock' => 25],
                ['name' => ['en' => 'Chicken (kg)', 'si' => 'කුකුළු මස්', 'ta' => 'கோழி இறைச்சி'], 'sku' => 'ING-CHKN', 'unit' => 'kg', 'cost' => 1400, 'price' => 0, 'stock' => 15],
                ['name' => ['en' => 'Chicken Rice & Curry', 'si' => 'කුකුළු මස් බත් සහ කරි', 'ta' => 'கோழிக் கறி சோறு'], 'sku' => 'RC-CHKN', 'type' => 'recipe', 'cost' => 450, 'price' => 950, 'kitchen' => true, 'recipe' => ['ING-RICE' => 0.25, 'ING-CHKN' => 0.15]],
                ['name' => ['en' => 'Chicken Kottu', 'si' => 'කුකුළු කොත්තු', 'ta' => 'கோழிக் கொத்து'], 'sku' => 'KT-CHKN', 'type' => 'recipe', 'cost' => 500, 'price' => 1100, 'kitchen' => true, 'cat' => 1, 'recipe' => ['ING-CHKN' => 0.12]],
                ['name' => ['en' => 'Cheese Kottu', 'si' => 'චීස් කොත්තු', 'ta' => 'சீஸ் கொத்து'], 'sku' => 'KT-CHS', 'type' => 'recipe', 'cost' => 600, 'price' => 1450, 'kitchen' => true, 'cat' => 1],
                ['name' => ['en' => 'Fresh Lime Juice', 'si' => 'දෙහි යුෂ', 'ta' => 'எலுமிச்சை சாறு'], 'sku' => 'BV-LIME', 'type' => 'recipe', 'cost' => 80, 'price' => 350, 'kitchen' => true, 'cat' => 2],
                ['name' => ['en' => 'Coca-Cola 400ml', 'si' => 'කොකා කෝලා 400ml', 'ta' => 'கோகா கோலா 400ml'], 'sku' => 'BV-COKE', 'barcode' => '5449000000996', 'cost' => 180, 'price' => 300, 'cat' => 2],
            ]],
            'phone' => ['name' => 'Smart Mobile Hub', 'locale' => 'en', 'products' => [
                ['name' => ['en' => 'Samsung Galaxy A55', 'si' => 'සැම්සුන් ගැලැක්සි A55', 'ta' => 'சாம்சங் கேலக்ஸி A55'], 'sku' => 'SM-A55', 'barcode' => '8806095000001', 'type' => 'serial', 'cost' => 118000, 'price' => 134900, 'warranty' => 12, 'reorder' => 1],
                ['name' => ['en' => 'Redmi Note 14', 'si' => 'රෙඩ්මි නෝට් 14', 'ta' => 'ரெட்மி நோட் 14'], 'sku' => 'RN-14', 'barcode' => '6941812000002', 'type' => 'serial', 'cost' => 62000, 'price' => 72500, 'warranty' => 12, 'reorder' => 1],
                ['name' => ['en' => 'Type-C Fast Charger', 'si' => 'Type-C චාජරය', 'ta' => 'Type-C சார்ஜர்'], 'sku' => 'ACC-CHG', 'barcode' => '6900000000003', 'cost' => 1800, 'price' => 3500, 'cat' => 1, 'warranty' => 3],
                ['name' => ['en' => 'Screen Repair Service', 'si' => 'තිර අලුත්වැඩියාව', 'ta' => 'திரை பழுதுபார்ப்பு'], 'sku' => 'SRV-SCR', 'type' => 'service', 'cost' => 0, 'price' => 4500, 'cat' => 1],
            ]],
            'clothing' => ['name' => 'Kandy Fashion', 'locale' => 'si', 'products' => [
                ['name' => ['en' => 'Linen Shirt', 'si' => 'ලිනන් කමිසය', 'ta' => 'லினன் சட்டை'], 'sku' => 'LS-01', 'type' => 'variant', 'cost' => 2200, 'price' => 3990, 'variants' => [
                    ['options' => ['size' => 'M', 'color' => 'White'], 'sku' => 'LS-01-M-WH', 'barcode' => '2000000100018', 'sell_price' => 3990],
                    ['options' => ['size' => 'L', 'color' => 'White'], 'sku' => 'LS-01-L-WH', 'barcode' => '2000000100025', 'sell_price' => 3990],
                    ['options' => ['size' => 'M', 'color' => 'Blue'], 'sku' => 'LS-01-M-BL', 'barcode' => '2000000100032', 'sell_price' => 3990],
                    ['options' => ['size' => 'XL', 'color' => 'Blue'], 'sku' => 'LS-01-XL-BL', 'barcode' => '2000000100049', 'sell_price' => 4290],
                ]],
                ['name' => ['en' => 'Batik Saree', 'si' => 'බතික් සාරිය', 'ta' => 'பத்திக் சேலை'], 'sku' => 'BS-01', 'barcode' => '4795555000011', 'cost' => 6500, 'price' => 11500, 'cat' => 1],
            ]],
            'hardware' => ['name' => 'Galle Hardware', 'locale' => 'ta', 'products' => [
                ['name' => ['en' => 'Cement 50kg', 'si' => 'සිමෙන්ති 50kg', 'ta' => 'சீமெந்து 50kg'], 'sku' => 'CEM-50', 'barcode' => '4796666000018', 'unit' => 'bag', 'cost' => 2350, 'price' => 2600, 'wholesale' => 2480, 'stock' => 120],
                ['name' => ['en' => 'PVC Pipe 1/2"', 'si' => 'PVC බට 1/2"', 'ta' => 'PVC குழாய் 1/2"'], 'sku' => 'PVC-05', 'unit' => 'ft', 'cost' => 35, 'price' => 52, 'cat' => 2, 'stock' => 600,
                    'units' => [['name' => 'length', 'factor' => 20, 'sell_price' => 980]]],
                ['name' => ['en' => 'Claw Hammer', 'si' => 'මිටිය', 'ta' => 'சுத்தியல்'], 'sku' => 'HAM-01', 'barcode' => '4796666000025', 'cost' => 950, 'price' => 1450, 'cat' => 1],
            ]],
            'supermarket' => ['name' => 'Ceylon Super', 'locale' => 'en', 'products' => [
                ['name' => ['en' => 'Fresh Milk 1L', 'si' => 'නැවුම් කිරි 1L', 'ta' => 'புதிய பால் 1L'], 'sku' => 'MILK-1L', 'barcode' => '4797777000015', 'type' => 'batch', 'cost' => 420, 'price' => 495, 'cat' => 1],
                ['name' => ['en' => 'Carrot', 'si' => 'කැරට්', 'ta' => 'கேரட்'], 'sku' => 'CARROT', 'barcode' => '00010', 'type' => 'weighed', 'unit' => 'kg', 'cost' => 380, 'price' => 450],
                ['name' => ['en' => 'Dish Wash Liquid', 'si' => 'පිඟන් සෝදන දියර', 'ta' => 'பாத்திரம் கழுவும் திரவம்'], 'sku' => 'DISH-500', 'barcode' => '4797777000022', 'cost' => 310, 'price' => 375, 'cat' => 2],
            ]],
            'hotel' => ['name' => 'Ella Villa Resort', 'locale' => 'en', 'products' => [
                ['name' => ['en' => 'Sri Lankan Breakfast', 'si' => 'ශ්‍රී ලාංකේය උදෑසන ආහාරය', 'ta' => 'இலங்கை காலை உணவு'], 'sku' => 'BF-SL', 'type' => 'recipe', 'cost' => 700, 'price' => 2200, 'kitchen' => true],
                ['name' => ['en' => 'Lion Lager 625ml', 'si' => 'ලයන් ලාගර් 625ml', 'ta' => 'லயன் லாகர் 625ml'], 'sku' => 'MB-LION', 'barcode' => '4798888000012', 'cost' => 650, 'price' => 1200, 'cat' => 1],
                ['name' => ['en' => 'Airport Transfer', 'si' => 'ගුවන්තොටුපළ ප්‍රවාහනය', 'ta' => 'விமான நிலைய போக்குவரத்து'], 'sku' => 'SV-AIR', 'type' => 'service', 'cost' => 0, 'price' => 18000, 'cat' => 2],
            ]],
        ];
    }
}
