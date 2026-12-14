import { Head, Link, router, usePage } from '@inertiajs/react';
import { Badge, Button, Card, Empty, PageHeader, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function BatchExpiry({ bucket, batches, totals }) {
    const { t } = useT();
    const { tenant, auth } = usePage().props;

    const setBucket = (b) => router.get('/reports/batch-expiry', { bucket: b }, { preserveState: true, replace: true });

    return (
        <>
            <Head title={t('Batch Expiry Report')} />
            <PageHeader
                title={t('Batch Expiry Report')}
                subtitle={t('Track expired stock and near-expiry value at risk for timely distributor returns.')}
                actions={
                    <>
                        <a
                            href={`/reports/batch-expiry?bucket=${encodeURIComponent(bucket)}&export=csv`}
                            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                        >
                            ⬇ {t('Export Excel (CSV)')}
                        </a>
                        <Button variant="secondary" onClick={() => window.print()}>{t('Print')}</Button>
                    </>
                }
            />

            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button type="button" onClick={() => setBucket('expired')} className="rounded-xl border border-danger-600/30 bg-danger-50/60 p-4 text-left transition hover:bg-danger-50">
                    <div className="text-xs font-semibold text-danger-600">{t('Expired Value (Blocked)')}</div>
                    <div className="tabular mt-1 text-xl font-bold text-danger-600">{money(totals.expired_cost, tenant?.currency)}</div>
                </button>
                <button type="button" onClick={() => setBucket('30')} className="rounded-xl border border-orange-500/30 bg-orange-50 p-4 text-left transition hover:bg-orange-100/70">
                    <div className="text-xs font-semibold text-orange-700">{t('Expiring ≤ 30 Days (Action / Return)')}</div>
                    <div className="tabular mt-1 text-xl font-bold text-orange-700">{money(totals.within_30_cost, tenant?.currency)}</div>
                </button>
                <button type="button" onClick={() => setBucket('90')} className="rounded-xl border border-saffron-500/40 bg-saffron-100/60 p-4 text-left transition hover:bg-saffron-100">
                    <div className="text-xs font-semibold text-saffron-700">{t('Expiring 31–90 Days')}</div>
                    <div className="tabular mt-1 text-xl font-bold text-saffron-700">{money(totals.within_90_cost, tenant?.currency)}</div>
                </button>
            </div>

            <div className="mb-3 flex flex-wrap gap-2">
                {[
                    ['all', t('All Batches')],
                    ['expired', t('Expired')],
                    ['30', t('≤ 30 Days')],
                    ['90', t('31–90 Days')],
                ].map(([key, label]) => (
                    <Button key={key} size="sm" variant={bucket === key ? 'primary' : 'secondary'} onClick={() => setBucket(key)}>
                        {label}
                    </Button>
                ))}
            </div>

            <Card padded={false}>
                <Table
                    head={[t('Medicine'), t('Batch / Rack'), t('Expiry'), t('Status'), { label: t('Qty'), right: true }, { label: t('Cost Value'), right: true }, '']}
                    empty={batches.length === 0 && <Empty>{t('No batches found for this filter.')}</Empty>}
                >
                    {batches.map((b) => (
                        <tr key={b.id} className="hover:bg-paper/60">
                            <td className="px-4 py-2.5">
                                <div className="font-semibold">{b.product_name} {b.strength || ''}</div>
                                <div className="text-xs text-ink-soft">{b.generic_name || ''}</div>
                            </td>
                            <td className="px-4 py-2.5 text-xs">
                                <div className="font-mono font-semibold">{b.batch_no}</div>
                                {b.rack_location && <div className="text-ink-soft">{t('Rack')}: {b.rack_location}</div>}
                            </td>
                            <td className="px-4 py-2.5 text-xs">{b.expiry_date || '—'}</td>
                            <td className="px-4 py-2.5">
                                <Badge tone={b.days !== null && b.days <= 0 ? 'danger' : b.days !== null && b.days <= 30 ? 'warn' : 'brand'}>
                                    {b.days === null ? 'N/A' : b.days <= 0 ? t('Expired') : t(':days days', { days: b.days })}
                                </Badge>
                            </td>
                            <td className="tabular px-4 py-2.5 text-right">{num(b.qty_in_base_units, 0)} {b.base_unit_name}</td>
                            <td className="tabular px-4 py-2.5 text-right font-semibold">{money(b.cost_value, tenant?.currency)}</td>
                            <td className="px-4 py-2.5 text-right">
                                {auth.user?.is_manager && (
                                    <Link href={`/inventory/returns?batch_id=${b.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
                                        {t('Return')}
                                    </Link>
                                )}
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
        </>
    );
}
