import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, PageHeader } from '../Components/ui';
import { useT } from '../lib/i18n';
import { getPosShortcuts } from '../lib/posShortcuts';
import { money, num } from '../lib/util';

export default function Dashboard({ productCount = 1, stats, last7, topProducts, lowStock, expiring, expiryTabs, recentSales, computerOps, vehicleOps, gymOps, clinicOps, salonOps }) {
    const { t } = useT();
    const { tenant, auth } = usePage().props;
    const isPharmacy = tenant?.features?.includes('pharmacy');
    const isComputer = tenant?.features?.includes('computer');
    const shortcuts = getPosShortcuts(tenant?.industry, tenant?.features);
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

            {vehicleOps && (
                <section className="fade-up relative mt-4 overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-[0_24px_60px_-28px_rgba(2,6,23,0.8)]">
                    <div className="tech-grid pointer-events-none absolute inset-0 opacity-40" />
                    <div className="pointer-events-none absolute -top-20 -right-10 size-72 rounded-full bg-sky-500/25 blur-3xl" />
                    <div className="relative flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-300">
                            <span className="pulse-dot size-1.5 rounded-full bg-sky-400" /> {t('Vehicle Fleet & Rental Operations')}
                        </div>
                        <Link href="/vehicle/rentals" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                            {t('Manage Fleet & Rentals')} →
                        </Link>
                    </div>
                    <div className="relative mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: t('Available Fleet'), value: vehicleOps.available, tone: 'text-emerald-300' },
                            { label: t('Currently Rented'), value: vehicleOps.rented, tone: 'text-amber-300' },
                            { label: t('Overdue Returns'), value: vehicleOps.overdue_rentals, tone: vehicleOps.overdue_rentals > 0 ? 'text-rose-400' : 'text-slate-300' },
                            { label: t('Docs Expiring ≤30d'), value: vehicleOps.expiring_docs, tone: vehicleOps.expiring_docs > 0 ? 'text-amber-300' : 'text-slate-300' },
                        ].map((s) => (
                            <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.label}</div>
                                <div className={`tabular mt-1 text-3xl font-black ${s.tone}`}>{s.value}</div>
                            </div>
                        ))}
                    </div>
                    {vehicleOps.active_rentals?.length > 0 && (
                        <div className="relative mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('Active Rentals & Due Dates')}</div>
                            <div className="grid gap-1 sm:grid-cols-2">
                                {vehicleOps.active_rentals.map((r) => (
                                    <Link key={r.id} href="/vehicle/rentals" className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/5">
                                        <span className="truncate">
                                            <span className="font-mono text-sky-300">{r.rental_no}</span> · <b>{r.vehicle_label}</b> · {r.customer_name}
                                        </span>
                                        <span className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${r.days_remaining < 0 ? 'bg-rose-500/20 text-rose-300' : r.days_remaining === 0 ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                                            {r.days_remaining < 0 ? `Overdue ${Math.abs(r.days_remaining)}d` : r.days_remaining === 0 ? 'Due Today' : `${r.days_remaining}d left`}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            )}

            {clinicOps && (
                <section className="fade-up mt-4 rounded-3xl border border-teal-200/80 bg-gradient-to-br from-white via-teal-50/35 to-indigo-50/40 p-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
                            <span className="pulse-dot size-2 rounded-full bg-teal-500" /> {t('Clinical & Doctor Channeling Overview')}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Link href="/clinic/channeling" className="rounded-full bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-teal-700">
                                🩺 {t('Channeling Queue')} →
                            </Link>
                            <Link href="/clinic/consultations" className="rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">
                                📋 {t('Consultations')}
                            </Link>
                        </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: t('Total Patients'), value: clinicOps.total_patients, accent: 'bg-indigo-50 text-indigo-700 ring-indigo-500/20' },
                            { label: t("Today's Channeling"), value: clinicOps.today_bookings, accent: 'bg-sky-50 text-sky-700 ring-sky-500/20' },
                            { label: t('Waiting in Queue'), value: clinicOps.waiting_queue, accent: 'bg-amber-50 text-amber-700 ring-amber-500/20' },
                            { label: t('Total Consultations'), value: clinicOps.consultations_total, accent: 'bg-emerald-50 text-emerald-700 ring-emerald-500/20' },
                        ].map((s) => (
                            <div key={s.label} className="rounded-2xl border border-line bg-white px-4 py-3 shadow-2xs">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{s.label}</div>
                                <div className={`tabular mt-1 inline-block rounded-lg px-2 py-0.5 text-2xl font-black ring-1 ${s.accent}`}>{s.value}</div>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                        <div className="rounded-2xl border border-line bg-white p-3.5">
                            <div className="mb-2 flex items-center justify-between text-xs font-bold text-ink">
                                <span>{t("Today's Channeling Queue")}</span>
                                <Link href="/clinic/channeling" className="text-teal-700 hover:underline">{t('View All')} →</Link>
                            </div>
                            {clinicOps.today_queue?.length === 0 ? (
                                <p className="py-3 text-xs text-ink-soft">{t('No channeling tokens booked for today yet.')}</p>
                            ) : (
                                <div className="divide-y divide-line">
                                    {clinicOps.today_queue.map((a) => (
                                        <div key={a.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                                            <span className="truncate">
                                                <b className="font-mono text-teal-700">#{a.token_no}</b> · <span className="font-semibold text-ink">{a.patient_name}</span>{' '}
                                                <span className="text-ink-soft">({a.doctor_name})</span>
                                            </span>
                                            <div className="flex shrink-0 items-center gap-1.5">
                                                <Badge tone={a.status === 'completed' ? 'brand' : a.status === 'checked_in' ? 'warn' : 'neutral'}>{a.status}</Badge>
                                                {a.payment_status !== 'paid' && (
                                                    <Link href={`/pos?clinic_appointment=${a.id}`} className="rounded bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                                        {t('Bill')}
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="rounded-2xl border border-line bg-white p-3.5">
                            <div className="mb-2 flex items-center justify-between text-xs font-bold text-ink">
                                <span>{t('Recent Consultations')}</span>
                                <Link href="/clinic/consultations" className="text-teal-700 hover:underline">{t('View All')} →</Link>
                            </div>
                            {clinicOps.recent_consultations?.length === 0 ? (
                                <p className="py-3 text-xs text-ink-soft">{t('No consultations recorded yet.')}</p>
                            ) : (
                                <div className="divide-y divide-line">
                                    {clinicOps.recent_consultations.map((c) => (
                                        <div key={c.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                                            <div className="min-w-0">
                                                <span className="font-mono font-bold text-indigo-700">{c.consultation_no}</span> · <b>{c.patient_name}</b>
                                                <div className="truncate text-[11px] text-ink-soft">{c.diagnosis}</div>
                                            </div>
                                            <span className="shrink-0 text-[11px] text-ink-soft">{c.doctor_name}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            )}

            {salonOps && (
                <section className="fade-up relative mt-4 overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-[0_24px_60px_-28px_rgba(2,6,23,0.8)]">
                    <div className="tech-grid pointer-events-none absolute inset-0 opacity-40" />
                    <div className="pointer-events-none absolute -top-20 -right-10 size-72 rounded-full bg-fuchsia-500/25 blur-3xl" />
                    <div className="relative flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-fuchsia-300">
                            <span className="pulse-dot size-1.5 rounded-full bg-fuchsia-400" /> {t('Salon, Barber & Spa Operations')}
                        </div>
                        <Link href="/salon/appointments" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                            💇 {t('Appointments & Stylists')} →
                        </Link>
                    </div>
                    <div className="relative mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: t("Today's Bookings"), value: salonOps.today_bookings, tone: 'text-fuchsia-300' },
                            { label: t('In Chair Now'), value: salonOps.in_chair, tone: 'text-amber-300' },
                            { label: t('Completed Today'), value: salonOps.completed_today, tone: 'text-emerald-300' },
                            { label: t('Active Stylists'), value: salonOps.active_stylists, tone: 'text-sky-300' },
                        ].map((s) => (
                            <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.label}</div>
                                <div className={`tabular mt-1 text-3xl font-black ${s.tone}`}>{s.value}</div>
                            </div>
                        ))}
                    </div>
                    {salonOps.upcoming?.length > 0 && (
                        <div className="relative mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('Upcoming Salon Schedule')}</div>
                            <div className="grid gap-1 sm:grid-cols-2">
                                {salonOps.upcoming.map((a) => (
                                    <Link key={a.id} href={`/pos?salon_appointment=${a.id}`} className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/5">
                                        <span className="truncate">
                                            <span className="font-mono text-fuchsia-300">{a.start_time}</span> · <b>{a.client_name}</b> · {a.service_name}
                                        </span>
                                        <span className="ml-2 shrink-0 rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
                                            {a.stylist_name || 'Walk-in'} · {money(a.price, currency)}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            )}

            {gymOps && (
                <section className="fade-up relative mt-4 overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-[0_24px_60px_-28px_rgba(2,6,23,0.8)]">
                    <div className="tech-grid pointer-events-none absolute inset-0 opacity-40" />
                    <div className="pointer-events-none absolute -top-20 -right-10 size-72 rounded-full bg-rose-500/25 blur-3xl" />
                    <div className="relative flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-rose-300">
                            <span className="pulse-dot size-1.5 rounded-full bg-rose-400" /> {t('Gym & Fitness Operations')}
                        </div>
                        <div className="flex gap-2">
                            <Link href="/gym/members" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                                {t('Gym Members')}
                            </Link>
                            <Link href="/gym/schedules" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                                {t('Schedules')}
                            </Link>
                            <Link href="/gym/iot" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                                {t('IoT Fingerprint')}
                            </Link>
                        </div>
                    </div>
                    <div className="relative mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: t('Active Members'), value: gymOps.active_members, tone: 'text-emerald-300' },
                            { label: t('Fingerprint Punches Today'), value: gymOps.checkins_today, tone: 'text-sky-300' },
                            { label: t('Due ≤ 7 Days'), value: gymOps.due_soon_members, tone: 'text-amber-300' },
                            { label: t('Payment Overdue'), value: gymOps.overdue_members, tone: gymOps.overdue_members > 0 ? 'text-rose-400' : 'text-slate-300' },
                        ].map((s) => (
                            <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.label}</div>
                                <div className={`tabular mt-1 text-3xl font-black ${s.tone}`}>{s.value}</div>
                            </div>
                        ))}
                    </div>
                    {gymOps.payment_alerts?.length > 0 && (
                        <div className="relative mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('Membership Payment Reminders')}</div>
                            <div className="grid gap-1 sm:grid-cols-2">
                                {gymOps.payment_alerts.map((m) => (
                                    <Link key={m.id} href={`/pos?gym_member=${m.id}`} className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/5">
                                        <span className="truncate">
                                            <span className="font-mono text-rose-300">{m.member_code}</span> · <b>{m.full_name}</b> · {money(m.plan_fee, currency)}
                                        </span>
                                        <span className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${m.days_until_expiry < 0 ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'}`}>
                                            {m.days_until_expiry < 0 ? `Overdue ${Math.abs(m.days_until_expiry)}d` : m.days_until_expiry === 0 ? 'Due Today' : `Due in ${m.days_until_expiry}d`}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            )}

            {clinicOps && (
                <section className="fade-up mt-4 rounded-3xl border border-teal-200/80 bg-gradient-to-br from-white via-teal-50/35 to-indigo-50/40 p-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
                            <span className="pulse-dot size-2 rounded-full bg-teal-500" /> {t('Clinical & Doctor Channeling Overview')}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Link href="/clinic/channeling" className="rounded-full bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-teal-700">
                                🩺 {t('Channeling Queue')} →
                            </Link>
                            <Link href="/clinic/consultations" className="rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">
                                📋 {t('Consultations')}
                            </Link>
                        </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: t('Total Patients'), value: clinicOps.total_patients, accent: 'bg-indigo-50 text-indigo-700 ring-indigo-500/20' },
                            { label: t("Today's Channeling"), value: clinicOps.today_bookings, accent: 'bg-sky-50 text-sky-700 ring-sky-500/20' },
                            { label: t('Waiting in Queue'), value: clinicOps.waiting_queue, accent: 'bg-amber-50 text-amber-700 ring-amber-500/20' },
                            { label: t('Total Consultations'), value: clinicOps.consultations_total, accent: 'bg-emerald-50 text-emerald-700 ring-emerald-500/20' },
                        ].map((s) => (
                            <div key={s.label} className="rounded-2xl border border-line bg-white px-4 py-3 shadow-2xs">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{s.label}</div>
                                <div className={`tabular mt-1 inline-block rounded-lg px-2 py-0.5 text-2xl font-black ring-1 ${s.accent}`}>{s.value}</div>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                        <div className="rounded-2xl border border-line bg-white p-3.5">
                            <div className="mb-2 flex items-center justify-between text-xs font-bold text-ink">
                                <span>{t("Today's Channeling Queue")}</span>
                                <Link href="/clinic/channeling" className="text-teal-700 hover:underline">{t('View All')} →</Link>
                            </div>
                            {clinicOps.today_queue?.length === 0 ? (
                                <p className="py-3 text-xs text-ink-soft">{t('No channeling tokens booked for today yet.')}</p>
                            ) : (
                                <div className="divide-y divide-line">
                                    {clinicOps.today_queue.map((a) => (
                                        <div key={a.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                                            <span className="truncate">
                                                <b className="font-mono text-teal-700">#{a.token_no}</b> · <span className="font-semibold text-ink">{a.patient_name}</span>{' '}
                                                <span className="text-ink-soft">({a.doctor_name})</span>
                                            </span>
                                            <div className="flex shrink-0 items-center gap-1.5">
                                                <Badge tone={a.status === 'completed' ? 'brand' : a.status === 'checked_in' ? 'warn' : 'neutral'}>{a.status}</Badge>
                                                {a.payment_status !== 'paid' && (
                                                    <Link href={`/pos?clinic_appointment=${a.id}`} className="rounded bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                                        {t('Bill')}
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="rounded-2xl border border-line bg-white p-3.5">
                            <div className="mb-2 flex items-center justify-between text-xs font-bold text-ink">
                                <span>{t('Recent Consultations')}</span>
                                <Link href="/clinic/consultations" className="text-teal-700 hover:underline">{t('View All')} →</Link>
                            </div>
                            {clinicOps.recent_consultations?.length === 0 ? (
                                <p className="py-3 text-xs text-ink-soft">{t('No consultations recorded yet.')}</p>
                            ) : (
                                <div className="divide-y divide-line">
                                    {clinicOps.recent_consultations.map((c) => (
                                        <div key={c.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                                            <div className="min-w-0">
                                                <span className="font-mono font-bold text-indigo-700">{c.consultation_no}</span> · <b>{c.patient_name}</b>
                                                <div className="truncate text-[11px] text-ink-soft">{c.diagnosis}</div>
                                            </div>
                                            <span className="shrink-0 text-[11px] text-ink-soft">{c.doctor_name}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            )}

            {salonOps && (
                <section className="fade-up relative mt-4 overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-[0_24px_60px_-28px_rgba(2,6,23,0.8)]">
                    <div className="tech-grid pointer-events-none absolute inset-0 opacity-40" />
                    <div className="pointer-events-none absolute -top-20 -right-10 size-72 rounded-full bg-fuchsia-500/25 blur-3xl" />
                    <div className="relative flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-fuchsia-300">
                            <span className="pulse-dot size-1.5 rounded-full bg-fuchsia-400" /> {t('Salon, Barber & Spa Operations')}
                        </div>
                        <Link href="/salon/appointments" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
                            💇 {t('Appointments & Stylists')} →
                        </Link>
                    </div>
                    <div className="relative mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: t("Today's Bookings"), value: salonOps.today_bookings, tone: 'text-fuchsia-300' },
                            { label: t('In Chair Now'), value: salonOps.in_chair, tone: 'text-amber-300' },
                            { label: t('Completed Today'), value: salonOps.completed_today, tone: 'text-emerald-300' },
                            { label: t('Active Stylists'), value: salonOps.active_stylists, tone: 'text-sky-300' },
                        ].map((s) => (
                            <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.label}</div>
                                <div className={`tabular mt-1 text-3xl font-black ${s.tone}`}>{s.value}</div>
                            </div>
                        ))}
                    </div>
                    {salonOps.upcoming?.length > 0 && (
                        <div className="relative mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('Upcoming Salon Schedule')}</div>
                            <div className="grid gap-1 sm:grid-cols-2">
                                {salonOps.upcoming.map((a) => (
                                    <Link key={a.id} href={`/pos?salon_appointment=${a.id}`} className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/5">
                                        <span className="truncate">
                                            <span className="font-mono text-fuchsia-300">{a.start_time}</span> · <b>{a.client_name}</b> · {a.service_name}
                                        </span>
                                        <span className="ml-2 shrink-0 rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
                                            {a.stylist_name || 'Walk-in'} · {money(a.price, currency)}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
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

                {/* POS Cashier Keyboard Shortcuts Quick-Reference Card on Dashboard */}
                <Card
                    title={`⌨️ ${t('POS Cashier Keyboard Shortcuts')}`}
                    className="lg:col-span-3"
                    actions={
                        <Link href="/pos/cashiers" className="text-xs font-bold text-brand-600 hover:underline">
                            {t('Full Printable Guide & Cashiers')} →
                        </Link>
                    }
                >
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {[...shortcuts.core.slice(0, 8), ...shortcuts.admin.slice(0, 4)].map((sc) => (
                            <div key={sc.key} className="flex items-center gap-2.5 rounded-xl border border-line/80 bg-paper/50 px-3 py-2">
                                <kbd className="shrink-0 rounded-lg border border-line bg-white px-2 py-0.5 font-mono text-[11px] font-extrabold text-ink shadow-2xs">
                                    {sc.key}
                                </kbd>
                                <div className="min-w-0">
                                    <div className="truncate text-xs font-bold text-ink">{sc.label}</div>
                                    <div className="truncate text-[10.5px] text-ink-soft">{sc.singlish}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>
        </>
    );
}
