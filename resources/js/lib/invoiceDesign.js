export const isDesignKey = (template) => typeof template === 'string' && template.startsWith('design:');

/** The saved layout of a bought or private design, or null for the built-in templates. */
export const findDesign = (templates, key) => (isDesignKey(key) ? (templates.find((tpl) => tpl.key === key)?.design ?? null) : null);

export const DESIGN_FONTS = {
    sans: "'Inter', 'Noto Sans Sinhala', 'Noto Sans Tamil', sans-serif",
    serif: "Georgia, 'Times New Roman', 'Noto Sans Sinhala', 'Noto Sans Tamil', serif",
    mono: "Consolas, 'Courier New', 'Noto Sans Sinhala', 'Noto Sans Tamil', monospace",
};

export const DEFAULT_DESIGN = {
    primary: '#0f6a5c',
    text: '#0f172a',
    paper: '#ffffff',
    header: 'split',
    font: 'sans',
    logo_size: 'md',
    title_size: 'md',
    table: 'filled',
    info: 'tint',
    totals: 'filled',
    corners: 'round',
    pad_top: 32,
    pad_bottom: 32,
    pad_side: 32,
    logo_watermark: false,
    footer_band: false,
    allow_color: true,
};

const SAMPLE_LOGO = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="90"><rect width="180" height="90" rx="10" fill="#e2e8f0"/><text x="90" y="52" text-anchor="middle" font-family="Arial" font-size="20" font-weight="700" fill="#475569">YOUR LOGO</text></svg>',
)}`;

export const SAMPLE_BRANDING = {
    business_name: 'Customer Business Name',
    heading: 'INVOICE',
    subheading: 'Business tagline',
    address: 'No. 10, Main Street, Colombo',
    phone: '077 123 4567',
    email: 'hello@example.com',
    logo_path: SAMPLE_LOGO,
    footer: 'Thank you! Come again.',
};

export const SAMPLE_INVOICE = {
    invoice_no: 'INV-0001',
    issue_date: '2026-12-26',
    due_date: '2027-01-02',
    client_name: 'Sample Customer',
    client_phone: '071 234 5678',
    items: [
        { title: 'First product', description: 'Short description', quantity: 2, unit: 'pcs', unit_price: 4500, line_total: 9000 },
        { title: 'Second product', quantity: 1, unit: 'pcs', unit_price: 2500, line_total: 2500 },
        { title: 'Service charge', quantity: 1, unit: 'job', unit_price: 3500, line_total: 3500 },
    ],
    subtotal: 15000,
    discount_amount: 1000,
    total: 14000,
};
