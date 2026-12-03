import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, PageHeader } from '../Components/ui';
import { useT } from '../lib/i18n';
import { money, num } from '../lib/util';

export default function Dashboard({ stats, last7, topProducts, lowStock, expiring, expiryTabs, recentSales }) {
    const { t } = useT();
    const { tenant, auth } = usePage().props;
    const isPharmacy = tenant?.features?.includes('pharmacy');
    const isOwner = Boolean(auth.user?.is_owner);
    const peak = Math.max(1, ...last7.map((day) => day.total));
    const currency = tenant?.currency;

    const [expiryTab, setExpiryTab] = useState('expired');

    const tiles = isPharmacy
        ? [
              { label: t("Today's Revenue"), value: money(stats.revenue, currency), accent: 'border-l-brand-600' },
              { label: t('Sales Today'), value: num(stats.sales_count, 0), accent: 'border-l-brand-500' },
              isOwner
                  ? { label: t('Gross Profit'), value: money(stats.gross_profit ?? 0, currency), accent: 'border-l-emerald-600' }
                  : { label: t('Prescriptions Today'), value: num(stats.prescriptions_today ?? 0, 0), accent: 'border-l-brand-500' },
              {
                  label: t('Expiring / Expired Value'),
                  value: money(stats.expiring_value ?? 0, currency),
                  accent: stats.expiring_value > 0 ? 'border-l-danger-600 text-danger-600' : 'border-l-saffron-500',
              },
          ]
        : [
              { label: t("Today's revenue"), value: money(stats.revenue, currency), accent: 'border-l-brand-600' },
              { label: t('Sales today'), value: num(stats.sales_count, 0), accent: 'border-l-brand-500' },
              isOwner
                  ? { label: t('Gross profit'), value: money(stats.gross_profit ?? 0, currency), accent: 'border-l-emerald-600' }
                  : { label: t('Tax collected'), value: money(stats.tax, currency), accent: 'border-l-saffron-500' },
              { label: t('Tax collected'), value: money(stats.tax, currency), accent: 'border-l-saffron-500' },
          ];

    const activeExpiryList = expiryTabs ? (expiryTabs[expiryTab] ?? []) : [];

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
                    <div key={tile.label} className={`rounded-xl border border-line border-l-4 bg-surface p-4 ${tile.accent}`}>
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

                {/* 3-Tab Color-Coded Pharmacy Expiry Panel */}
                {isPharmacy && expiryTabs ? (
                    <Card
                        title={t('Batch & Expiry Monitor')}
                        padded={false}
                        className="lg:col-span-2"
                        actions={
                            <Link href="/reports/batch-expiry" className="text-xs font-semibold text-brand-600 hover:underline">
                                {t('Full Report')} →
                            </Link>
                        }
                    >
                        <div className="flex border-b border-line bg-paper/50 p-1.5 gap-1.5">
                            <button
                                type="button"
                                onClick={() => setExpiryTab('expired')}
                                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                                    expiryTab === 'expired' ? 'bg-danger-600 text-white shadow-sm' : 'text-danger-600 hover:bg-danger-50'
                                }`}
                            >
                                {t('Expired')} ({expiryTabs.expired.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setExpiryTab('within_30')}
                                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                                    expiryTab === 'within_30' ? 'bg-orange-600 text-white shadow-sm' : 'text-orange-700 hover:bg-orange-50'
                                }`}
                            >
                                ≤ 30 {t('Days')} ({expiryTabs.within_30.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setExpiryTab('within_90')}
                                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                                    expiryTab === 'within_90' ? 'bg-saffron-500 text-ink shadow-sm' : 'text-saffron-700 hover:bg-saffron-100/70'
                                }`}
                            >
                                ≤ 90 {t('Days')} ({expiryTabs.within_90.length})
                            </button>
                        </div>

                        {activeExpiryList.length === 0 ? (
                            <Empty>{t('No batches in this expiry window.')}</Empty>
                        ) : (
                            <ul className="divide-y divide-line">
                                {activeExpiryList.map((batch) => (
                                    <li key={batch.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                                        <div className="min-w-0">
                                            <div className="truncate font-medium">
                                                {batch.name} {batch.strength && <span className="text-ink-soft">{batch.strength}</span>}
                                            </div>
                                            <div className="text-xs text-ink-soft">
                                                {t('Batch')} <b>{batch.batch_no}</b> · {num(batch.quantity, 0)} {batch.unit} · {t('Exp')}: {batch.expiry_date}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="tabular text-xs font-semibold text-ink-soft">{money(batch.cost_value, currency)}</span>
                                            <Badge tone={batch.days <= 0 ? 'danger' : batch.days <= 30 ? 'warn' : 'neutral'}>
                                                {batch.days <= 0 ? t('Expired') : t(':days days', { days: batch.days })}
                                            </Badge>
                                            {auth.user?.is_manager && batch.days <= 30 && (
                                                <Link
                                                    href={`/inventory/returns?batch_id=${batch.id}`}
                                                    className="rounded-md border border-line px-2 py-0.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                                                >
                                                    {t('Return')}
                                                </Link>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                ) : (
                    tenant?.features?.includes('batches') && (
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
                    )
                )}

                <Card title={t('Low stock')} padded={false}>
                    {lowStock.length === 0 && <Empty>{t('All stock levels look healthy.')}</Empty>}
                    <ul className="divide-y divide-line">
                        {lowStock.map((item, index) => (
                            <li key={index} className="flex items-center justify-between px-4 py-2.5 text-sm">
                                <span className="truncate">{item.name}</span>
                                <Badge tone={item.quantity <= 0 ? 'danger' : 'warn'}>
                                    {num(item.quantity, 1)} {item.unit}
                                </Badge>
                            </li>
                        ))}
                    </ul>
                </Card>

                <Card title={t('Recent sales')} padded={false} className="lg:col-span-3">
                    {recentSales.length === 0 && <Empty>{t('No sales yet.')}</Empty>}
                    <ul className="divide-y divide-line sm:grid sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
                        {recentSales.map((sale) => (
                            <li key={sale.id} className="border-b border-line sm:border-r">
                                <Link href={`/pos/sales/${sale.id}`} className="flex items-center justify-between px-4 py-3 text-sm hover:bg-paper">
                                    <span className="font-medium">{sale.invoice_no}</span>
                                    <span className="flex items-center gap-2">
                                        {sale.status === 'voided' && <Badge tone="danger">{t('Voided')}</Badge>}
                                        <span className="tabular font-semibold">{money(sale.total, currency)}</span>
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
