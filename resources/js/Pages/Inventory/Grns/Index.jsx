import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Modal, PageHeader, Pagination, Table } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money, num } from '../../../lib/util';

export default function GrnIndex({ grns }) {
    const { t, tr } = useT();
    const { tenant } = usePage().props;
    const isPharmacy = Boolean(tenant?.features?.includes('pharmacy'));
    const [selected, setSelected] = useState(null);

    return (
        <>
            <Head title={isPharmacy ? t('Goods Received (GRN)') : t('Goods Received')} />
            <PageHeader
                title={isPharmacy ? t('Goods Received (GRN)') : t('Goods Received')}
                actions={<Button href="/inventory/grns/create">+ {t('Receive stock')}</Button>}
            />
            <Card padded={false}>
                <Table
                    head={[
                        t('GRN'),
                        t('Date'),
                        t('Supplier'),
                        t('Supplier invoice'),
                        ...(isPharmacy ? [t('Status'), t('Due Date')] : []),
                        { label: t('Items'), right: true },
                        { label: t('Total'), right: true },
                        '',
                    ]}
                    empty={grns.data.length === 0 && <Empty>{t('No GRNs yet.')}</Empty>}
                >
                    {grns.data.map((grn) => (
                        <tr key={grn.id} className="hover:bg-paper/60">
                            <td className="px-4 py-2.5 font-semibold">{grn.grn_no}</td>
                            <td className="px-4 py-2.5 text-xs text-ink-soft">{new Date(grn.created_at).toLocaleString('en-GB')}</td>
                            <td className="px-4 py-2.5">{grn.supplier?.name ?? '—'}</td>
                            <td className="px-4 py-2.5 text-xs">{grn.supplier_invoice ?? '—'}</td>
                            {isPharmacy && (
                                <>
                                    <td className="px-4 py-2.5">
                                        <Badge tone={grn.payment_status === 'paid' ? 'brand' : grn.payment_status === 'partial' ? 'warn' : 'danger'}>
                                            {t(grn.payment_status || 'unpaid')}
                                        </Badge>
                                    </td>
                                    <td className="px-4 py-2.5 text-xs text-ink-soft">
                                        {grn.due_date ? String(grn.due_date).slice(0, 10) : '—'}
                                    </td>
                                </>
                            )}
                            <td className="tabular px-4 py-2.5 text-right">{grn.items_count}</td>
                            <td className="tabular px-4 py-2.5 text-right font-semibold">{money(grn.total, tenant?.currency)}</td>
                            <td className="px-4 py-2.5 text-right">
                                <button type="button" onClick={() => setSelected(grn)} className="text-xs font-semibold text-brand-700 hover:underline">
                                    {t('View')}
                                </button>
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={grns.links} />

            <Modal open={Boolean(selected)} wide title={selected ? `${selected.grn_no} · ${selected.supplier?.name || ''}` : ''} onClose={() => setSelected(null)}>
                {selected && (
                    <div className="space-y-3">
                        <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-paper p-3 text-xs">
                            <span>{t('Invoice')}: <b>{selected.supplier_invoice || '—'}</b></span>
                            <span>{t('Date')}: <b>{new Date(selected.created_at).toLocaleString('en-GB')}</b></span>
                            <span>{t('Paid')}: <b>{money(selected.paid_amount ?? 0, tenant?.currency)}</b></span>
                            <span>{t('Total')}: <b>{money(selected.total, tenant?.currency)}</b></span>
                        </div>
                        <Table head={[t('Item'), t('Batch / Expiry'), { label: t('Paid + Bonus'), right: true }, { label: t('Cost'), right: true }, { label: t('MRP'), right: true }]}>
                            {(selected.items ?? []).map((item) => (
                                <tr key={item.id}>
                                    <td className="px-3 py-2 font-medium">
                                        {item.product?.brand_name
                                            ? `${item.product.brand_name} ${item.product.strength || ''}`
                                            : tr(item.product?.name)}
                                    </td>
                                    <td className="px-3 py-2 text-xs text-ink-soft">
                                        <span className="font-mono font-semibold text-ink">{item.batch_no || '—'}</span>
                                        {item.expiry_date && ` · Exp ${String(item.expiry_date).slice(0, 10)}`}
                                    </td>
                                    <td className="tabular px-3 py-2 text-right text-xs">
                                        {Number(item.paid_qty) > 0 || Number(item.free_bonus_qty) > 0
                                            ? `${num(item.paid_qty, 0)} + ${num(item.free_bonus_qty, 0)} free (${item.unit_type || 'box'})`
                                            : `${num(item.quantity, 2)} ${item.product?.base_unit || ''}`}
                                    </td>
                                    <td className="tabular px-3 py-2 text-right text-xs">{money(item.unit_cost || item.cost_price, tenant?.currency)}</td>
                                    <td className="tabular px-3 py-2 text-right text-xs">{item.mrp > 0 ? money(item.mrp, tenant?.currency) : '—'}</td>
                                </tr>
                            ))}
                        </Table>
                    </div>
                )}
            </Modal>
        </>
    );
}
