import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, PageHeader, Pagination, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { num } from '../../lib/util';

export default function ControlledDrugs({ filters, logs }) {
    const { t } = useT();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);

    const apply = (e) => {
        e.preventDefault();
        router.get('/reports/controlled-drugs', { from, to }, { preserveState: true, replace: true });
    };

    return (
        <>
            <Head title={t('Controlled Drugs Register')} />
            <PageHeader
                title={t('Controlled Drugs Register')}
                subtitle={t('NMRA Schedule II-B audit register — every controlled drug sale with Patient, Doctor SLMC, Batch, and Dispenser.')}
                actions={
                    <>
                        <a
                            href={`/reports/controlled-drugs?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&export=csv`}
                            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                        >
                            ⬇ {t('Export Excel (CSV)')}
                        </a>
                        <Button variant="secondary" onClick={() => window.print()}>{t('Print Register')}</Button>
                    </>
                }
            />

            <form onSubmit={apply} className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-3 print:hidden">
                <Field label={t('From')}>
                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </Field>
                <Field label={t('To')}>
                    <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </Field>
                <Button type="submit">{t('Apply')}</Button>
            </form>

            <Card padded={false}>
                <Table
                    head={[t('Date / Time'), t('Medicine'), t('Batch'), t('Qty'), t('Patient'), t('Doctor & SLMC'), t('Dispenser'), t('Invoice / Status')]}
                    empty={logs.data.length === 0 && <Empty>{t('No controlled drugs dispensed in this period.')}</Empty>}
                >
                    {logs.data.map((log) => {
                        const voided = log.sale?.status === 'voided';
                        return (
                            <tr key={log.id} className={`hover:bg-paper/60 ${voided ? 'bg-danger-50/40 opacity-75' : ''}`}>
                                <td className="px-4 py-2.5 text-xs text-ink-soft">{new Date(log.dispensed_at).toLocaleString()}</td>
                                <td className="px-4 py-2.5">
                                    <div className="font-semibold">{log.product?.brand_name || '—'}</div>
                                    <div className="text-xs text-ink-soft">{log.product?.generic_name} {log.product?.strength}</div>
                                </td>
                                <td className="px-4 py-2.5 font-mono text-xs">{log.batch_no || '—'}</td>
                                <td className={`tabular px-4 py-2.5 font-semibold ${voided ? 'line-through text-danger-600' : ''}`}>
                                    {log.unit_label || num(log.qty_in_base_units, 0)}
                                </td>
                                <td className="px-4 py-2.5 text-xs">
                                    <div className="font-medium">{log.patient_name || '—'}</div>
                                    <div className="text-ink-soft">{log.patient_phone || ''} {log.patient_nic ? `· ${log.patient_nic}` : ''}</div>
                                </td>
                                <td className="px-4 py-2.5 text-xs">
                                    <div className="font-medium">{log.doctor_name || '—'}</div>
                                    <Badge tone="danger">{log.slmc_no || 'Missing SLMC'}</Badge>
                                </td>
                                <td className="px-4 py-2.5 text-xs text-ink-soft">{log.dispenser?.name || '—'}</td>
                                <td className="px-4 py-2.5 text-xs">
                                    <div className="flex items-center gap-1.5">
                                        {log.sale && (
                                            <Link href={`/pos/sales/${log.sale.id}`} className="font-semibold text-brand-600 hover:underline">
                                                {log.sale.invoice_no}
                                            </Link>
                                        )}
                                        {voided && (
                                            <Badge tone="danger" title={log.sale?.void_reason || ''}>
                                                {t('VOIDED')}
                                            </Badge>
                                        )}
                                    </div>
                                    {voided && log.sale?.void_reason && (
                                        <div className="mt-0.5 text-[11px] text-danger-600">{log.sale.void_reason}</div>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </Table>
            </Card>
            <Pagination links={logs.links} />
        </>
    );
}
