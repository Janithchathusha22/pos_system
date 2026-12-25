import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import DosageLabels, { formatDosageText } from '../../../Components/DosageLabels';
import PrintPortal from '../../../Components/PrintPortal';
import Receipt from '../../../Components/Receipt';
import WarrantyCertificate from '../../../Components/WarrantyCertificate';
import { Badge, Button, Card, Checkbox, Field, Input, Modal, PageHeader, Select, Table } from '../../../Components/ui';
import { downloadElementAsPdf, downloadElementAsPng } from '../../../lib/downloadInvoice';
import { useT } from '../../../lib/i18n';
import { money, num } from '../../../lib/util';
import { buildSaleWhatsAppUrl } from '../../../lib/whatsapp';

export default function SaleShow({ sale }) {
    const { t, tr } = useT();
    const { tenant, auth, translations, locales, locale } = usePage().props;
    const isPharmacy = Boolean(tenant?.features?.includes('pharmacy'));
    const isManager = Boolean(auth?.user?.is_manager);
    const showWarranty = !isPharmacy && Boolean(tenant?.features?.includes('computer') || tenant?.features?.includes('serials'));
    const [printLocale, setPrintLocale] = useState(sale.locale || locale);
    const [printMode, setPrintMode] = useState('receipt'); // 'receipt' | 'labels' | 'warranty'
    const [receiptLayout, setReceiptLayout] = useState(() => tenant?.invoice_settings?.layout || (Number(tenant?.receipt_width) === 58 ? 'thermal_58' : 'thermal_80'));
    const [voiding, setVoiding] = useState(false);
    const [returning, setReturning] = useState(false);
    const [rxImageModal, setRxImageModal] = useState(false);
    const [downloading, setDownloading] = useState(null);
    const receiptRef = useRef(null);
    const form = useForm({ pin: '', reason: '' });

    const handleDownload = async (type) => {
        if (!receiptRef.current || downloading) return;
        setDownloading(type);
        try {
            const layout = printMode === 'receipt' ? receiptLayout : 'a4';
            if (type === 'pdf') {
                await downloadElementAsPdf(receiptRef.current, sale.invoice_no, layout);
            } else {
                await downloadElementAsPng(receiptRef.current, sale.invoice_no);
            }
        } finally {
            setDownloading(null);
        }
    };

    const returnableItems = (sale.items ?? []).filter((item) => Math.max(0, Number(item.quantity) - Number(item.returned_qty || 0)) > 0.001);
    const hasReturns = (sale.returns ?? []).length > 0;

    const initReturnRows = () =>
        returnableItems.map((item) => {
            const soldSerials = (item.allocations ?? []).map((a) => a.serial).filter(Boolean);
            const alreadyRetSerials = item.returned_serials ?? [];
            const availableSerials = soldSerials.filter((s) => !alreadyRetSerials.includes(s));
            return {
                sale_item_id: item.id,
                name: item.brand_name ? `${item.brand_name} ${item.strength || ''}` : tr(item.name),
                product_type: item.product_type,
                unit_name: item.unit_name,
                unit_refund: Number(item.quantity) > 0 ? Number(item.line_total) / Number(item.quantity) : Number(item.unit_price),
                remaining: Math.max(0, Number(item.quantity) - Number(item.returned_qty || 0)),
                availableSerials,
                quantity: 0,
                serials: [],
            };
        });

    const [retRows, setRetRows] = useState([]);
    const [retMeta, setRetMeta] = useState({ refund_method: 'cash', reason: '', restock: true, pin: '' });
    const [retError, setRetError] = useState('');
    const [retBusy, setRetBusy] = useState(false);

    const openReturnModal = () => {
        setRetRows(initReturnRows());
        setRetMeta({ refund_method: 'cash', reason: '', restock: true, pin: '' });
        setRetError('');
        setReturning(true);
    };

    const toggleReturnSerial = (saleItemId, serial) => {
        setRetRows((prev) =>
            prev.map((row) => {
                if (row.sale_item_id !== saleItemId) return row;
                const exists = row.serials.includes(serial);
                const nextSerials = exists ? row.serials.filter((s) => s !== serial) : [...row.serials, serial];
                return { ...row, serials: nextSerials, quantity: nextSerials.length };
            }),
        );
    };

    const setReturnQty = (saleItemId, qty) => {
        setRetRows((prev) =>
            prev.map((row) =>
                row.sale_item_id === saleItemId
                    ? { ...row, quantity: Math.min(row.remaining, Math.max(0, Number(qty) || 0)) }
                    : row,
            ),
        );
    };

    const estimatedRefund = retRows.reduce((sum, r) => sum + Number(r.quantity || 0) * Number(r.unit_refund || 0), 0);

    const submitReturn = (e) => {
        e.preventDefault();
        const items = retRows
            .filter((r) => Number(r.quantity) > 0)
            .map((r) => ({
                sale_item_id: r.sale_item_id,
                quantity: Number(r.quantity),
                serials: r.serials.length ? r.serials : null,
            }));

        if (items.length === 0) {
            setRetError(t('Select at least one item quantity to return.'));
            return;
        }
        if (!retMeta.reason.trim()) {
            setRetError(t('Please enter a return reason.'));
            return;
        }

        setRetBusy(true);
        setRetError('');
        router.post(
            `/pos/sales/${sale.id}/return`,
            {
                items,
                refund_method: retMeta.refund_method,
                reason: retMeta.reason,
                restock: retMeta.restock,
                pin: retMeta.pin || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRetBusy(false);
                    setReturning(false);
                },
                onError: (errors) => {
                    setRetBusy(false);
                    setRetError(Object.values(errors)[0] || t('Return failed.'));
                },
            },
        );
    };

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
                        <Button variant="secondary" disabled={Boolean(downloading)} onClick={() => handleDownload('png')}>
                            {downloading === 'png' ? t('Preparing…') : `🖼 ${t('Download PNG')}`}
                        </Button>
                        <Button variant="primary" disabled={Boolean(downloading)} onClick={() => handleDownload('pdf')}>
                            {downloading === 'pdf' ? t('Preparing…') : `⬇ ${t('Download PDF')}`}
                        </Button>
                        <a
                            href={buildSaleWhatsAppUrl(sale, tenant)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                        >
                            💬 {t('WhatsApp Bill')}
                        </a>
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
                        {sale.status === 'completed' && returnableItems.length > 0 && (
                            <Button variant="secondary" onClick={openReturnModal}>
                                ↩ {t('Return Items')}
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
                            <div>
                                <div className="mb-2 text-xs font-medium text-ink-soft">{t('Preview mode')}</div>
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        size="sm"
                                        variant={printMode === 'receipt' && receiptLayout !== 'a4' ? 'primary' : 'secondary'}
                                        onClick={() => {
                                            setPrintMode('receipt');
                                            setReceiptLayout(Number(tenant?.receipt_width) === 58 ? 'thermal_58' : 'thermal_80');
                                        }}
                                    >
                                        {t('Thermal Receipt')}
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant={printMode === 'receipt' && receiptLayout === 'a4' ? 'primary' : 'secondary'}
                                        onClick={() => {
                                            setPrintMode('receipt');
                                            setReceiptLayout('a4');
                                        }}
                                    >
                                        📄 {t('A4 Invoice')}
                                    </Button>
                                    {isPharmacy && (
                                        <Button size="sm" variant={printMode === 'labels' ? 'primary' : 'secondary'} onClick={() => setPrintMode('labels')}>
                                            {t('Dosage Labels (50×30mm)')}
                                        </Button>
                                    )}
                                </div>
                            </div>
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
                                            <div>
                                                {num(item.quantity, 2)} {item.unit_name}
                                            </div>
                                            {Number(item.returned_qty) > 0 && (
                                                <Badge tone="warn" className="mt-0.5">
                                                    ↩ {num(item.returned_qty, 2)} {t('returned')}
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="tabular px-4 py-2.5 text-right">{money(item.unit_price, tenant?.currency)}</td>
                                        <td className="tabular px-4 py-2.5 text-right font-semibold">{money(item.line_total, tenant?.currency)}</td>
                                    </tr>
                                );
                            })}
                        </Table>
                    </Card>

                    {hasReturns && (
                        <Card title={t('Returns & Credit Notes')} padded={false}>
                            <div className="divide-y divide-line">
                                {sale.returns.map((ret) => (
                                    <div key={ret.id} className="p-4 text-xs">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono font-bold text-ink">{ret.return_no}</span>
                                                <Badge tone="warn">{t(ret.refund_method.replace('_', ' '))}</Badge>
                                                <Badge tone={ret.restock ? 'brand' : 'danger'}>
                                                    {ret.restock ? t('Restocked') : t('Damaged / Not Restocked')}
                                                </Badge>
                                            </div>
                                            <span className="tabular text-sm font-extrabold text-danger-600">
                                                − {money(ret.refund_total, tenant?.currency)}
                                            </span>
                                        </div>
                                        <div className="mt-1 text-ink-soft">
                                            {t('Reason')}: <b className="text-ink">{ret.reason}</b> · {new Date(ret.created_at).toLocaleString('en-GB')}
                                            {ret.user_name && ` · ${ret.user_name}`}
                                        </div>
                                        <ul className="mt-2 space-y-1 rounded-xl bg-paper p-2.5">
                                            {ret.items.map((ri) => (
                                                <li key={ri.id} className="flex items-center justify-between gap-2">
                                                    <span>
                                                        <b>{ri.product_name}</b> × {num(ri.quantity, 2)}
                                                        {ri.returned_serials?.length > 0 && (
                                                            <span className="ml-1.5 font-mono text-[10px] text-ink-soft">
                                                                (S/N: {ri.returned_serials.join(', ')})
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className="tabular font-semibold">{money(ri.refund_amount, tenant?.currency)}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </div>

                <div className="rounded-xl border border-line bg-white p-3 shadow-sm">
                    <div ref={receiptRef} className="inline-block bg-white">
                        {printMode === 'warranty' && showWarranty ? (
                            <div className="w-[185mm] max-w-full">
                                <WarrantyCertificate sale={sale} />
                            </div>
                        ) : printMode === 'labels' && isPharmacy ? (
                            <DosageLabels sale={sale} locale={printLocale} />
                        ) : (
                            <Receipt
                                forPrint
                                sale={{ ...sale, locale: printLocale }}
                                tenant={tenant}
                                dictionary={translations}
                                locale={printLocale}
                                layoutOverride={receiptLayout}
                            />
                        )}
                    </div>
                </div>

                <PrintPortal>
                    {printMode === 'warranty' && showWarranty ? (
                        <WarrantyCertificate sale={sale} />
                    ) : printMode === 'labels' && isPharmacy ? (
                        <DosageLabels sale={sale} locale={printLocale} />
                    ) : (
                        <Receipt
                            forPrint
                            sale={{ ...sale, locale: printLocale }}
                            tenant={tenant}
                            dictionary={translations}
                            locale={printLocale}
                            layoutOverride={receiptLayout}
                        />
                    )}
                </PrintPortal>
            </div>

            <Modal open={returning} wide title={`↩ ${t('Partial Sales Return')} · ${sale.invoice_no}`} onClose={() => setReturning(false)}>
                <form className="space-y-4" onSubmit={submitReturn}>
                    <p className="text-xs text-ink-soft">
                        {t('Return individual items without voiding the entire invoice. Restocked items and Serial Numbers return to active shelf stock automatically.')}
                    </p>

                    <div className="divide-y divide-line rounded-2xl border border-line bg-paper/40">
                        {retRows.map((row) => (
                            <div key={row.sale_item_id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-bold text-ink">{row.name}</div>
                                    <div className="text-xs text-ink-soft">
                                        {t('Returnable')}: <b>{num(row.remaining, 2)} {row.unit_name}</b> · {money(row.unit_refund, tenant?.currency)} / {row.unit_name}
                                    </div>
                                    {row.product_type === 'serial' && row.availableSerials.length > 0 && (
                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                            {row.availableSerials.map((sn) => {
                                                const checked = row.serials.includes(sn);
                                                return (
                                                    <button
                                                        key={sn}
                                                        type="button"
                                                        onClick={() => toggleReturnSerial(row.sale_item_id, sn)}
                                                        className={`rounded-lg px-2 py-1 font-mono text-[11px] font-bold ring-1 ring-inset transition ${
                                                            checked
                                                                ? 'bg-brand-600 text-white ring-brand-600'
                                                                : 'bg-white text-ink-soft ring-line hover:ring-brand-500'
                                                        }`}
                                                    >
                                                        {checked ? '✓ ' : ''}S/N {sn}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center gap-3">
                                    {row.product_type === 'serial' && row.availableSerials.length > 0 ? (
                                        <span className="rounded-lg bg-surface px-2.5 py-1 text-xs font-bold ring-1 ring-line">
                                            {row.serials.length} S/N
                                        </span>
                                    ) : (
                                        <Input
                                            type="number"
                                            min="0"
                                            max={row.remaining}
                                            step="any"
                                            className="tabular h-9 w-24 text-center font-bold"
                                            value={row.quantity || ''}
                                            placeholder="0"
                                            onChange={(e) => setReturnQty(row.sale_item_id, e.target.value)}
                                        />
                                    )}
                                    <div className="tabular w-24 text-right text-sm font-bold text-brand-700">
                                        {money(Number(row.quantity || 0) * Number(row.unit_refund || 0), tenant?.currency)}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Refund Method')}>
                            <Select value={retMeta.refund_method} onChange={(e) => setRetMeta({ ...retMeta, refund_method: e.target.value })}>
                                <option value="cash">{t('Cash Refund (Deducts from Shift Drawer)')}</option>
                                <option value="card">{t('Card Reversal')}</option>
                                <option value="bank">{t('Bank Transfer')}</option>
                                {sale.customer && <option value="credit_note">{t('Customer Credit Note (Khata Ledger)')}</option>}
                            </Select>
                        </Field>
                        <Field label={t('Return Reason')}>
                            <Input
                                placeholder="e.g. Wrong cable size / DOA / Exchange"
                                value={retMeta.reason}
                                onChange={(e) => setRetMeta({ ...retMeta, reason: e.target.value })}
                            />
                        </Field>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-paper px-4 py-3">
                        <Checkbox
                            label={t('Restock returned items back to active inventory')}
                            checked={retMeta.restock}
                            onChange={(e) => setRetMeta({ ...retMeta, restock: e.target.checked })}
                        />
                        <div className="text-right">
                            <div className="text-[11px] text-ink-soft">{t('Total Refund')}</div>
                            <div className="tabular text-xl font-extrabold text-danger-600">{money(estimatedRefund, tenant?.currency)}</div>
                        </div>
                    </div>

                    {!isManager && (
                        <Field label={t('Manager PIN (Required for cashiers)')}>
                            <Input
                                type="password"
                                inputMode="numeric"
                                placeholder="••••"
                                value={retMeta.pin}
                                onChange={(e) => setRetMeta({ ...retMeta, pin: e.target.value })}
                            />
                        </Field>
                    )}

                    {retError && <p className="rounded-xl bg-danger-50 px-3 py-2 text-xs font-semibold text-danger-600">{retError}</p>}

                    <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => setReturning(false)}>
                            {t('Cancel')}
                        </Button>
                        <Button type="submit" disabled={retBusy || estimatedRefund <= 0}>
                            {retBusy ? t('Processing…') : `${t('Confirm Return')} · ${money(estimatedRefund, tenant?.currency)}`}
                        </Button>
                    </div>
                </form>
            </Modal>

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
