const LOGO_HEIGHT = { sm: 40, md: 64, lg: 96 };
const TITLE_SIZE = { sm: 18, md: 26, lg: 36 };

/** Black or white, whichever is readable on the given background. */
export function readableOn(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16) || 0);
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#0f172a' : '#ffffff';
}

/** Header of a super admin design, always filled with the user's own logo and details. */
export default function DesignHeader({ design, primary, branding, invoice, heading, showLogo, t }) {
    const isBand = design.header === 'band';
    const color = isBand ? readableOn(primary) : design.text;
    const accent = isBand ? color : primary;
    // Long titles such as "COMPUTER & HARDWARE INVOICE" get smaller, so they stay inside the page.
    const titleSize = (TITLE_SIZE[design.title_size] ?? TITLE_SIZE.md) * (heading.length > 24 ? 0.65 : heading.length > 14 ? 0.8 : 1);

    const logo = showLogo && (
        <img
            src={branding.logo_path}
            alt={branding.business_name}
            style={{ height: LOGO_HEIGHT[design.logo_size] ?? LOGO_HEIGHT.md, maxWidth: 220, objectFit: 'contain', flexShrink: 0 }}
        />
    );
    const contacts = [branding.phone, branding.email, branding.website, branding.tax_no].filter(Boolean).join('  ·  ');
    const business = (
        <div>
            <div className="text-xl font-extrabold leading-tight">{branding.business_name}</div>
            {branding.subheading && <div className="mt-0.5 text-xs font-semibold opacity-80">{branding.subheading}</div>}
            {branding.address && <div className="mt-1 whitespace-pre-line text-[11px] opacity-80">{branding.address}</div>}
            {contacts && <div className="mt-0.5 text-[11px] opacity-80">{contacts}</div>}
        </div>
    );
    const title = (
        <div>
            <div className="font-black uppercase leading-tight tracking-wide" style={{ color: accent, fontSize: titleSize }}>
                {heading}
            </div>
            <div className="mt-1.5 text-sm font-bold">{invoice.invoice_no}</div>
            {invoice.issue_date && (
                <div className="text-[11px] opacity-80">
                    {t('Date')}: {invoice.issue_date}
                </div>
            )}
        </div>
    );

    // For artwork that already contains the business name and logo.
    if (design.header === 'compact') {
        return (
            <div className="mb-5 text-right" style={{ color }}>
                {title}
            </div>
        );
    }

    if (design.header === 'centered') {
        return (
            <div className="mb-6 flex flex-col items-center gap-3 border-b-2 pb-5 text-center" style={{ color, borderColor: primary }}>
                {logo}
                {business}
                {title}
            </div>
        );
    }

    const boxStyle = isBand
        ? { color, backgroundColor: primary, padding: '24px 28px', borderRadius: design.corners === 'round' ? 16 : 0 }
        : { color };
    const left = (
        <div className="flex min-w-0 flex-1 items-start gap-4">
            {design.header !== 'logo_right' && logo}
            {design.header === 'logo_right' ? title : business}
        </div>
    );
    const right =
        design.header === 'logo_right' ? (
            <div className="flex max-w-[50%] flex-col items-end gap-2 text-right">
                {logo}
                {business}
            </div>
        ) : (
            <div className="max-w-[45%] text-right">{title}</div>
        );

    return (
        <div className="mb-6 flex items-start justify-between gap-6" style={boxStyle}>
            {left}
            {right}
        </div>
    );
}
