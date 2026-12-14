import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, PageHeader, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function ProfitMargin({ filters, summary, items }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);

    const apply = (e) => {
        e.preventDefault();
        router.get('/reports/profit-margin', { from, to }, { preserveState: true, replace: true });
    };

    return (
        <>
            <Head title={t('Profit Margin')} />
            <PageHeader
                title={t('Profit Margin Report')}
                subtitle={t('Effective cost (including free pharma bonus amortization) vs net sales revenue.')}
                actions={
                    <>
                        <a
                            href={`/reports/profit-margin?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&export=csv`}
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
                    <div className="text-xs text-ink-soft">{t('Revenue')}</div>
                    <div className="tabular mt-1 text-xl font-bold">{money(summary.revenue, tenant?.currency)}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs text-ink-soft">{t('COGS')}</div>
                    <div className="tabular mt-1 text-xl font-bold">{money(summary.cost, tenant?.currency)}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs text-ink-soft">{t('Gross Profit')}</div>
                    <div className="tabular mt-1 text-xl font-bold text-brand-700">{money(summary.profit, tenant?.currency)}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="text-xs text-ink-soft">{t('Margin %')}</div>
                    <div className="tabular mt-1 text-xl font-bold">{summary.margin_pct}%</div>
                </div>
            </div>

            <Card padded={false}>
                <Table
                    head={[t('Medicine / Product'), { label: t('Qty Sold'), right: true }, { label: t('Revenue'), right: true }, { label: t('Cost'), right: true }, { label: t('Profit'), right: true }, { label: t('Margin'), right: true }]}
                    empty={items.length === 0 && <Empty>{t('No sales data in this range.')}</Empty>}
                >
                    {items.map((item) => (
                        <tr key={item.product_id} className="hover:bg-paper/60">
                            <td className="px-4 py-2.5">
                                <div className="font-semibold">{item.name} {item.strength || ''}</div>
                                {item.generic_name && <div className="text-xs text-ink-soft">{item.generic_name}</div>}
                            </td>
                            <td className="tabular px-4 py-2.5 text-right">{num(item.qty_sold, 1)}</td>
                            <td className="tabular px-4 py-2.5 text-right">{money(item.revenue, tenant?.currency)}</td>
                            <td className="tabular px-4 py-2.5 text-right text-ink-soft">{money(item.cost, tenant?.currency)}</td>
                            <td className="tabular px-4 py-2.5 text-right font-semibold text-brand-700">{money(item.profit, tenant?.currency)}</td>
                            <td className="tabular px-4 py-2.5 text-right">
                                <Badge tone={item.margin_pct >= 20 ? 'brand' : item.margin_pct >= 10 ? 'warn' : 'danger'}>{item.margin_pct}%</Badge>
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
        </>
    );
}
