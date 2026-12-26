import { DEFAULT_DESIGN, DESIGN_FONTS, isDesignKey } from '../lib/invoiceDesign';
import { num } from '../lib/util';
import DesignHeader, { readableOn } from './DesignHeader';

function hexToRgba(hex, alpha = 0.1) {
    if (!hex || typeof hex !== 'string') {
        return `rgba(15, 106, 92, ${alpha})`;
    }
    let clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
        clean = clean.split('').map((c) => c + c).join('');
    }
    if (clean.length !== 6) {
        return `rgba(15, 106, 92, ${alpha})`;
    }
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Shared production A4 invoice renderer used by:
 *  - POS Shop A4 Invoices & Live Preview (Receipt.jsx / Settings/Shop.jsx)
 *  - Standalone ALTRIX Invoice Studio (Builder, Show, Branding, Showcase, PublicView)
 *
 * Supports 5 templates: classic | modern | studio | minimal | bold
 * and super admin designs: template "design:ID" with the saved layout in branding.design
 * Supports 4 header styles: solid | soft | dark | minimal
 * Supports 3 custom images: logo_path, header_image_path, signature_image_path
 */
export default function InvoiceCanvas({
    invoice = {},
    branding = {},
    locale = 'en',
    forPrint = false,
    watermarkText = null,
    t = (key) => key,
}) {
    const design = isDesignKey(branding.template) && branding.design ? { ...DEFAULT_DESIGN, ...branding.design } : null;
    const ownColor = branding.primary_color || branding.accent_color;
    const primary = design && (!design.allow_color || !ownColor) ? design.primary : ownColor || '#0f6a5c';
    // A design that is no longer available falls back to the classic template.
    const template = design ? 'design' : isDesignKey(branding.template) ? 'classic' : branding.template || 'modern';
    const headerStyle = branding.header_style || 'solid';
    const currency = invoice.currency || branding.currency || 'LKR';
    const softTint = hexToRgba(primary, 0.08);
    const borderTint = hexToRgba(primary, 0.24);

    const showLogo = branding.show_logo !== false && Boolean(branding.logo_path);
    const showHeaderImage = branding.show_header_image !== false && Boolean(branding.header_image_path);
    const showSignature = Boolean(branding.show_signature);
    const showCustomer = branding.show_customer !== false;
    const showCashier = branding.show_cashier !== false;
    const showBank = branding.show_bank_details !== false && Boolean(branding.bank_details?.trim());

    const businessName = branding.business_name || 'ALTRIX Studio';
    const heading = invoice.heading || branding.heading || 'INVOICE';
    const subheading = branding.subheading || '';
    const address = branding.address || '';
    const phone = branding.phone || '';
    const email = branding.email || '';
    const website = branding.website || '';
    const taxNo = branding.tax_no || '';
    const terms = invoice.terms || branding.terms || '';
    const footer = branding.footer || '';
    const notes = invoice.notes || '';

    const items = invoice.items ?? [];
    const payments = invoice.payments ?? [];
    const subtotal = Number(invoice.subtotal ?? 0);
    const discountAmount = Number(invoice.discount_amount ?? invoice.discount ?? 0);
    const serviceCharge = Number(invoice.service_charge ?? 0);
    const vatAmount = Number(invoice.vat ?? 0);
    const ssclAmount = Number(invoice.sscl ?? 0);
    const taxRate = Number(invoice.tax_rate ?? 0);
    const taxAmount = Number(invoice.tax_amount ?? 0);
    const total = Number(invoice.total ?? 0);
    const advancePaid = Number(invoice.advance_paid ?? 0);
    const balanceDue = invoice.balance_due !== undefined ? Number(invoice.balance_due) : Math.max(0, total - advancePaid);
    const change = Number(invoice.change ?? 0);
    const creditBalance = Number(invoice.customer_balance ?? 0);

    const areaClass = forPrint ? '' : 'print-area ';

    const getHeaderColors = () => {
        if (headerStyle === 'dark') {
            return { bg: '#0f172a', text: '#ffffff', sub: '#cbd5e1', badgeBg: primary, badgeText: '#ffffff' };
        }
        if (headerStyle === 'soft') {
            return { bg: softTint, text: '#0f172a', sub: '#475569', badgeBg: primary, badgeText: '#ffffff' };
        }
        if (headerStyle === 'minimal') {
            return { bg: '#ffffff', text: '#0f172a', sub: '#475569', badgeBg: primary, badgeText: '#ffffff' };
        }
        return { bg: primary, text: '#ffffff', sub: 'rgba(255,255,255,0.85)', badgeBg: '#ffffff', badgeText: primary };
    };

    const hdr = getHeaderColors();

    const statusBadgeColor = (status) => {
        switch (status) {
            case 'paid':
                return 'bg-emerald-100 text-emerald-800 border-emerald-200';
            case 'partial':
                return 'bg-amber-100 text-amber-800 border-amber-200';
            case 'draft':
                return 'bg-slate-100 text-slate-700 border-slate-300';
            case 'voided':
            case 'cancelled':
                return 'bg-red-100 text-red-700 border-red-200';
            default:
                return 'bg-blue-50 text-blue-800 border-blue-200';
        }
    };

    const contactLine = (
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] opacity-85">
            {phone && <span>Tel: {phone}</span>}
            {email && <span>{email}</span>}
            {website && <span>{website}</span>}
            {taxNo && <span>{taxNo}</span>}
        </div>
    );

    const renderHeader = () => {
        if (design) {
            return <DesignHeader design={design} primary={primary} branding={{ ...branding, business_name: businessName }} invoice={invoice} heading={heading} showLogo={showLogo} t={t} />;
        }

        if (template === 'studio') {
            return (
                <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200">
                    {showHeaderImage && (
                        <div className="relative h-44 w-full overflow-hidden bg-slate-900">
                            <img
                                src={branding.header_image_path}
                                alt={businessName}
                                className="h-full w-full object-cover"
                            />
                            <div
                                className="absolute inset-0"
                                style={{ background: `linear-gradient(to top, rgba(15,23,42,0.75), rgba(15,23,42,0.12))` }}
                            />
                            <div className="absolute inset-x-6 bottom-4 flex items-end justify-between text-white">
                                <div>
                                    <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/80">{heading}</div>
                                    <div className="text-2xl font-black tracking-tight">{businessName}</div>
                                </div>
                                <div className="text-right">
                                    <div className="font-mono text-sm font-bold">{invoice.invoice_no}</div>
                                    <div className="text-[11px] text-white/80">{invoice.issue_date}</div>
                                </div>
                            </div>
                        </div>
                    )}
                    <div
                        className="flex flex-wrap items-start justify-between gap-4 px-6 py-4"
                        style={showHeaderImage ? { backgroundColor: softTint } : { backgroundColor: hdr.bg, color: hdr.text }}
                    >
                        <div className="flex items-start gap-4">
                            {showLogo && (
                                <img
                                    src={branding.logo_path}
                                    alt={businessName}
                                    className="h-14 w-auto max-w-[120px] rounded-lg bg-white/95 object-contain p-1 shadow-xs"
                                />
                            )}
                            <div>
                                {!showHeaderImage && (
                                    <div className="text-2xl font-black tracking-tight">{businessName}</div>
                                )}
                                {subheading && <div className="text-xs font-semibold opacity-85">{subheading}</div>}
                                {address && <div className="mt-0.5 whitespace-pre-line text-[11px] opacity-80">{address}</div>}
                                {contactLine}
                            </div>
                        </div>
                        {!showHeaderImage && (
                            <div className="text-right">
                                <span
                                    className="inline-block rounded-full px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider"
                                    style={{ backgroundColor: hdr.badgeBg, color: hdr.badgeText }}
                                >
                                    {heading}
                                </span>
                                <div className="mt-2 font-mono text-base font-extrabold">{invoice.invoice_no}</div>
                                <div className="text-[11px] opacity-80">{invoice.issue_date}</div>
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        if (template === 'modern') {
            return (
                <div className="mb-6 overflow-hidden rounded-2xl" style={{ backgroundColor: hdr.bg, color: hdr.text, border: headerStyle === 'minimal' ? `1px solid ${borderTint}` : undefined }}>
                    {showHeaderImage && (
                        <img src={branding.header_image_path} alt="Header Banner" className="h-28 w-full object-cover" />
                    )}
                    <div className="flex flex-wrap items-start justify-between gap-5 px-7 py-6">
                        <div className="flex items-start gap-4">
                            {showLogo && (
                                <img
                                    src={branding.logo_path}
                                    alt={businessName}
                                    className="h-16 w-auto max-w-[130px] rounded-xl bg-white object-contain p-1.5 shadow-sm"
                                />
                            )}
                            <div>
                                <div className="text-2xl font-black tracking-tight">{businessName}</div>
                                {subheading && <div className="mt-0.5 text-xs font-medium" style={{ color: hdr.sub }}>{subheading}</div>}
                                {address && <div className="mt-1.5 max-w-xs whitespace-pre-line text-[11px]" style={{ color: hdr.sub }}>{address}</div>}
                                <div style={{ color: hdr.sub }}>{contactLine}</div>
                            </div>
                        </div>
                        <div className="text-right">
                            <span
                                className="inline-block rounded-lg px-3 py-1 text-[11px] font-black uppercase tracking-wider"
                                style={{ backgroundColor: hdr.badgeBg, color: hdr.badgeText }}
                            >
                                {heading}
                            </span>
                            <div className="mt-2.5 font-mono text-lg font-extrabold">{invoice.invoice_no}</div>
                            <div className="text-[11px]" style={{ color: hdr.sub }}>
                                {t('Date')}: {invoice.issue_date}
                            </div>
                            {invoice.due_date && (
                                <div className="text-[11px]" style={{ color: hdr.sub }}>
                                    {t('Due')}: {invoice.due_date}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            );
        }

        if (template === 'minimal') {
            return (
                <div className="mb-7">
                    {showHeaderImage && (
                        <img src={branding.header_image_path} alt="Header Banner" className="mb-5 h-28 w-full rounded-lg object-cover" />
                    )}
                    <div className="flex flex-wrap items-end justify-between gap-6 border-b-2 pb-5" style={{ borderColor: primary }}>
                        <div className="flex items-center gap-4">
                            {showLogo && (
                                <img src={branding.logo_path} alt={businessName} className="h-14 w-auto max-w-[120px] object-contain" />
                            )}
                            <div>
                                <div className="text-2xl font-light tracking-tight text-slate-900">{businessName}</div>
                                {subheading && <div className="text-xs font-medium text-slate-500">{subheading}</div>}
                                {address && <div className="mt-1 whitespace-pre-line text-[11px] text-slate-500">{address}</div>}
                                <div className="text-slate-500">{contactLine}</div>
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-xs font-black uppercase tracking-[0.25em]" style={{ color: primary }}>{heading}</div>
                            <div className="mt-1 font-mono text-xl font-bold text-slate-900">{invoice.invoice_no}</div>
                            <div className="text-[11px] text-slate-500">{invoice.issue_date}</div>
                        </div>
                    </div>
                </div>
            );
        }

        if (template === 'bold') {
            return (
                <div className="mb-6">
                    {showHeaderImage && (
                        <img src={branding.header_image_path} alt="Header Banner" className="mb-4 h-28 w-full rounded-lg object-cover" />
                    )}
                    <div className="flex flex-wrap items-stretch justify-between gap-4 border-b border-slate-200 pb-5">
                        <div className="flex items-start gap-4 border-l-4 pl-4" style={{ borderColor: primary }}>
                            {showLogo && (
                                <img src={branding.logo_path} alt={businessName} className="h-15 w-auto max-w-[120px] object-contain" />
                            )}
                            <div>
                                <div className="text-2xl font-black uppercase tracking-tight text-slate-900">{businessName}</div>
                                {subheading && <div className="text-xs font-semibold" style={{ color: primary }}>{subheading}</div>}
                                {address && <div className="mt-1 whitespace-pre-line text-[11px] text-slate-600">{address}</div>}
                                <div className="text-slate-600">{contactLine}</div>
                            </div>
                        </div>
                        <div className="flex flex-col justify-center rounded-xl px-5 py-3 text-right text-white" style={{ backgroundColor: hdr.bg === '#ffffff' ? primary : hdr.bg }}>
                            <div className="text-[10px] font-black uppercase tracking-[0.2em] opacity-85">{heading}</div>
                            <div className="mt-0.5 font-mono text-lg font-black">{invoice.invoice_no}</div>
                            <div className="text-[11px] opacity-85">{invoice.issue_date}</div>
                        </div>
                    </div>
                </div>
            );
        }

        // classic template (default fallback)
        return (
            <div className="mb-6">
                <div className="mb-5 h-2 w-full rounded-full" style={{ backgroundColor: primary }} />
                {showHeaderImage && (
                    <img src={branding.header_image_path} alt="Header Banner" className="mb-4 h-28 w-full rounded-xl object-cover" />
                )}
                <div className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-5">
                    <div className="flex items-start gap-4">
                        {showLogo && (
                            <img src={branding.logo_path} alt={businessName} className="h-16 w-auto max-w-[140px] object-contain" />
                        )}
                        <div>
                            <div className="text-xl font-extrabold tracking-tight text-slate-900">{businessName}</div>
                            {subheading && <div className="mt-0.5 text-xs font-semibold text-slate-600">{subheading}</div>}
                            {address && <div className="mt-1 max-w-sm whitespace-pre-line text-[11px] text-slate-600">{address}</div>}
                            <div className="text-slate-600">{contactLine}</div>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="inline-block rounded-lg px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-white" style={{ backgroundColor: primary }}>
                            {heading}
                        </div>
                        <div className="mt-2 font-mono text-lg font-extrabold text-slate-900">{invoice.invoice_no}</div>
                        <div className="text-[11px] text-slate-600">{invoice.issue_date}</div>
                        {invoice.due_date && <div className="text-[11px] text-slate-500">{t('Due')}: {invoice.due_date}</div>}
                    </div>
                </div>
            </div>
        );
    };

    const roundTable = design ? design.corners === 'round' && design.table === 'filled' : template !== 'minimal';
    const onPrimary = design ? readableOn(primary) : '#ffffff';
    const infoStyle = design
        ? {
              backgroundColor: design.info === 'tint' ? softTint : 'transparent',
              border: design.info === 'plain' ? 'none' : `1px solid ${borderTint}`,
              padding: design.info === 'plain' ? 0 : undefined,
              borderRadius: design.corners === 'square' ? 0 : undefined,
          }
        : { backgroundColor: template === 'minimal' ? '#f8fafc' : softTint, border: `1px solid ${template === 'minimal' ? '#e2e8f0' : borderTint}` };
    const totalRowStyle = design?.totals === 'plain'
        ? { color: primary, borderTop: `2px solid ${primary}` }
        : { backgroundColor: primary, color: onPrimary };
    const pageStyle = design
        ? {
              color: design.text,
              backgroundColor: design.paper,
              fontFamily: DESIGN_FONTS[design.font],
              padding: `${design.pad_top}px ${design.pad_side}px ${design.pad_bottom}px`,
              // One full A4 page, so the artwork always reaches the bottom. Longer invoices repeat it.
              aspectRatio: '210 / 297',
              overflow: 'visible',
              ...(design.background_path
                  ? { backgroundImage: `url("${design.background_path}")`, backgroundSize: '100% auto', backgroundRepeat: 'repeat-y' }
                  : {}),
          }
        : {};

    const tableHeaderStyle = design
        ? design.table === 'filled'
            ? { backgroundColor: primary, color: onPrimary }
            : { color: primary, borderBottom: `2px solid ${primary}`, borderTop: design.table === 'grid' ? `2px solid ${primary}` : undefined }
        : template === 'minimal'
        ? { borderBottom: `2px solid ${primary}`, color: primary, backgroundColor: 'transparent' }
        : { backgroundColor: primary, color: '#ffffff' };

    return (
        <div
            className={`${areaClass}relative mx-auto w-full max-w-[794px] overflow-hidden bg-white p-8 font-sans text-slate-900 shadow-xs`}
            style={{
                fontSize: 13,
                lineHeight: 1.45,
                borderLeft: template === 'bold' ? `6px solid ${primary}` : undefined,
                ...pageStyle,
            }}
            lang={locale}
        >
            {watermarkText && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                    <span className="-rotate-12 select-none rounded-2xl border-4 border-red-500/20 px-10 py-3 text-6xl font-black uppercase tracking-[0.25em] text-red-500/12">
                        {watermarkText}
                    </span>
                </div>
            )}

            {design?.logo_watermark && showLogo && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <img src={branding.logo_path} alt="" style={{ width: '55%', opacity: 0.06, objectFit: 'contain' }} />
                </div>
            )}

            <div className="relative">
                {renderHeader()}

                {/* Client / Meta / Event Info Strip */}
                <div className="mb-5 grid gap-4 rounded-xl p-4 text-xs sm:grid-cols-2" style={infoStyle}>
                    {showCustomer && (
                        <div>
                            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em]" style={{ color: primary }}>
                                {invoice.customer_label || t('Bill To')}
                            </div>
                            <div className="mt-1 text-sm font-extrabold text-slate-900">{invoice.client_name || t('Walk-in customer')}</div>
                            {invoice.client_phone && <div className="text-slate-600">{invoice.client_phone}</div>}
                            {invoice.client_email && <div className="text-slate-600">{invoice.client_email}</div>}
                            {invoice.client_address && <div className="mt-0.5 whitespace-pre-line text-slate-600">{invoice.client_address}</div>}
                            {invoice.extra_customer_meta && <div className="mt-1 text-[11px] text-slate-600">{invoice.extra_customer_meta}</div>}
                        </div>
                    )}
                    <div className={showCustomer ? 'sm:text-right' : ''}>
                        {invoice.status && (
                            <div className="mb-1.5">
                                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${statusBadgeColor(invoice.status)}`}>
                                    {invoice.status}
                                </span>
                            </div>
                        )}
                        {invoice.issue_date && (
                            <div>
                                <span className="text-slate-500">{t('Issue Date')}: </span>
                                <span className="font-semibold text-slate-900">{invoice.issue_date}</span>
                            </div>
                        )}
                        {invoice.due_date && (
                            <div>
                                <span className="text-slate-500">{t('Due Date')}: </span>
                                <span className="font-semibold text-slate-900">{invoice.due_date}</span>
                            </div>
                        )}
                        {invoice.event_date && (
                            <div>
                                <span className="text-slate-500">{t('Event Date')}: </span>
                                <span className="font-bold text-slate-900">{invoice.event_date}</span>
                            </div>
                        )}
                        {invoice.event_venue && (
                            <div>
                                <span className="text-slate-500">{t('Venue')}: </span>
                                <span className="font-semibold text-slate-900">{invoice.event_venue}</span>
                            </div>
                        )}
                        {showCashier && invoice.cashier && (
                            <div>
                                <span className="text-slate-500">{t('Cashier')}: </span>
                                <span className="font-semibold text-slate-900">{invoice.cashier}</span>
                            </div>
                        )}
                        {invoice.branch_name && (
                            <div>
                                <span className="text-slate-500">{t('Branch')}: </span>
                                <span className="font-semibold text-slate-900">{invoice.branch_name}</span>
                            </div>
                        )}
                        {invoice.offline_ref && (
                            <div className="font-mono text-[10px] text-slate-500">{invoice.offline_ref}</div>
                        )}
                    </div>
                </div>

                {/* Line Items Table */}
                <table className={`w-full border-collapse text-left text-xs ${design?.table === 'grid' ? '[&_td]:border [&_td]:border-slate-300 [&_th]:border [&_th]:border-slate-300' : ''}`}>
                    <thead>
                        <tr style={tableHeaderStyle}>
                            <th className={`px-3 py-2.5 font-bold ${roundTable ? 'rounded-tl-lg' : ''}`}>#</th>
                            <th className="px-3 py-2.5 font-bold">{t('Item / Description')}</th>
                            <th className="px-3 py-2.5 text-right font-bold">{t('Qty')}</th>
                            <th className="px-3 py-2.5 text-right font-bold">{t('Rate')}</th>
                            {items.some((item) => Number(item.discount || 0) > 0) && (
                                <th className="px-3 py-2.5 text-right font-bold">{t('Discount')}</th>
                            )}
                            <th className={`px-3 py-2.5 text-right font-bold ${roundTable ? 'rounded-tr-lg' : ''}`}>{t('Amount')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                        {items.map((item, idx) => {
                            const hasAnyItemDiscount = items.some((i) => Number(i.discount || 0) > 0);
                            return (
                                <tr key={idx} className={idx % 2 === 1 && (template === 'classic' || design?.table === 'striped') ? 'bg-slate-50/60' : ''}>
                                    <td className="tabular px-3 py-3 text-slate-500">{idx + 1}</td>
                                    <td className="px-3 py-3">
                                        <div className="font-bold text-slate-900">{item.title}</div>
                                        {item.description && (
                                            <div className="mt-0.5 whitespace-pre-line text-[11px] text-slate-500">{item.description}</div>
                                        )}
                                        {item.meta_lines?.map((line, mIdx) => (
                                            <div key={mIdx} className="mt-0.5 font-mono text-[10.5px] text-slate-500">{line}</div>
                                        ))}
                                    </td>
                                    <td className="tabular px-3 py-3 text-right">
                                        {num(item.quantity, 2)} {item.unit || ''}
                                    </td>
                                    <td className="tabular px-3 py-3 text-right">{num(item.unit_price)}</td>
                                    {hasAnyItemDiscount && (
                                        <td className="tabular px-3 py-3 text-right">
                                            {Number(item.discount || 0) > 0 ? `-${num(item.discount)}` : '—'}
                                        </td>
                                    )}
                                    <td className="tabular px-3 py-3 text-right font-bold text-slate-900">{num(item.line_total)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                {/* Totals + Payment / Bank Info */}
                <div className="mt-6 flex flex-wrap items-start justify-between gap-6">
                    <div className="min-w-[240px] flex-1 space-y-3 text-xs">
                        {payments.length > 0 && (
                            <div className="space-y-1">
                                <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-500">{t('Payments')}</div>
                                {payments.map((payment, idx) => (
                                    <div key={idx} className="flex max-w-xs justify-between border-b border-dashed border-slate-200 pb-1">
                                        <span>{payment.label}</span>
                                        <span className="tabular font-semibold">{currency} {num(payment.amount)}</span>
                                    </div>
                                ))}
                                {change > 0 && (
                                    <div className="flex max-w-xs justify-between text-slate-600">
                                        <span>{t('Change')}</span>
                                        <span className="tabular font-semibold">{currency} {num(change)}</span>
                                    </div>
                                )}
                                {creditBalance > 0 && (
                                    <div className="flex max-w-xs justify-between text-red-700">
                                        <span>{t('Credit balance')}</span>
                                        <span className="tabular font-semibold">{currency} {num(creditBalance)}</span>
                                    </div>
                                )}
                            </div>
                        )}

                        {showBank && (
                            <div className="max-w-sm rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px]">
                                <div className="mb-1 text-[10px] font-extrabold uppercase tracking-[0.15em]" style={{ color: primary }}>
                                    {t('Bank / Payment Details')}
                                </div>
                                <div className="whitespace-pre-line font-medium text-slate-700">{branding.bank_details}</div>
                            </div>
                        )}

                        {notes && (
                            <div className="max-w-sm text-[11px] text-slate-600">
                                <span className="font-bold text-slate-700">{t('Note')}: </span>
                                <span className="whitespace-pre-line">{notes}</span>
                            </div>
                        )}
                    </div>

                    <div className={`w-72 overflow-hidden border ${design?.corners === 'square' ? '' : 'rounded-xl'}`} style={{ borderColor: borderTint }}>
                        <div className="space-y-1.5 bg-slate-50/70 p-4 text-xs">
                            <div className="flex justify-between">
                                <span className="text-slate-600">{t('Subtotal')}</span>
                                <span className="tabular font-semibold text-slate-900">{num(subtotal)}</span>
                            </div>
                            {discountAmount > 0 && (
                                <div className="flex justify-between text-emerald-700">
                                    <span>{t('Discount')}</span>
                                    <span className="tabular font-semibold">-{num(discountAmount)}</span>
                                </div>
                            )}
                            {serviceCharge > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-slate-600">{t('Service Charge')}</span>
                                    <span className="tabular font-semibold">{num(serviceCharge)}</span>
                                </div>
                            )}
                            {vatAmount > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-slate-600">{t('VAT')}{invoice.prices_include_tax ? ` (${t('incl.')})` : ''}</span>
                                    <span className="tabular font-semibold">{num(vatAmount)}</span>
                                </div>
                            )}
                            {ssclAmount > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-slate-600">SSCL{invoice.prices_include_tax ? ` (${t('incl.')})` : ''}</span>
                                    <span className="tabular font-semibold">{num(ssclAmount)}</span>
                                </div>
                            )}
                            {taxAmount > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-slate-600">{t('Tax')} ({num(taxRate)}%)</span>
                                    <span className="tabular font-semibold">{num(taxAmount)}</span>
                                </div>
                            )}
                        </div>
                        <div className="flex items-center justify-between px-4 py-3 text-base font-black tabular" style={totalRowStyle}>
                            <span>{t('Total')}</span>
                            <span>{currency} {num(total)}</span>
                        </div>
                        {invoice.show_advance_box && (advancePaid > 0 || balanceDue > 0) && (
                            <div className="space-y-1 bg-white px-4 py-2.5 text-xs">
                                <div className="flex justify-between text-emerald-700">
                                    <span className="font-semibold">{t('Advance / Paid')}</span>
                                    <span className="tabular font-bold">{currency} {num(advancePaid)}</span>
                                </div>
                                <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-black text-slate-900">
                                    <span>{t('Balance Due')}</span>
                                    <span className="tabular" style={{ color: balanceDue > 0 ? '#be123c' : '#047857' }}>
                                        {currency} {num(balanceDue)}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {terms && (
                    <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/40 p-3 text-[11px] whitespace-pre-line text-slate-600">
                        <div className="mb-1 text-[10px] font-extrabold uppercase tracking-[0.15em] text-slate-700">{t('Terms & Conditions')}</div>
                        {terms}
                    </div>
                )}

                {showSignature && (
                    <div className="mt-10 grid grid-cols-2 items-end gap-12 pt-4 text-center text-xs text-slate-600">
                        <div>
                            <div className="h-12" />
                            <div className="border-t border-slate-400 pt-1.5 font-semibold">{t('Customer Signature')}</div>
                        </div>
                        <div>
                            <div className="flex h-12 items-end justify-center pb-1">
                                {branding.signature_image_path && (
                                    <img
                                        src={branding.signature_image_path}
                                        alt="Authorized Signature"
                                        className="max-h-12 w-auto max-w-[160px] object-contain"
                                    />
                                )}
                            </div>
                            <div className="border-t border-slate-400 pt-1.5 font-semibold">{t('Authorized Signature')}</div>
                        </div>
                    </div>
                )}

                {footer && (
                    <div
                        className={design?.footer_band ? 'mt-6 px-4 py-3 text-center text-xs font-bold' : 'mt-6 border-t border-slate-200 pt-3 text-center text-xs font-medium text-slate-600'}
                        style={design?.footer_band ? { backgroundColor: primary, color: onPrimary, borderRadius: design.corners === 'round' ? 12 : 0 } : undefined}
                    >
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}
