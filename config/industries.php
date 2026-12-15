<?php

/*
|--------------------------------------------------------------------------
| Industry Presets & Feature-Flag Engine
|--------------------------------------------------------------------------
|
| Selecting a preset during onboarding copies its feature flags and default
| settings onto the tenant. Features drive the POS UI, inventory schema and
| checkout pipeline hooks; owners can later toggle them individually.
|
*/

return [

    'features' => [
        'computer' => 'Computer Shop Suite (PC Builder, Repair Jobs, Warranty & RMA)',
        'pharmacy' => 'Clinical Pharmacy Suite (Rx, Controlled Drugs, Dosage Labels)',
        'vehicle_rental' => 'Vehicle Fleet & Rental Agreements (Daily/KM billing, Deposits & Returns)',
        'gym' => 'Gym & Fitness Suite (Members, Payment Reminders, Schedules, IoT Fingerprint)',
        'tables' => 'Restaurant floor map & table orders',
        'kitchen' => 'Kitchen Order Tickets (KOT) & Kitchen Display (KDS)',
        'service_charge' => 'Service charge on bills',
        'recipes' => 'Recipe / BOM ingredient deduction',
        'batches' => 'Batch & expiry tracking (FEFO)',
        'serials' => 'IMEI / serial number tracking',
        'variants' => 'Size × colour variant matrix',
        'weighed_items' => 'Loose items & weighed EAN-13 barcodes',
        'multi_unit' => 'Multi-unit conversions (box/strip/tablet, bag/kg)',
        'credit_ledger' => 'Customer credit (khata) accounts',
        'loyalty' => 'Customer loyalty points',
        'wholesale_price' => 'Wholesale pricing tier',
    ],

    'presets' => [

        'computer' => [
            'features' => ['computer', 'serials', 'credit_ledger', 'wholesale_price'],
            'settings' => ['vat_rate' => 0],
            'categories' => [
                ['en' => 'Processors & Motherboards', 'si' => 'ප්‍රොසෙසර් සහ මදර්බෝඩ්', 'ta' => 'செயலிகள் & மதர்போர்டுகள்'],
                ['en' => 'Graphics Cards & RAM', 'si' => 'ග්‍රැෆික් කාඩ් සහ RAM', 'ta' => 'கிராபிக்ஸ் கார்டுகள் & RAM'],
                ['en' => 'Storage, PSU & Casing', 'si' => 'SSD, බල සැපයුම් සහ කේසින්', 'ta' => 'சேமிப்பகம், PSU & கேசிங்'],
                ['en' => 'Laptops & Monitors', 'si' => 'ලැප්ටොප් සහ මොනිටර්', 'ta' => 'மடிக்கணினிகள் & மானிட்டர்கள்'],
                ['en' => 'Accessories & Repairs', 'si' => 'උපාංග සහ අලුත්වැඩියා', 'ta' => 'துணைக்கருவிகள் & பழுதுபார்ப்பு'],
            ],
        ],

        'restaurant' => [
            'features' => ['tables', 'kitchen', 'service_charge', 'recipes'],
            'settings' => ['service_charge_rate' => 10],
            'categories' => [
                ['en' => 'Rice & Curry', 'si' => 'බත් සහ කරි', 'ta' => 'சோறும் கறியும்'],
                ['en' => 'Kottu', 'si' => 'කොත්තු', 'ta' => 'கொத்து'],
                ['en' => 'Beverages', 'si' => 'පාන වර්ග', 'ta' => 'பானங்கள்'],
            ],
        ],

        'hotel' => [
            'features' => ['tables', 'kitchen', 'service_charge', 'recipes', 'credit_ledger'],
            'settings' => ['service_charge_rate' => 10],
            'categories' => [
                ['en' => 'Restaurant', 'si' => 'ආපනශාලාව', 'ta' => 'உணவகம்'],
                ['en' => 'Mini Bar', 'si' => 'මිනි බාර්', 'ta' => 'மினி பார்'],
                ['en' => 'Services', 'si' => 'සේවා', 'ta' => 'சேவைகள்'],
            ],
        ],

        'pharmacy' => [
            'features' => ['pharmacy', 'batches', 'multi_unit', 'credit_ledger'],
            'settings' => [],
            'categories' => [
                ['en' => 'Medicines (OTC)', 'si' => 'ඖෂධ (OTC)', 'ta' => 'மருந்துகள் (OTC)'],
                ['en' => 'Prescription (Rx)', 'si' => 'වෛද්‍ය නිර්දේශිත (Rx)', 'ta' => 'மருத்துவர் பரிந்துரை (Rx)'],
                ['en' => 'Controlled Drugs', 'si' => 'පාලිත ඖෂධ', 'ta' => 'கட்டுப்படுத்தப்பட்ட மருந்துகள்'],
                ['en' => 'Personal & Baby Care', 'si' => 'පුද්ගලික සහ ළදරු සත්කාර', 'ta' => 'தனிப்பட்ட & குழந்தை பராமரிப்பு'],
            ],
        ],

        'grocery' => [
            'features' => ['weighed_items', 'multi_unit', 'credit_ledger'],
            'settings' => [],
            'categories' => [
                ['en' => 'Rice & Grains', 'si' => 'සහල් සහ ධාන්‍ය', 'ta' => 'அரிசி மற்றும் தானியங்கள்'],
                ['en' => 'Vegetables', 'si' => 'එළවළු', 'ta' => 'காய்கறிகள்'],
                ['en' => 'Dry Goods', 'si' => 'වියළි භාණ්ඩ', 'ta' => 'உலர் பொருட்கள்'],
            ],
        ],

        'clothing' => [
            'features' => ['variants', 'loyalty'],
            'settings' => [],
            'categories' => [
                ['en' => 'Men', 'si' => 'පිරිමි', 'ta' => 'ஆண்கள்'],
                ['en' => 'Women', 'si' => 'කාන්තා', 'ta' => 'பெண்கள்'],
                ['en' => 'Kids', 'si' => 'ළමා', 'ta' => 'குழந்தைகள்'],
            ],
        ],

        'phone' => [
            'features' => ['serials', 'credit_ledger'],
            'settings' => [],
            'categories' => [
                ['en' => 'Smartphones', 'si' => 'ස්මාර්ට් දුරකථන', 'ta' => 'திறன்பேசிகள்'],
                ['en' => 'Accessories', 'si' => 'උපාංග', 'ta' => 'துணைக்கருவிகள்'],
            ],
        ],

        'supermarket' => [
            'features' => ['weighed_items', 'multi_unit', 'loyalty', 'batches'],
            'settings' => ['sscl_rate' => 2.5],
            'categories' => [
                ['en' => 'Fresh Produce', 'si' => 'නැවුම් නිෂ්පාදන', 'ta' => 'புதிய விளைபொருட்கள்'],
                ['en' => 'Dairy', 'si' => 'කිරි නිෂ්පාදන', 'ta' => 'பால் பொருட்கள்'],
                ['en' => 'Household', 'si' => 'ගෘහ භාණ්ඩ', 'ta' => 'வீட்டுப் பொருட்கள்'],
            ],
        ],

        'hardware' => [
            'features' => ['multi_unit', 'credit_ledger', 'wholesale_price'],
            'settings' => [],
            'categories' => [
                ['en' => 'Building Materials', 'si' => 'ගොඩනැගිලි ද්‍රව්‍ය', 'ta' => 'கட்டுமானப் பொருட்கள்'],
                ['en' => 'Tools', 'si' => 'මෙවලම්', 'ta' => 'கருவிகள்'],
                ['en' => 'Plumbing & Electrical', 'si' => 'ජලනල සහ විදුලි', 'ta' => 'குழாய் மற்றும் மின்சாரம்'],
            ],
        ],

        'agriculture' => [
            'features' => ['batches', 'weighed_items', 'multi_unit', 'credit_ledger', 'wholesale_price'],
            'settings' => [],
            'categories' => [
                ['en' => 'Fertilizers & Soil', 'si' => 'පොහොර සහ පස', 'ta' => 'உரங்கள் & மண்'],
                ['en' => 'Seeds & Plants', 'si' => 'බීජ සහ පැළ', 'ta' => 'விதைகள் & நாற்றுகள்'],
                ['en' => 'Agro-Chemicals & Pesticides', 'si' => 'කෘෂි රසායනික', 'ta' => 'விவசாய இரசாயனங்கள்'],
                ['en' => 'Farm Tools & Irrigation', 'si' => 'ගොවි උපකරණ සහ ජලසම්පාදන', 'ta' => 'விவசாயக் கருவிகள் & நீர்ப்பாசனம்'],
                ['en' => 'Animal Feed', 'si' => 'සත්ව ආහාර', 'ta' => 'கால்நடை தீவனம்'],
            ],
        ],

        'vehicle' => [
            'features' => ['vehicle_rental', 'serials', 'credit_ledger', 'wholesale_price'],
            'settings' => [],
            'categories' => [
                ['en' => 'Spare Parts & Filters', 'si' => 'අමතර කොටස් සහ ෆිල්ටර්', 'ta' => 'உதிரி பாகங்கள் & வடிகட்டிகள்'],
                ['en' => 'Engine Oils & Lubricants', 'si' => 'එන්ජින් තෙල් සහ ලිහිසි තෙල්', 'ta' => 'என்ஜின் எண்ணெய் & மசகு'],
                ['en' => 'Batteries & Tyres', 'si' => 'බැටරි සහ ටයර්', 'ta' => 'பேட்டரிகள் & டயர்கள்'],
                ['en' => 'Vehicle Accessories', 'si' => 'වාහන උපාංග', 'ta' => 'வாகன துணைக்கருவிகள்'],
                ['en' => 'Rentals & Services', 'si' => 'වාහන කුලී සහ සේවා', 'ta' => 'வாகன வாடகை & சேவைகள்'],
            ],
        ],

        'gym' => [
            'features' => ['gym', 'credit_ledger', 'loyalty'],
            'settings' => [],
            'categories' => [
                ['en' => 'Memberships & Passes', 'si' => 'සාමාජිකත්ව සහ දෛනික පාස්', 'ta' => 'உறுப்பினர் & தினசரி பாஸ்'],
                ['en' => 'Supplements & Protein', 'si' => 'ප්‍රෝටීන් සහ අතිරේක ආහාර', 'ta' => 'புரோட்டீன் & ஊட்டச்சத்து'],
                ['en' => 'Personal Training', 'si' => 'පුද්ගලික පුහුණු සේවා', 'ta' => 'தனிப்பட்ட பயிற்சி'],
                ['en' => 'Gym Gear & Apparel', 'si' => 'ව්‍යායාම උපකරණ සහ ඇඳුම්', 'ta' => 'ஜிம் உபகரணங்கள் & ஆடைகள்'],
                ['en' => 'Energy Drinks & Water', 'si' => 'ශක්තිජනක පාන සහ ජලය', 'ta' => 'ஆற்றல் பானங்கள் & நீர்'],
            ],
        ],
    ],

    'locales' => ['en' => 'English', 'si' => 'සිංහල', 'ta' => 'தமிழ்'],

    'product_types' => ['standard', 'batch', 'serial', 'variant', 'weighed', 'recipe', 'service'],
];
