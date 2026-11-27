import { Head, Link, usePage } from '@inertiajs/react';
import { Badge, Button, Card, Empty, PageHeader } from '../Components/ui';
import { useT } from '../lib/i18n';
import { money, num } from '../lib/util';

export default function Dashboard({ stats, last7, topProducts, lowStock, expiring, recentSales }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const peak = Math.max(1, ...last7.map((day) => day.total));
    const currency = tenant?.currency;

    const tiles = [
        { label: t("Today's revenue"), value: money(stats.revenue, currency) },
        { label: t('Sales today'), value: num(stats.sales_count, 0) },
        { label: t('Gross profit'), value: money(stats.gross_profit, currency) },
        { label: t('Tax collected'), value: money(stats.tax, currency) },
    ];

    return (
        <>
            <Head title={t('Dashboard')} />
            <PageHeader
                title={t('Dashboard')}
                subtitle={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
                actions={
                    <Button href="/pos" variant="accent" size="lg">
                        {t('Open POS')} →
                    </Button>
                }
            />

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {tiles.map((tile) => (
                    <div key={tile.label} className="rounded-xl border border-line bg-surface p-4">
                        <div className="text-xs font-medium text-ink-soft">{tile.label}</div>
                        <div className="tabular mt-1 text-xl font-bold">{tile.value}</div>
                    </div>
                ))}
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
                <Card title={t('Last 7 days')} className="lg:col-span-2">
                    <div className="flex h-44 items-end gap-3">
                        {last7.map((day, index) => (
                            <div key={index} className="flex flex-1 flex-col items-center gap-1">
                                <div className="tabular text-[11px] text-ink-soft">{day.total > 0 ? num(day.total / 1000, 1) + 'k' : ''}</div>
                                <div
                                    className={`w-full max-w-12 rounded-t-md ${index === last7.length - 1 ? 'bg-brand-600' : 'bg-brand-100'}`}
                                    style={{ height: `${Math.max(2, (day.total / peak) * 130)}px` }}
                                    title={money(day.total, currency)}
                                />
                                <div className="text-xs text-ink-soft">{day.date}</div>
                            </div>
                        ))}
                    </div>
                </Card>

                <Card title={t('Top products (30 days)')} padded={false}>
                    {topProducts.length === 0 && <Empty>{t('No sales yet.')}</Empty>}
                    <ul className="divide-y divide-line">
                        {topProducts.map((product, index) => (
                            <li key={index} className="flex items-center justify-between px-4 py-2.5 text-sm">
                                <span className="truncate">{product.name}</span>
                                <span className="tabular font-semibold">{money(product.revenue, currency)}</span>
                            </li>
                        ))}
                    </ul>
                </Card>

                <Card title={t('Low stock')} padded={false}>
                    {lowStock.length === 0 && <Empty>{t('All stock levels look healthy.')}</Empty>}
                    <ul className="divide-y divide-line">
                        {lowStock.map((item, index) => (
                            <li key={index} className="flex items-center justify-between px-4 py-2.5 text-sm">
                                <span className="truncate">{item.name}</span>
                                <Badge tone={item.quantity <= 0 ? 'danger' : 'warn'}>
                                    {num(item.quantity, 3)} {item.unit}
                                </Badge>
                            </li>
                        ))}
                    </ul>
                </Card>

                {tenant?.features?.includes('batches') && (
                    <Card title={t('Expiring within 90 days')} padded={false}>
                        {expiring.length === 0 && <Empty>{t('Nothing expiring soon.')}</Empty>}
                        <ul className="divide-y divide-line">
                            {expiring.map((batch, index) => (
                                <li key={index} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                                    <span className="min-w-0">
                                        <span className="block truncate">{batch.name}</span>
                                        <span className="text-xs text-ink-soft">
                                            {t('Batch')} {batch.batch_no} · {num(batch.quantity, 3)}
                                        </span>
                                    </span>
                                    <Badge tone={batch.days <= 30 ? 'danger' : batch.days <= 60 ? 'warn' : 'neutral'}>
                                        {batch.days < 0 ? t('Expired') : t(':days days', { days: batch.days })}
                                    </Badge>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}

                <Card title={t('Recent sales')} padded={false} className={tenant?.features?.includes('batches') ? '' : 'lg:col-span-2'}>
                    {recentSales.length === 0 && <Empty>{t('No sales yet.')}</Empty>}
                    <ul className="divide-y divide-line">
                        {recentSales.map((sale) => (
                            <li key={sale.id}>
                                <Link href={`/pos/sales/${sale.id}`} className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-paper">
                                    <span className="font-medium">{sale.invoice_no}</span>
                                    <span className="flex items-center gap-2">
                                        {sale.status === 'voided' && <Badge tone="danger">{t('Voided')}</Badge>}
                                        <span className="tabular">{money(sale.total, currency)}</span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </Card>
            </div>
        </>
    );
}
