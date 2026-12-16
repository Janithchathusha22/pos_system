import { formatDosageText } from './DosageLabels';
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

    const methods = { cash: t('Cash'), card: t('Card'), qr: t('QR'), bank: t('Bank'), credit: t('Credit') };
    const areaClass = forPrint ? '' : 'print-area ';
    const footerText = pick(tenant?.receipt_footer, lang);

    if (activeLayout === 'a4') {
        return (
            <div
                className={`${areaClass}mx-auto w-full max-w-[794px] bg-white p-8 font-sans text-slate-900 shadow-xs`}
                style={{ fontSize: 13, lineHeight: 1.45 }}
                lang={lang}
            >
                <div className="mb-6 h-1.5 w-full rounded-full" style={{ backgroundColor: accent }} />

                <div className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-5">
                    <div className="flex items-start gap-4">
                        {showLogo && tenant?.logo_path && (
                            <img
                                src={tenant.logo_path}
                                alt={tenant?.name || 'Shop Logo'}
                                className="h-16 w-auto max-w-[140px] object-contain"
                            />
                        )}
                        <div>
                            <div className="text-xl font-extrabold tracking-tight text-slate-900">{shopTitle}</div>
                            {subheading && <div className="mt-0.5 text-xs font-semibold text-slate-600">{subheading}</div>}
                            {address && <div className="mt-1 max-w-sm whitespace-pre-line text-xs text-slate-600">{address}</div>}
                            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-600">
                                {tenant?.phone && <span>Tel: {tenant.phone}</span>}
                                {email && <span>{email}</span>}
                                {tenant?.vat_number && <span>VAT: {tenant.vat_number}</span>}
                                {tenant?.pharmacy_license_no && <span>NMRA: {tenant.pharmacy_license_no}</span>}
                            </div>
                        </div>
                    </div>

                    <div className="text-right">
                        <div
                            className="inline-block rounded-lg px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white"
                            style={{ backgroundColor: accent }}
                        >
                            {heading}
                        </div>
                        <div className="mt-2 text-lg font-extrabold text-slate-900">{sale.invoice_no}</div>
                        <div className="text-xs text-slate-600">{new Date(sale.created_at).toLocaleString('en-GB')}</div>
                        {sale.status === 'voided' && (
                            <div className="mt-1 inline-block rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                                *** {t('VOID')} ***
                            </div>
                        )}
                    </div>
                </div>

                <div className="my-5 grid gap-4 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
                    {showCustomer && (
                        <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                {tenant?.features?.includes('pharmacy') ? t('Patient') : t('Customer')}
                            </div>
                            <div className="mt-0.5 text-sm font-bold text-slate-900">
                                {sale.customer?.name || (tenant?.features?.includes('pharmacy') ? t('Walk-in Patient') : t('Walk-in customer'))}
                            </div>
                            {sale.customer?.phone && <div className="text-slate-600">{sale.customer.phone}</div>}
                            {sale.prescription && (sale.prescription.doctor_name || sale.prescription.slmc_no) && (
                                <div className="mt-1 text-slate-600">
                                    Dr / SLMC: {[sale.prescription.doctor_name, sale.prescription.slmc_no].filter(Boolean).join(' · ')}
                                </div>
                            )}
                        </div>
                    )}
                    <div className={showCustomer ? 'sm:text-right' : ''}>
                        {showCashier && sale.cashier && (
                            <div>
                                <span className="text-slate-500">{t('Cashier')}: </span>
                                <span className="font-semibold text-slate-900">{sale.cashier}</span>
                            </div>
                        )}
                        {sale.branch?.name && (
                            <div>
                                <span className="text-slate-500">{t('Branch')}: </span>
                                <span className="font-semibold text-slate-900">{sale.branch.name}</span>
                            </div>
                        )}
                        {sale.offline_ref && (
                            <div className="font-mono text-[11px] text-slate-500">{sale.offline_ref}</div>
                        )}
                    </div>
                </div>

                <table className="w-full border-collapse text-left text-xs">
                    <thead>
                        <tr style={{ backgroundColor: accent }} className="text-white">
                            <th className="rounded-tl-lg px-3 py-2 font-bold">#</th>
                            <th className="px-3 py-2 font-bold">{t('Item')}</th>
                            <th className="px-3 py-2 text-right font-bold">{t('Qty')}</th>
                            <th className="px-3 py-2 text-right font-bold">{t('Unit Price')}</th>
                            <th className="px-3 py-2 text-right font-bold">{t('Discount')}</th>
                            <th className="rounded-tr-lg px-3 py-2 text-right font-bold">{t('Total')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                        {(sale.items ?? []).map((item, index) => {
                            const dosageText = formatDosageText(item.dosage_instruction_json, lang);
                            return (
                                <tr key={index}>
                                    <td className="tabular px-3 py-2.5 text-slate-500">{index + 1}</td>
                                    <td className="px-3 py-2.5">
                                        <div className="font-semibold text-slate-900">
                                            {item.brand_name ? `${item.brand_name} ${item.strength || ''}` : pick(item.name, lang)}
                                        </div>
                                        {item.allocations?.filter((a) => a.serial || a.batch_no).map((a, i) => (
                                            <div key={i} className="font-mono text-[11px] text-slate-500">
                                                {a.serial ? `IMEI/S/N: ${a.serial}` : `${t('Batch')} ${a.batch_no}${a.expiry_date ? ` · ${t('Exp')} ${a.expiry_date}` : ''}`}
                                            </div>
                                        ))}
                                        {dosageText && (
                                            <div className="text-[11px] font-semibold text-emerald-700">Rx: {dosageText}</div>
                                        )}
                                    </td>
                                    <td className="tabular px-3 py-2.5 text-right">{num(item.quantity, 3)} {item.unit_name}</td>
                                    <td className="tabular px-3 py-2.5 text-right">{num(item.unit_price)}</td>
                                    <td className="tabular px-3 py-2.5 text-right">{Number(item.discount) > 0 ? `-${num(item.discount)}` : '—'}</td>
                                    <td className="tabular px-3 py-2.5 text-right font-bold text-slate-900">{num(item.line_total)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                <div className="mt-6 flex flex-wrap items-start justify-between gap-6">
                    <div className="min-w-[220px] flex-1 space-y-2 text-xs">
                        <div className="font-bold uppercase tracking-wider text-slate-500">{t('Payments')}</div>
                        {(sale.payments ?? []).map((payment, index) => (
                            <div key={index} className="flex max-w-xs justify-between border-b border-dashed border-slate-200 pb-1">
                                <span>{methods[payment.method] ?? payment.method}</span>
                                <span className="tabular font-semibold">{tenant?.currency} {num(payment.amount)}</span>
                            </div>
                        ))}
                        {Number(sale.change) > 0 && (
                            <div className="flex max-w-xs justify-between text-slate-600">
                                <span>{t('Change')}</span>
                                <span className="tabular font-semibold">{tenant?.currency} {num(sale.change)}</span>
                            </div>
                        )}
                        {sale.customer && Number(sale.customer.balance) > 0 && (
                            <div className="flex max-w-xs justify-between text-red-700">
                                <span>{t('Credit balance')}</span>
                                <span className="tabular font-semibold">{tenant?.currency} {num(sale.customer.balance)}</span>
                            </div>
                        )}
                    </div>

                    <div className="w-64 space-y-1.5 rounded-xl bg-slate-50 p-4 text-xs">
                        <Row label={t('Subtotal')} value={sale.subtotal} />
                        {Number(sale.discount) > 0 && <Row label={t('Discount')} value={-sale.discount} />}
                        {Number(sale.service_charge) > 0 && <Row label={t('Service Charge')} value={sale.service_charge} />}
                        {Number(sale.vat) > 0 && <Row label={`${t('VAT')}${tenant?.prices_include_tax ? ` (${t('incl.')})` : ''}`} value={sale.vat} />}
                        {Number(sale.sscl) > 0 && <Row label={`SSCL${tenant?.prices_include_tax ? ` (${t('incl.')})` : ''}`} value={sale.sscl} />}
                        <div className="mt-2 flex justify-between border-t border-slate-300 pt-2 text-base font-extrabold tabular" style={{ color: accent }}>
                            <span>{t('Total')}</span>
                            <span>{tenant?.currency} {num(sale.total)}</span>
                        </div>
                    </div>
                </div>

                {terms && (
                    <div className="mt-6 rounded-xl border border-slate-200 p-3 text-[11px] whitespace-pre-line text-slate-600">
                        <div className="mb-1 font-bold uppercase tracking-wider text-slate-700">{t('Terms & Conditions')}</div>
                        {terms}
                    </div>
                )}

                {showSignature && (
                    <div className="mt-10 grid grid-cols-2 gap-12 pt-4 text-center text-xs text-slate-600">
                        <div>
                            <div className="border-t border-slate-400 pt-1.5 font-semibold">{t('Customer Signature')}</div>
                        </div>
                        <div>
                            <div className="border-t border-slate-400 pt-1.5 font-semibold">{t('Authorized Signature')}</div>
                        </div>
                    </div>
                )}

                {footerText && (
                    <div className="mt-6 border-t border-slate-200 pt-3 text-center text-xs font-medium text-slate-600">
                        {footerText}
                    </div>
                )}
            </div>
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
