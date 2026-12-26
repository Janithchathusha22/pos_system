<?php

/*
|--------------------------------------------------------------------------
| Standalone Invoice Studio Plans, Presets & Visual Themes
|--------------------------------------------------------------------------
|
| Powers the standalone ALTRIX Invoice Studio (usable without a POS shop)
| and shares templates & color palettes with the in-shop invoice customizer.
|
*/

return [

    'plans' => [
        'free' => [
            'code' => 'free',
            'name' => 'Free Starter',
            'invoice_limit' => 3,
            'duration_days' => null,
            'price_lkr' => 0,
            'badge' => 'Free Forever',
            'featured' => false,
            'description' => 'Try ALTRIX Invoice Studio with 3 customized invoices completely free.',
            'features' => [
                '3 Customized Invoices Free',
                'All 5 Templates & Unlimited Colors',
                'Logo, Banner & Signature Upload',
                'A4 PDF Print & WhatsApp Share',
            ],
        ],
        'starter_100' => [
            'code' => 'starter_100',
            'name' => 'Starter 100',
            'invoice_limit' => 100,
            'duration_days' => 30,
            'price_lkr' => 500,
            'badge' => 'Freelancer Pick',
            'featured' => false,
            'description' => 'Perfect for photographers, designers & growing freelancers.',
            'features' => [
                '100 Invoices / 30 Days',
                'All 5 Templates & Custom Color Themes',
                'Photography & Freelancer Presets',
                'Client Online Share Links & WhatsApp',
            ],
        ],
        'pro_300' => [
            'code' => 'pro_300',
            'name' => 'Pro 300',
            'invoice_limit' => 300,
            'duration_days' => 30,
            'price_lkr' => 1000,
            'badge' => 'Most Popular',
            'featured' => true,
            'description' => 'Ideal for studios, bridal teams, contractors & active sellers.',
            'features' => [
                '300 Invoices / 30 Days',
                'Priority Bank Slip Activation',
                'Saved Client & Invoice History',
                'Advance & Balance Due Tracking',
            ],
        ],
        'business_1000' => [
            'code' => 'business_1000',
            'name' => 'Business 1000',
            'invoice_limit' => 1000,
            'duration_days' => 30,
            'price_lkr' => 2500,
            'badge' => 'High Volume',
            'featured' => false,
            'description' => 'High-volume monthly invoicing for agencies & wholesale teams.',
            'features' => [
                '1,000 Invoices / 30 Days',
                'Unlimited Drafts & Custom Branding',
                'Multi-Language (EN / සිං / தமிழ்)',
                'Priority WhatsApp Support',
            ],
        ],
    ],

    'professions' => [
        'photography' => [
            'key' => 'photography',
            'label' => 'Photography & Video',
            'icon' => '📸',
            'default_heading' => 'PHOTOGRAPHY INVOICE',
            'default_color' => '#0f172a',
            'default_template' => 'studio',
            'show_event_fields' => true,
            'sample_items' => [
                ['title' => 'Full-Day Wedding Photography Coverage', 'description' => '2 photographers · 8 hours coverage', 'quantity' => 1, 'unit' => 'pkg', 'unit_price' => 65000],
                ['title' => 'Fine Art 12x30 Story Album', 'description' => '40-page matte laminated layout', 'quantity' => 1, 'unit' => 'pcs', 'unit_price' => 35000],
                ['title' => 'Drone Aerial Highlights', 'description' => '4K edited highlight clip', 'quantity' => 1, 'unit' => 'pkg', 'unit_price' => 18000],
            ],
        ],
        'design' => [
            'key' => 'design',
            'label' => 'Design, Web & IT',
            'icon' => '🎨',
            'default_heading' => 'CREATIVE & IT INVOICE',
            'default_color' => '#4338ca',
            'default_template' => 'modern',
            'show_event_fields' => false,
            'sample_items' => [
                ['title' => 'Brand Identity & Logo Package', 'description' => '3 concepts, source files & brand guide', 'quantity' => 1, 'unit' => 'pkg', 'unit_price' => 25000],
                ['title' => 'Social Media Post Design', 'description' => 'Instagram / Facebook carousel pack', 'quantity' => 10, 'unit' => 'pcs', 'unit_price' => 1500],
            ],
        ],
        'bridal' => [
            'key' => 'bridal',
            'label' => 'Bridal & Events',
            'icon' => '💄',
            'default_heading' => 'EVENT & BRIDAL INVOICE',
            'default_color' => '#be123c',
            'default_template' => 'studio',
            'show_event_fields' => true,
            'sample_items' => [
                ['title' => 'Bridal Dressing & Hair Styling', 'description' => 'Includes trial consultation', 'quantity' => 1, 'unit' => 'pkg', 'unit_price' => 55000],
                ['title' => 'Retinue Makeup & Dressing', 'description' => 'Per bridesmaid / flower girl', 'quantity' => 3, 'unit' => 'pax', 'unit_price' => 8500],
            ],
        ],
        'contractor' => [
            'key' => 'contractor',
            'label' => 'Technician & Contractor',
            'icon' => '🔧',
            'default_heading' => 'SERVICE & LABOUR INVOICE',
            'default_color' => '#b45309',
            'default_template' => 'bold',
            'show_event_fields' => false,
            'sample_items' => [
                ['title' => 'Site Inspection & Installation', 'description' => 'Standard service call & labour', 'quantity' => 1, 'unit' => 'job', 'unit_price' => 12000],
                ['title' => 'Materials & Hardware Supplies', 'description' => 'Cables, fittings & accessories', 'quantity' => 1, 'unit' => 'lot', 'unit_price' => 18500],
            ],
        ],
        'online_seller' => [
            'key' => 'online_seller',
            'label' => 'Online Store & Seller',
            'icon' => '🛍️',
            'default_heading' => 'SALES INVOICE',
            'default_color' => '#0f6a5c',
            'default_template' => 'classic',
            'show_event_fields' => false,
            'sample_items' => [
                ['title' => 'Curated Gift Box — Premium Edition', 'description' => 'Custom ribbon & message card', 'quantity' => 2, 'unit' => 'pcs', 'unit_price' => 4500],
                ['title' => 'Islandwide Courier Delivery', 'description' => '1–2 working days tracked delivery', 'quantity' => 1, 'unit' => 'pcs', 'unit_price' => 450],
            ],
        ],
        'general' => [
            'key' => 'general',
            'label' => 'General Business',
            'icon' => '📄',
            'default_heading' => 'OFFICIAL INVOICE',
            'default_color' => '#0f6a5c',
            'default_template' => 'classic',
            'show_event_fields' => false,
            'sample_items' => [
                ['title' => 'Professional Consultation', 'description' => 'Standard session / service', 'quantity' => 1, 'unit' => 'hrs', 'unit_price' => 7500],
                ['title' => 'Project Delivery & Documentation', 'description' => 'Final handover files', 'quantity' => 1, 'unit' => 'pcs', 'unit_price' => 12500],
            ],
        ],
    ],

    'templates' => [
        'classic' => ['key' => 'classic', 'name' => 'Classic Pro', 'desc' => 'Balanced top bar, crisp bordered table & timeless business layout.'],
        'modern' => ['key' => 'modern', 'name' => 'Modern Banner', 'desc' => 'Full-width colored header with floating rounded summary cards.'],
        'studio' => ['key' => 'studio', 'name' => 'Creative Studio', 'desc' => 'Built for photographers & events with cover photo & balance strip.'],
        'minimal' => ['key' => 'minimal', 'name' => 'Minimal Executive', 'desc' => 'Clean editorial typography with subtle accent rules & whitespace.'],
        'bold' => ['key' => 'bold', 'name' => 'Bold Corporate', 'desc' => 'Strong side accent stripe, high-contrast header & total card.'],
    ],

    'header_styles' => [
        'solid' => ['key' => 'solid', 'name' => 'Solid Color'],
        'soft' => ['key' => 'soft', 'name' => 'Soft Tint'],
        'dark' => ['key' => 'dark', 'name' => 'Midnight Dark'],
        'minimal' => ['key' => 'minimal', 'name' => 'Clean White'],
    ],

    'color_palettes' => [
        ['hex' => '#0f6a5c', 'name' => 'ALTRIX Emerald'],
        ['hex' => '#0f172a', 'name' => 'Midnight Noir'],
        ['hex' => '#1d4ed8', 'name' => 'Royal Blue'],
        ['hex' => '#4338ca', 'name' => 'Indigo Studio'],
        ['hex' => '#7c3aed', 'name' => 'Creative Violet'],
        ['hex' => '#be123c', 'name' => 'Rose Crimson'],
        ['hex' => '#9f1239', 'name' => 'Velvet Wine'],
        ['hex' => '#b45309', 'name' => 'Warm Amber'],
        ['hex' => '#d97706', 'name' => 'Gold Ochre'],
        ['hex' => '#047857', 'name' => 'Forest Green'],
        ['hex' => '#0e7490', 'name' => 'Ocean Teal'],
        ['hex' => '#334155', 'name' => 'Executive Slate'],
    ],

    // Used until a super admin saves an account at /admin/bank-account. No sample number here: users would pay to it.
    'bank_payment' => [
        'bank_name' => env('INVOICE_BANK_NAME'),
        'account_name' => env('INVOICE_ACCOUNT_NAME'),
        'account_number' => env('INVOICE_ACCOUNT_NUMBER'),
        'branch' => env('INVOICE_BANK_BRANCH'),
        'whatsapp' => env('INVOICE_WHATSAPP_NUMBER', '94783356601'),
    ],

];
