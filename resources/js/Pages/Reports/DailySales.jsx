import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, PageHeader, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function DailySales({ filters, summary, byPayment, daily }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);

    const apply = (e) => {
        e.preventDefault();
        router.get('/reports/daily-sales', { from, to }, { preserveState: true, replace: true });
    };

    return (
        <>
            <Head title={t('Daily Sales')} />
            <PageHeader
                title={t('Daily Sales Report')}
                subtitle={t('Branch revenue breakdown by day and payment method.')}
                actions={
                    <>
                        <a
                            href={`/reports/daily-sales?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&export=csv`}
                            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                        >
                            ⬇ {t('Export Excel (CSV)')}
                        </a>
                        <Button variant="secondary" onClick={() => window.print()}>{t('Print')}</Button>
                    </>
                }
            />

            <form onSubmit={apply} className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-3">
                <Field label={t('From')}>
                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </Field>
                <Field label={t('To')}>
                    <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </Field>
                <Button type="submit">{t('Apply')}</Button>
            </form>

            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs text-ink-soft">{t('Total Revenue')}</div>
                    <div className="tabular mt-1 text-xl font-bold">{money(summary.revenue, tenant?.currency)}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs text-ink-soft">{t('Completed Sales')}</div>
                    <div className="tabular mt-1 text-xl font-bold">{num(summary.count, 0)}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs text-ink-soft">{t('Avg Bill Value')}</div>
                    <div className="tabular mt-1 text-xl font-bold">{money(summary.avg_bill, tenant?.currency)}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs text-ink-soft">{t('Discounts Given')}</div>
                    <div className="tabular mt-1 text-xl font-bold">{money(summary.discount, tenant?.currency)}</div>
                </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <Card title={t('By Day')} padded={false} className="lg:col-span-2">
                    <Table
                        head={[t('Date'), { label: t('Sales'), right: true }, { label: t('Discount'), right: true }, { label: t('Revenue'), right: true }]}
                        empty={daily.length === 0 && <Empty>{t('No sales in this range.')}</Empty>}
                    >
                        {daily.map((row) => (
                            <tr key={row.day}>
                                <td className="px-4 py-2.5 font-medium">{row.day}</td>
                                <td className="tabular px-4 py-2.5 text-right">{row.sales_count}</td>
                                <td className="tabular px-4 py-2.5 text-right text-ink-soft">{money(row.discount, tenant?.currency)}</td>
                                <td className="tabular px-4 py-2.5 text-right font-semibold">{money(row.revenue, tenant?.currency)}</td>
                            </tr>
                        ))}
                    </Table>
                </Card>

                <Card title={t('By Payment Method')} padded={false}>
                    <Table
                        head={[t('Method'), { label: t('Txns'), right: true }, { label: t('Amount'), right: true }]}
                        empty={byPayment.length === 0 && <Empty>{t('No payments recorded.')}</Empty>}
                    >
                        {byPayment.map((p) => (
                            <tr key={p.method}>
                                <td className="px-4 py-2.5">
                                    <Badge tone="brand">{t(p.method)}</Badge>
                                </td>
                                <td className="tabular px-4 py-2.5 text-right">{p.count}</td>
                                <td className="tabular px-4 py-2.5 text-right font-semibold">{money(p.total, tenant?.currency)}</td>
                            </tr>
                        ))}
                    </Table>
                </Card>
            </div>
        </>
    );
}
