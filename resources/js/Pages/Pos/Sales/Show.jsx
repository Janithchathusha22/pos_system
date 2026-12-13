import { Head, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import DosageLabels, { formatDosageText } from '../../../Components/DosageLabels';
import Receipt from '../../../Components/Receipt';
import WarrantyCertificate from '../../../Components/WarrantyCertificate';
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Table } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money, num } from '../../../lib/util';

export default function SaleShow({ sale }) {
    const { t, tr } = useT();
    const { tenant, translations, locales, locale } = usePage().props;
    const isPharmacy = Boolean(tenant?.features?.includes('pharmacy'));
    const showWarranty = !isPharmacy && Boolean(tenant?.features?.includes('computer') || tenant?.features?.includes('serials'));
    const [printLocale, setPrintLocale] = useState(sale.locale || locale);
    const [printMode, setPrintMode] = useState('receipt'); // 'receipt' | 'labels'
    const [voiding, setVoiding] = useState(false);
    const [rxImageModal, setRxImageModal] = useState(false);
    const form = useForm({ pin: '', reason: '' });

    const triggerPrint = (mode) => {
        setPrintMode(mode);
        setTimeout(() => window.print(), 80);
    };

    return (
        <>
            <Head title={sale.invoice_no} />
            <PageHeader
                title={sale.invoice_no}
                subtitle={new Date(sale.created_at).toLocaleString('en-GB')}
                actions={
                    <>
                        {sale.status === 'voided' && <Badge tone="danger">{t('Voided')}</Badge>}
                        <Button variant="secondary" href="/pos/sales">
                            ← {t('Sales')}
                        </Button>
                        <Button variant="secondary" onClick={() => triggerPrint('receipt')}>
                            {t('Print Receipt')}
                        </Button>
                        {isPharmacy && (
                            <Button variant="accent" onClick={() => triggerPrint('labels')}>
                                {t('Print Dosage Labels')}
                            </Button>
                        )}
                        {showWarranty && (
                            <Button variant="dark" onClick={() => triggerPrint('warranty')}>
                                🛡 {t('Print Warranty Certificate')}
                            </Button>
                        )}
                        {sale.status === 'completed' && (
                            <Button variant="danger" onClick={() => setVoiding(true)}>
                                {t('Void sale')}
                            </Button>
                        )}
                    </>
                }
            />

            <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
                <div className="space-y-4">
                    <Card title={t('Details')}>
                        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                            <Detail label={t('Cashier')} value={sale.cashier} />
                            <Detail label={isPharmacy ? t('Patient') : t('Customer')} value={sale.customer?.name ?? (isPharmacy ? t('Walk-in Patient') : t('Walk-in customer'))} />
                            <Detail label={t('Type')} value={t(sale.order_type)} />
                            <Detail label={t('Total')} value={money(sale.total, tenant?.currency)} />
                            <Detail label={t('Paid')} value={money(sale.paid, tenant?.currency)} />
                            <Detail label={t('Payments')} value={sale.payments.map((p) => `${t(p.method)} ${money(p.amount, '')}`).join(', ')} />
                            {sale.prescription && (
                                <>
                                    <Detail label={t('Doctor')} value={sale.prescription.doctor_name || '—'} />
                                    <Detail label={t('SLMC No')} value={sale.prescription.slmc_no || '—'} />
                                    {sale.prescription.image_path && (
                                        <div>
                                            <dt className="text-xs text-ink-soft">{t('Rx Image')}</dt>
                                            <dd>
                                                <button type="button" onClick={() => setRxImageModal(true)} className="text-sm font-semibold text-brand-600 hover:underline">
                                                    {t('View Prescription')}
                                                </button>
                                            </dd>
                                        </div>
                                    )}
                                </>
                            )}
                            {sale.offline_ref && <Detail label={t('Offline reference')} value={sale.offline_ref} />}
                            {sale.void_reason && <Detail label={t('Void reason')} value={sale.void_reason} />}
                        </dl>

                        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
                            <div>
                                <div className="mb-2 text-xs font-medium text-ink-soft">{t('Print language')}</div>
                                <div className="flex gap-2">
                                    {Object.entries(locales ?? {}).map(([code, label]) => (
                                        <Button key={code} size="sm" variant={printLocale === code ? 'primary' : 'secondary'} onClick={() => setPrintLocale(code)}>
                                            <span lang={code}>{label}</span>
                                        </Button>
                                    ))}
                                </div>
                            </div>
                            {isPharmacy && (
                                <div>
                                    <div className="mb-2 text-xs font-medium text-ink-soft">{t('Preview mode')}</div>
                                    <div className="flex gap-2">
                                        <Button size="sm" variant={printMode === 'receipt' ? 'primary' : 'secondary'} onClick={() => setPrintMode('receipt')}>
                                            {t('Thermal Receipt')}
                                        </Button>
                                        <Button size="sm" variant={printMode === 'labels' ? 'primary' : 'secondary'} onClick={() => setPrintMode('labels')}>
                                            {t('Dosage Labels (50×30mm)')}
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </Card>

                    <Card title={t('Items')} padded={false}>
                        <Table head={[t('Item'), t('Batch / Expiry'), { label: t('Qty'), right: true }, { label: t('Unit Price'), right: true }, { label: t('Total'), right: true }]}>
                            {sale.items.map((item) => {
                                const dosageText = formatDosageText(item.dosage_instruction_json, printLocale);
                                return (
                                    <tr key={item.id}>
                                        <td className="px-4 py-2.5">
                                            <div className="font-semibold">
                                                {item.brand_name ? `${item.brand_name} ${item.strength || ''}` : tr(item.name)}
                                            </div>
                                            {item.generic_name && <div className="text-xs text-ink-soft">{item.generic_name}</div>}
                                            {dosageText && (
                                                <div className="mt-1 inline-block rounded bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700" lang={printLocale}>
                                                    {dosageText}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-xs text-ink-soft">
                                            {item.batch_no ? (
                                                <>
                                                    <div className="font-mono font-semibold text-ink">{item.batch_no}</div>
                                                    {item.expiry_date && <div>Exp: {item.expiry_date}</div>}
                                                </>
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                        <td className="tabular px-4 py-2.5 text-right">
                                            {num(item.quantity, 2)} {item.unit_name}
                                        </td>
                                        <td className="tabular px-4 py-2.5 text-right">{money(item.unit_price, tenant?.currency)}</td>
                                        <td className="tabular px-4 py-2.5 text-right font-semibold">{money(item.line_total, tenant?.currency)}</td>
                                    </tr>
                                );
                            })}
                        </Table>
                    </Card>
                </div>

                <div className="rounded-xl border border-line bg-white p-3 shadow-sm">
                    {printMode === 'warranty' && showWarranty ? (
                        <div className="print-area w-[185mm] max-w-full">
                            <WarrantyCertificate sale={sale} />
                        </div>
                    ) : printMode === 'labels' && isPharmacy ? (
                        <div className="print-area">
                            <DosageLabels sale={sale} locale={printLocale} />
                        </div>
                    ) : (
                        <Receipt sale={{ ...sale, locale: printLocale }} tenant={tenant} dictionary={translations} locale={printLocale} />
                    )}
                </div>
            </div>

            <Modal open={voiding} title={t('Void sale')} onClose={() => setVoiding(false)}>
                <form
                    className="space-y-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post(`/pos/sales/${sale.id}/void`, { onSuccess: () => setVoiding(false) });
                    }}
                >
                    <p className="text-sm text-ink-soft">{t('Stock, credit and loyalty will be reversed. A manager PIN is required.')}</p>
                    <Field label={t('Reason')} error={form.errors.reason}>
                        <Input value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} autoFocus />
                    </Field>
                    <Field label={t('Manager PIN')} error={form.errors.pin || form.errors.sale}>
                        <Input type="password" inputMode="numeric" value={form.data.pin} onChange={(e) => form.setData('pin', e.target.value)} />
                    </Field>
                    <Button type="submit" variant="danger" className="w-full" disabled={form.processing}>
                        {t('Confirm void')}
                    </Button>
                </form>
            </Modal>

            <Modal open={rxImageModal} title={t('Prescription Image')} onClose={() => setRxImageModal(false)} wide>
                {sale.prescription?.image_path && (
                    <img src={sale.prescription.image_path} alt="Prescription" className="mx-auto max-h-[70vh] rounded-lg object-contain" />
                )}
            </Modal>
        </>
    );
}

function Detail({ label, value }) {
    return (
        <div>
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="font-medium">{value}</dd>
        </div>
    );
}
