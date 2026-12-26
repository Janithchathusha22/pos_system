import { formatDosageText } from './DosageLabels';
import InvoiceCanvas from './InvoiceCanvas';
import { pick, translate } from '../lib/i18n';
import { num } from '../lib/util';

export function defaultInvoiceHeading(industry, hasVat = false) {
    const map = {
        computer: 'COMPUTER & HARDWARE INVOICE',
        pharmacy: 'PHARMACY DISPENSING RECEIPT',
        phone: 'MOBILE & WARRANTY INVOICE',
        vehicle: 'VEHICLE & RENTAL INVOICE',
        gym: 'FITNESS MEMBERSHIP RECEIPT',
        clinic: 'CLINICAL & CHANNELING RECEIPT',
        salon: 'SALON & SPA INVOICE',
        hotel: 'GUEST BILL / TAX INVOICE',
        restaurant: 'GUEST BILL / TAX INVOICE',
        agriculture: 'AGRO SUPPLIES INVOICE',
    };
    return map[industry] || (hasVat ? 'TAX INVOICE' : 'SALES INVOICE');
}

/**
 * Unified Receipt & Invoice renderer supporting:
 *  - 80mm / 58mm Thermal Slips (Sinhala / Tamil / English rasterized fonts)
 *  - A4 Business Tax/Sales Invoice with per-shop custom heading, branding color & terms
 */
export default function Receipt({ sale, tenant, dictionary, locale, layoutOverride = null, forPrint = false }) {
    const lang = sale.locale || locale || 'en';
    const t = (key) => translate(dictionary, key);
    const inv = tenant?.invoice_settings ?? {};
    const activeLayout = layoutOverride || inv.layout || (Number(tenant?.receipt_width) === 58 ? 'thermal_58' : 'thermal_80');

    const shopTitle = pick(tenant?.receipt_header, lang) || tenant?.name || 'ALTRIX POS';
    const heading = inv.heading?.trim() || defaultInvoiceHeading(tenant?.industry, Number(tenant?.vat_rate) > 0);
    const subheading = inv.subheading?.trim() || '';
    const address = inv.address?.trim() || sale.branch?.address || '';
    const email = inv.email?.trim() || '';
    const accent = inv.accent_color || '#0f6a5c';
    const terms = inv.terms?.trim() || '';
    const showLogo = inv.show_logo !== false;
    const showCashier = inv.show_cashier !== false;
    const showCustomer = inv.show_customer !== false;
    const showSignature = Boolean(inv.show_signature);

    const methods = { cash: t('Cash'), card: t('Card'), qr: t('QR'), bank: t('Bank'), cheque: t('Cheque'), credit: t('Credit'), uber_eats: t('uber_eats'), pickme: t('pickme') };
    const areaClass = forPrint ? '' : 'print-area ';
    const footerText = pick(tenant?.receipt_footer, lang);

    if (activeLayout === 'a4') {
        const mappedItems = (sale.items ?? []).map((item) => {
            const dosageText = formatDosageText(item.dosage_instruction_json, lang);
            const metaLines = [];
            (item.allocations ?? [])
                .filter((a) => a.serial || a.batch_no)
                .forEach((a) => {
                    metaLines.push(
                        a.serial
                            ? `IMEI/S/N: ${a.serial}`
                            : `${t('Batch')} ${a.batch_no}${a.expiry_date ? ` · ${t('Exp')} ${a.expiry_date}` : ''}`,
                    );
                });
            if (dosageText) {
                metaLines.push(`Rx: ${dosageText}`);
            }

            return {
                title: item.brand_name ? `${item.brand_name} ${item.strength || ''}` : pick(item.name, lang),
                quantity: item.quantity,
                unit: item.unit_name,
                unit_price: item.unit_price,
                discount: item.discount,
                line_total: item.line_total,
                meta_lines: metaLines,
            };
        });

        const rxMeta = sale.prescription && (sale.prescription.doctor_name || sale.prescription.slmc_no)
            ? `Dr / SLMC: ${[sale.prescription.doctor_name, sale.prescription.slmc_no].filter(Boolean).join(' · ')}`
            : null;

        return (
            <InvoiceCanvas
                forPrint={forPrint}
                locale={lang}
                t={t}
                watermarkText={sale.status === 'voided' ? t('VOID') : null}
                branding={{
                    business_name: shopTitle,
                    heading,
                    subheading,
                    address,
                    phone: tenant?.phone || '',
                    email,
                    tax_no: tenant?.vat_number ? `VAT: ${tenant.vat_number}` : (tenant?.pharmacy_license_no ? `NMRA: ${tenant.pharmacy_license_no}` : ''),
                    currency: tenant?.currency || 'LKR',
                    logo_path: tenant?.logo_path || null,
                    header_image_path: inv.header_image_path || null,
                    signature_image_path: inv.signature_image_path || null,
                    template: inv.template || 'classic',
                    design: inv.design || null,
                    primary_color: accent,
                    header_style: inv.header_style || 'solid',
                    bank_details: inv.bank_details || '',
                    terms,
                    footer: footerText,
                    show_logo: showLogo,
                    show_header_image: inv.show_header_image !== false,
                    show_bank_details: inv.show_bank_details !== false,
                    show_cashier: showCashier,
                    show_customer: showCustomer,
                    show_signature: showSignature,
                }}
                invoice={{
                    invoice_no: sale.invoice_no,
                    issue_date: new Date(sale.created_at).toLocaleString('en-GB'),
                    currency: tenant?.currency || 'LKR',
                    heading,
                    customer_label: tenant?.features?.includes('pharmacy') ? t('Patient') : t('Customer'),
                    client_name: sale.customer?.name || (tenant?.features?.includes('pharmacy') ? t('Walk-in Patient') : t('Walk-in customer')),
                    client_phone: sale.customer?.phone || '',
                    extra_customer_meta: rxMeta,
                    cashier: sale.cashier || '',
                    branch_name: sale.branch?.name || '',
                    offline_ref: sale.offline_ref || '',
                    items: mappedItems,
                    payments: (sale.payments ?? []).map((p) => ({ label: methods[p.method] ?? p.method, amount: p.amount })),
                    subtotal: sale.subtotal,
                    discount: sale.discount,
                    service_charge: sale.service_charge,
                    vat: sale.vat,
                    sscl: sale.sscl,
                    prices_include_tax: Boolean(tenant?.prices_include_tax),
                    total: sale.total,
                    change: sale.change,
                    customer_balance: sale.customer ? Number(sale.customer.balance || 0) : 0,
                }}
            />
        );
    }

    const width = activeLayout === 'thermal_58' ? 384 : 576;
    const scale = width === 384 ? 0.85 : 1;

    return (
        <div
            className={`${areaClass}mx-auto bg-white px-4 py-5 font-receipt text-black`}
            style={{ width, fontSize: 18 * scale, lineHeight: 1.35 }}
            lang={lang}
        >
            <div className="text-center">
                {showLogo && tenant?.logo_path && (
                    <img
                        src={tenant.logo_path}
                        alt={tenant?.name || 'Shop Logo'}
                        className="mx-auto mb-2 max-h-16 w-auto object-contain grayscale"
                    />
                )}
                <div style={{ fontSize: 26 * scale }} className="font-semibold">
                    {shopTitle}
                </div>
                {subheading && <div style={{ fontSize: 16 * scale }} className="font-medium">{subheading}</div>}
                <div
                    style={{ fontSize: 15 * scale }}
                    className="my-1.5 border-y border-black py-0.5 font-bold uppercase tracking-wider"
                >
                    {heading}
                </div>
                {address && <div className="whitespace-pre-line">{address}</div>}
                {tenant?.phone && <div>{tenant.phone}</div>}
                {email && <div style={{ fontSize: 15 * scale }}>{email}</div>}
                {tenant?.pharmacy_license_no && <div style={{ fontSize: 15 * scale }}>NMRA Lic: {tenant.pharmacy_license_no}</div>}
                {tenant?.vat_number && <div>VAT: {tenant.vat_number}</div>}
            </div>

            <div className="my-3 border-t border-dashed border-black" />
            <div className="flex justify-between">
                <span>{t('Invoice')}</span>
                <span className="font-semibold">{sale.invoice_no}</span>
            </div>
            <div className="flex justify-between">
                <span>{t('Date')}</span>
                <span>{new Date(sale.created_at).toLocaleString('en-GB')}</span>
            </div>
            {showCashier && sale.cashier && (
                <div className="flex justify-between">
                    <span>{t('Cashier')}</span>
                    <span>{sale.cashier}</span>
                </div>
            )}
            {showCustomer && sale.customer && (
                <div className="flex justify-between">
                    <span>{tenant?.features?.includes('pharmacy') ? t('Patient') : t('Customer')}</span>
                    <span>{sale.customer.name}</span>
                </div>
            )}
            {sale.prescription && (sale.prescription.doctor_name || sale.prescription.slmc_no) && (
                <div className="flex justify-between" style={{ fontSize: 15 * scale }}>
                    <span>Dr / SLMC</span>
                    <span>
                        {[sale.prescription.doctor_name, sale.prescription.slmc_no].filter(Boolean).join(' · ')}
                    </span>
                </div>
            )}
            {sale.status === 'voided' && <div className="mt-2 text-center text-2xl font-bold">*** {t('VOID')} ***</div>}
            <div className="my-3 border-t border-dashed border-black" />

            {(sale.items ?? []).map((item, index) => {
                const dosageText = formatDosageText(item.dosage_instruction_json, lang);
                return (
                    <div key={index} className="mb-1.5">
                        <div>
                            {item.brand_name ? `${item.brand_name} ${item.strength || ''}` : pick(item.name, lang)}
                        </div>
                        <div className="flex justify-between tabular">
                            <span>
                                {num(item.quantity, 3)} {item.unit_name} × {num(item.unit_price)}
                                {Number(item.discount) > 0 && ` (-${num(item.discount)})`}
                            </span>
                            <span>{num(item.line_total)}</span>
                        </div>
                        {item.allocations?.filter((a) => a.serial || a.batch_no).map((a, i) => (
                            <div key={i} style={{ fontSize: 14 * scale }}>
                                {a.serial ? `IMEI: ${a.serial}` : `${t('Batch')} ${a.batch_no}${a.expiry_date ? ` · ${t('Exp')} ${a.expiry_date}` : ''}`}
                            </div>
                        ))}
                        {dosageText && (
                            <div style={{ fontSize: 14 * scale }} className="font-semibold">
                                Rx: {dosageText}
                            </div>
                        )}
                    </div>
                );
            })}

            <div className="my-3 border-t border-dashed border-black" />
            <Row label={t('Subtotal')} value={sale.subtotal} />
            {Number(sale.discount) > 0 && <Row label={t('Discount')} value={-sale.discount} />}
            {Number(sale.service_charge) > 0 && <Row label={t('Service Charge')} value={sale.service_charge} />}
            {Number(sale.vat) > 0 && <Row label={`${t('VAT')}${tenant?.prices_include_tax ? ` (${t('incl.')})` : ''}`} value={sale.vat} />}
            {Number(sale.sscl) > 0 && <Row label={`SSCL${tenant?.prices_include_tax ? ` (${t('incl.')})` : ''}`} value={sale.sscl} />}
            <div className="mt-1 flex justify-between font-semibold tabular" style={{ fontSize: 24 * scale }}>
                <span>{t('Total')}</span>
                <span>
                    {tenant?.currency} {num(sale.total)}
                </span>
            </div>
            <div className="my-2" />
            {(sale.payments ?? []).map((payment, index) => (
                <Row key={index} label={methods[payment.method] ?? payment.method} value={payment.amount} />
            ))}
            {Number(sale.change) > 0 && <Row label={t('Change')} value={sale.change} />}
            {sale.customer && Number(sale.customer.balance) > 0 && <Row label={t('Credit balance')} value={sale.customer.balance} />}

            {terms && (
                <>
                    <div className="my-3 border-t border-dashed border-black" />
                    <div className="whitespace-pre-line text-center" style={{ fontSize: 14 * scale }}>{terms}</div>
                </>
            )}

            {showSignature && (
                <div className="mt-6 grid grid-cols-2 gap-4 text-center" style={{ fontSize: 14 * scale }}>
                    <div className="border-t border-black pt-1">{t('Customer Signature')}</div>
                    <div className="border-t border-black pt-1">{t('Authorized Signature')}</div>
                </div>
            )}

            <div className="my-3 border-t border-dashed border-black" />
            <div className="text-center">{footerText}</div>
            {sale.offline_ref && <div className="mt-1 text-center" style={{ fontSize: 14 * scale }}>{sale.offline_ref}</div>}
        </div>
    );
}

function Row({ label, value }) {
    return (
        <div className="flex justify-between tabular">
            <span>{label}</span>
            <span>{num(value)}</span>
        </div>
    );
}
