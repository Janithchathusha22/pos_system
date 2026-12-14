import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, PageHeader } from '../Components/ui';
import { useT } from '../lib/i18n';
import { money, num } from '../lib/util';

export default function Dashboard({ productCount = 1, stats, last7, topProducts, lowStock, expiring, expiryTabs, recentSales, computerOps }) {
    const { t } = useT();
    const { tenant, auth } = usePage().props;
    const isPharmacy = tenant?.features?.includes('pharmacy');
    const isComputer = tenant?.features?.includes('computer');
    const isOwner = Boolean(auth.user?.is_owner);
    const peak = Math.max(1, ...last7.map((day) => day.total));
    const currency = tenant?.currency;

    const [expiryTab, setExpiryTab] = useState('expired');
    const [seeding, setSeeding] = useState(false);

    const loadSamples = () => {
        setSeeding(true);
        router.post('/settings/sample-data', {}, { preserveScroll: true, onFinish: () => setSeeding(false) });
    };

    const tiles = isPharmacy
        ? [
            { label: t("Today's Revenue"), value: money(stats.revenue, currency), accent: 'border-l-brand-600' },
            { label: t('Sales Today'), value: num(stats.sales_count, 0), accent: 'border-l-brand-500' },
            isOwner
                    ? {
                        label: t('Net Profit (Today)'),
                        value: money(stats.net_profit ?? stats.gross_profit ?? 0, currency),
                        sub: `${t('Gross')}: ${money(stats.gross_profit ?? 0, '')} · ${t('Exp')}: ${money(stats.today_expenses ?? 0, '')}`,
                        href: '/finance/expenses',
                        accent: (stats.net_profit ?? 0) < 0 ? 'border-l-danger-600 text-danger-600' : 'border-l-emerald-600',
                    }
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
                    ? {
                        label: t('Net Profit (Today)'),
                        value: money(stats.net_profit ?? stats.gross_profit ?? 0, currency),
                        sub: `${t('Gross')}: ${money(stats.gross_profit ?? 0, '')} · ${t('Exp')}: ${money(stats.today_expenses ?? 0, '')}`,
                        href: '/finance/expenses',
                        accent: (stats.net_profit ?? 0) < 0 ? 'border-l-danger-600 text-danger-600' : 'border-l-emerald-600',
                    }
                    : { label: t('Tax collected'), value: money(stats.tax, currency), accent: 'border-l-saffron-500' },
            isComputer
                ? { label: t('Repairs Ready'), value: num(computerOps?.ready_repairs ?? 0, 0), accent: 'border-l-brand-500' }
                : { label: t('Tax collected'), value: money(stats.tax, currency), accent: 'border-l-saffron-500' },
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

            {isOwner && productCount === 0 && (
                <div className="fade-up mb-5 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-brand-500/30 bg-gradient-to-r from-[#041d3d] via-[#062852] to-[#0a4a42] p-5 text-white shadow-lg">
                    <div className="max-w-xl">
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                            ✨ {t('Quick Start')}
                        </div>
                        <h2 className="mt-1.5 text-lg font-extrabold">{t('Your shop catalog is empty right now')}</h2>
                        <p className="mt-0.5 text-xs text-blue-100/85">
                            {t('Populate realistic Sri Lankan sample products, serials/batches, customers, repairs, expenses, and sales in 1 click so you can test every feature immediately.')}
                        </p>
                    </div>
                    <Button variant="accent" size="lg" onClick={loadSamples} disabled={seeding}>
                        {seeding ? t('Loading Sample Data…') : `✨ ${t('Load Sample Data')}`}
                    </Button>
                </div>
            )}

            <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
                {tiles.map((tile, i) => (
                    <div
                        key={tile.label}
                        className={`relative overflow-hidden rounded-2xl p-4 shadow-[0_10px_30px_-14px_rgba(16,24,40,0.35)] ${i === 0 ? 'bg-gradient-to-br from-brand-600 to-emerald-800 text-white' : 'border border-line/80 bg-surface'
                            }`}
                    >
                        <div className={`pointer-events-none absolute -top-8 -right-8 size-24 rounded-full ${i === 0 ? 'bg-white/10' : 'bg-brand-50'}`} />
                        <div className={`relative text-[11px] font-semibold uppercase tracking-wider ${i === 0 ? 'text-emerald-100' : 'text-ink-soft'}`}>{tile.label}</div>
                        <div className={`tabular relative mt-1.5 text-2xl font-extrabold tracking-tight ${i === 0 ? '' : tile.accent.includes('text-danger') ? 'text-danger-600' : ''}`}>
                            {tile.value}
                        </div>
                        {tile.sub && (
                            <Link href={tile.href || '/finance/expenses'} className="relative mt-1 block truncate text-[11px] font-semibold text-brand-700 hover:underline">
                                {tile.sub} →
                            </Link>
                        )}
                    </div>
                ))}
            </div>

            {isComputer && computerOps && (
                <section className="fade-up relative mt-4 overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-[0_24px_60px_-28px_rgba(2,6,23,0.8)]">
                    <div className="tech-grid pointer-events-none absolute inset-0 opacity-40" />
                    <div className="pointer-events-none absolute -top-20 -right-10 size-72 rounded-full bg-violet-500/25 blur-3xl" />
                    <div className="relative flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
                            <span className="pulse-dot size-1.5 rounded-full bg-emerald-400" /> {t('Tech Shop Operations')}
                        </div>
                        <div className="flex gap-2">
                            <Link href="/computer/pc-builder" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                                {t('PC Builder')}
                            </Link>
                            <Link href="/computer/repairs" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                                {t('Repairs')}
                            </Link>
                            <Link href="/computer/warranties" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                                {t('Warranty')}
                            </Link>
                        </div>
                    </div>
                    <div className="relative mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: t('Active Repairs'), value: computerOps.active_repairs, tone: 'text-violet-300' },
                            { label: t('Ready for Pickup'), value: computerOps.ready_repairs, tone: 'text-emerald-300' },
                            { label: t('Open RMA Claims'), value: computerOps.open_rmas, tone: 'text-sky-300' },
                            { label: t('Open PC Quotes'), value: computerOps.active_quotes, tone: 'text-amber-300' },
                        ].map((s) => (
                            <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.label}</div>
                                <div className={`tabular mt-1 text-3xl font-black ${s.tone}`}>{s.value}</div>
                            </div>
                        ))}
                    </div>
                    <div className="relative mt-4 grid gap-3 lg:grid-cols-2">
                        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('On the bench')}</div>
                            {computerOps.recent_repairs.length === 0 && <div className="py-3 text-xs text-slate-500">—</div>}
                            {computerOps.recent_repairs.map((r) => (
                                <Link key={r.id} href="/computer/repairs" className="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs hover:bg-white/5">
                                    <span className="min-w-0 truncate">
                                        <span className="font-mono text-slate-400">{r.job_no}</span> · <b>{r.device_brand_model}</b> · {r.customer_name}
                                    </span>
                                    <span className="ml-2 shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase">{r.status.replace('_', ' ')}</span>
                                </Link>
                            ))}
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('Latest PC quotes')}</div>
                            {computerOps.recent_quotes.length === 0 && <div className="py-3 text-xs text-slate-500">—</div>}
                            {computerOps.recent_quotes.map((q) => (
                                <Link key={q.id} href="/computer/pc-builder" className="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs hover:bg-white/5">
                                    <span className="min-w-0 truncate">
                                        <span className="font-mono text-slate-400">{q.quote_no}</span> · <b>{q.build_title}</b>
                                    </span>
                                    <span className="tabular ml-2 shrink-0 font-bold text-emerald-300">{money(q.total, currency)}</span>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
                <Card title={t('Last 7 days')} className="lg:col-span-2">
                    <div className="flex h-44 items-end gap-3">
                        {last7.map((day, index) => (
                            <div key={index} className="flex flex-1 flex-col items-center gap-1">
                                <div className="tabular text-[11px] text-ink-soft">{day.total > 0 ? num(day.total / 1000, 1) + 'k' : ''}</div>
                                <div
                                    className={`w-full max-w-12 rounded-t-xl transition-all ${index === last7.length - 1 ? 'bg-gradient-to-t from-brand-700 to-emerald-400 shadow-[0_8px_20px_-8px_rgba(15,106,92,0.7)]' : 'bg-gradient-to-t from-brand-100 to-brand-50 hover:from-brand-500/50'}`}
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
                                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${expiryTab === 'expired' ? 'bg-danger-600 text-white shadow-sm' : 'text-danger-600 hover:bg-danger-50'
                                    }`}
                            >
                                {t('Expired')} ({expiryTabs.expired.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setExpiryTab('within_30')}
                                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${expiryTab === 'within_30' ? 'bg-orange-600 text-white shadow-sm' : 'text-orange-700 hover:bg-orange-50'
                                    }`}
                            >
                                ≤ 30 {t('Days')} ({expiryTabs.within_30.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setExpiryTab('within_90')}
                                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${expiryTab === 'within_90' ? 'bg-saffron-500 text-ink shadow-sm' : 'text-saffron-700 hover:bg-saffron-100/70'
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
