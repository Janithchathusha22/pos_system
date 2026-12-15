import { formatDosageText } from './DosageLabels';
import { pick, translate } from '../lib/i18n';
import { num } from '../lib/util';

/**
 * Thermal receipt sized to the printable width (576px ≈ 80mm, 384px ≈ 58mm at 203 DPI).
 * Uses Noto Sans Sinhala / Tamil so mixed-language slips print correctly as raster output.
 */
export default function Receipt({ sale, tenant, dictionary, locale }) {
    const lang = sale.locale || locale || 'en';
    const t = (key) => translate(dictionary, key);
    const width = Number(tenant?.receipt_width) === 58 ? 384 : 576;
    const scale = width === 384 ? 0.85 : 1;
    const methods = { cash: t('Cash'), card: t('Card'), qr: t('QR'), bank: t('Bank'), credit: t('Credit') };

    return (
        <div
            className="print-area mx-auto bg-white px-4 py-5 font-receipt text-black"
            style={{ width, fontSize: 18 * scale, lineHeight: 1.35, '--receipt-width': `${tenant?.receipt_width ?? 80}mm` }}
            lang={lang}
        >
            <div className="text-center">
                {tenant?.logo_path && (
                    <img
                        src={tenant.logo_path}
                        alt={tenant?.name || 'Shop Logo'}
                        className="mx-auto mb-2 max-h-16 w-auto object-contain grayscale"
                    />
                )}
                <div style={{ fontSize: 26 * scale }} className="font-semibold">
                    {pick(tenant?.receipt_header, lang) || tenant?.name}
                </div>
                {sale.branch?.address && <div>{sale.branch.address}</div>}
                {tenant?.phone && <div>{tenant.phone}</div>}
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
            {sale.cashier && (
                <div className="flex justify-between">
                    <span>{t('Cashier')}</span>
                    <span>{sale.cashier}</span>
                </div>
            )}
            {sale.customer && (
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

            <div className="my-3 border-t border-dashed border-black" />
            <div className="text-center">{pick(tenant?.receipt_footer, lang)}</div>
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
