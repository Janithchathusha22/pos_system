import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import InvoiceCanvas from '../../Components/InvoiceCanvas';
import { LanguageSwitcher } from '../../Layouts/AppLayout';

export default function Showcase({ plans = [], professions = [], templates = [], colorPalettes = [] }) {
    const { auth } = usePage().props;
    const [activeProf, setActiveProf] = useState(professions[0]?.key || 'photography');
    const [activeTemplate, setActiveTemplate] = useState('studio');
    const [activeColor, setActiveColor] = useState('#0f172a');
    const [headerStyle, setHeaderStyle] = useState('solid');

    const selectedProfession = professions.find((p) => p.key === activeProf) || professions[0] || {
        key: 'photography',
        label: 'Photography & Video',
        default_heading: 'PHOTOGRAPHY INVOICE',
        show_event_fields: true,
        sample_items: [
            { title: 'Wedding Full-Day Photography', description: '2 photographers · 8 hours', quantity: 1, unit: 'pkg', unit_price: 65000 },
            { title: 'Fine Art Story Album', description: '40-page matte laminated', quantity: 1, unit: 'pcs', unit_price: 35000 },
        ],
    };

    const sampleItems = (selectedProfession.sample_items || []).map((item) => ({
        ...item,
        line_total: Number(item.quantity) * Number(item.unit_price),
    }));
    const subtotal = sampleItems.reduce((sum, item) => sum + item.line_total, 0);
    const advance = Math.round(subtotal * 0.4);

    return (
        <div className="min-h-screen bg-[#f3f6f5] text-ink">
            <Head title="ALTRIX Invoice Studio — Custom Invoices for Photographers, Freelancers & Businesses" />

            <header className="sticky top-0 z-40 border-b border-line/70 bg-white/90 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
                    <Link href="/" className="flex items-center gap-2.5">
                        <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#041d3d] to-[#0f6a5c] text-xs font-black text-amber-300 shadow-md">
                            IS
                        </div>
                        <div>
                            <div className="text-sm font-black uppercase tracking-wider text-ink">
                                ALTRIX <span className="text-brand-600">Invoice Studio</span>
                            </div>
                            <div className="text-[10px] font-medium text-ink-soft">No POS Shop Required</div>
                        </div>
                    </Link>

                    <div className="flex items-center gap-2.5">
                        <LanguageSwitcher compact />
                        <Link href="/" className="hidden rounded-full px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink sm:inline-flex">
                            POS Home
                        </Link>
                        {auth?.user ? (
                            <Link
                                href="/invoice-studio"
                                className="inline-flex h-9 items-center rounded-full bg-brand-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
                            >
                                Open Studio →
                            </Link>
                        ) : (
                            <>
                                <Link href="/login" className="hidden rounded-full border border-line bg-white px-4 py-1.5 text-xs font-bold text-ink sm:inline-flex">
                                    Sign in
                                </Link>
                                <Link
                                    href={`/invoice-studio/register?profession=${activeProf}`}
                                    className="inline-flex h-9 items-center rounded-full bg-gradient-to-b from-amber-400 to-saffron-500 px-4 text-xs font-extrabold text-slate-950 shadow-sm hover:brightness-105"
                                >
                                    Start 3 Free →
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </header>

            {/* Hero + Live Interactive Preview */}
            <section className="relative overflow-hidden bg-gradient-to-br from-[#041d3d] via-[#062852] to-[#0f4a43] py-14 text-white">
                <div className="tech-grid pointer-events-none absolute inset-0 opacity-35" />
                <div className="relative mx-auto max-w-7xl px-4 lg:px-8">
                    <div className="grid items-start gap-10 lg:grid-cols-12">
                        <div className="lg:col-span-5">
                            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-bold text-amber-300">
                                ✨ Standalone Invoice Generator · 3 Free Invoices
                            </span>
                            <h1 className="mt-4 text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl">
                                Beautiful Custom Invoices for{' '}
                                <span className="bg-gradient-to-r from-amber-300 to-emerald-300 bg-clip-text text-transparent">
                                    Everyone.
                                </span>
                            </h1>
                            <p className="mt-4 text-sm leading-relaxed text-blue-100/85 sm:text-base">
                                No shop? No problem! Photographers, wedding teams, freelancers, designers &amp; online sellers can create stunning multi-color invoices with custom headings, logo, cover banner &amp; signature in 60 seconds.
                            </p>

                            <div className="mt-6 space-y-4 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur">
                                <div>
                                    <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">1. Try Your Profession Preset</div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {professions.map((prof) => (
                                            <button
                                                key={prof.key}
                                                type="button"
                                                onClick={() => {
                                                    setActiveProf(prof.key);
                                                    setActiveTemplate(prof.default_template || 'modern');
                                                    setActiveColor(prof.default_color || '#0f6a5c');
                                                }}
                                                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                                                    activeProf === prof.key
                                                        ? 'bg-amber-400 text-slate-950'
                                                        : 'bg-white/10 text-white hover:bg-white/20'
                                                }`}
                                            >
                                                {prof.icon} {prof.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">2. Pick Template &amp; Color</div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {templates.map((tpl) => (
                                            <button
                                                key={tpl.key}
                                                type="button"
                                                onClick={() => setActiveTemplate(tpl.key)}
                                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                                    activeTemplate === tpl.key
                                                        ? 'bg-white text-slate-950'
                                                        : 'bg-white/10 text-blue-100 hover:bg-white/20'
                                                }`}
                                            >
                                                {tpl.name}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                        {colorPalettes.map((c) => (
                                            <button
                                                key={c.hex}
                                                type="button"
                                                onClick={() => setActiveColor(c.hex)}
                                                className={`size-6 rounded-full border-2 transition ${activeColor === c.hex ? 'scale-110 border-white ring-2 ring-amber-400' : 'border-white/30'}`}
                                                style={{ backgroundColor: c.hex }}
                                                title={c.name}
                                            />
                                        ))}
                                        <input
                                            type="color"
                                            value={activeColor}
                                            onChange={(e) => setActiveColor(e.target.value)}
                                            className="h-6 w-8 cursor-pointer rounded border border-white/30 bg-transparent"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                    {['solid', 'soft', 'dark', 'minimal'].map((st) => (
                                        <button
                                            key={st}
                                            type="button"
                                            onClick={() => setHeaderStyle(st)}
                                            className={`rounded-md px-2.5 py-0.5 text-[10.5px] font-bold capitalize ${
                                                headerStyle === st ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-white'
                                            }`}
                                        >
                                            Header: {st}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mt-6 flex flex-wrap gap-3">
                                <Link
                                    href={`/invoice-studio/register?profession=${activeProf}`}
                                    className="inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-b from-amber-400 to-saffron-500 px-7 text-sm font-extrabold text-slate-950 shadow-lg hover:brightness-105"
                                >
                                    🚀 Create 3 Free Invoices
                                </Link>
                                <a
                                    href="#invoice-plans"
                                    className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-sm font-bold text-white hover:bg-white/20"
                                >
                                    View Monthly Plans
                                </a>
                            </div>
                        </div>

                        <div className="lg:col-span-7">
                            <div className="overflow-hidden rounded-3xl border border-white/20 bg-slate-200/95 p-3 shadow-2xl">
                                <div className="max-h-[600px] overflow-auto rounded-2xl bg-white shadow-inner">
                                    <div className="origin-top-left w-[794px] scale-[0.72] lg:scale-[0.80]" style={{ marginBottom: '-120px' }}>
                                        <InvoiceCanvas
                                            forPrint
                                            branding={{
                                                business_name: selectedProfession.key === 'photography' ? 'Luminary Photography Studio' : `ALTRIX ${selectedProfession.label}`,
                                                heading: selectedProfession.default_heading,
                                                subheading: 'Interactive Live Preview — Upload your own Logo, Cover Banner & Signature!',
                                                phone: '077 123 4567',
                                                email: 'hello@yourstudio.lk',
                                                address: 'No. 24, Galle Road, Colombo 03',
                                                template: activeTemplate,
                                                primary_color: activeColor,
                                                header_style: headerStyle,
                                                bank_details: 'Commercial Bank · Acc: 8001234567 · Colombo Branch',
                                                terms: '50% advance required to confirm booking. Balance due on delivery.',
                                                footer: 'Thank you for your business!',
                                                show_signature: true,
                                            }}
                                            invoice={{
                                                invoice_no: 'INV-2612-0001',
                                                status: 'partial',
                                                issue_date: '2026-12-25',
                                                due_date: '2027-01-05',
                                                event_date: selectedProfession.show_event_fields ? '2027-01-18' : '',
                                                event_venue: selectedProfession.show_event_fields ? 'Cinnamon Grand Colombo' : '',
                                                client_name: 'Nethmi & Kasun',
                                                client_phone: '071 987 6543',
                                                currency: 'LKR',
                                                items: sampleItems,
                                                subtotal,
                                                total: subtotal,
                                                advance_paid: advance,
                                                balance_due: subtotal - advance,
                                                show_advance_box: true,
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Monthly Pricing Plans */}
            <section id="invoice-plans" className="mx-auto max-w-7xl px-4 py-16 lg:px-8">
                <div className="mx-auto max-w-2xl text-center">
                    <span className="inline-flex rounded-full bg-brand-50 px-3.5 py-1 text-xs font-extrabold uppercase tracking-[0.16em] text-brand-700 ring-1 ring-brand-500/20">
                        Simple 30-Day Monthly Plans
                    </span>
                    <h2 className="mt-3 text-3xl font-black tracking-tight text-ink sm:text-4xl">
                        Start with 3 Free Invoices. Upgrade Anytime.
                    </h2>
                    <p className="mt-2 text-sm text-ink-soft">
                        Drafts are always free. Credits are only used when you issue an official invoice.
                    </p>
                </div>

                <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {plans.map((plan) => (
                        <div
                            key={plan.code}
                            className={`flex flex-col justify-between rounded-3xl p-6 transition ${
                                plan.featured
                                    ? 'bg-gradient-to-b from-[#041d3d] to-[#08305a] text-white shadow-xl ring-2 ring-amber-400/70'
                                    : 'border border-line bg-surface text-ink shadow-xs'
                            }`}
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-base font-extrabold">{plan.name}</h3>
                                    {plan.badge && (
                                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${plan.featured ? 'bg-amber-400 text-slate-950' : 'bg-brand-50 text-brand-700'}`}>
                                            {plan.badge}
                                        </span>
                                    )}
                                </div>
                                <div className="mt-4 flex items-baseline gap-1">
                                    <span className="text-xs font-bold opacity-75">LKR</span>
                                    <span className="tabular text-3xl font-black">{Number(plan.price_lkr).toLocaleString()}</span>
                                    <span className="text-xs opacity-75">{plan.duration_days ? `/ ${plan.duration_days} days` : '/ starter'}</span>
                                </div>
                                <div className={`mt-1 text-xs font-bold ${plan.featured ? 'text-emerald-300' : 'text-brand-600'}`}>
                                    {plan.invoice_limit.toLocaleString()} Customized Invoices
                                </div>
                                <p className={`mt-2 text-xs ${plan.featured ? 'text-blue-100/80' : 'text-ink-soft'}`}>{plan.description}</p>
                                <ul className="mt-5 space-y-2 text-xs">
                                    {(plan.features || []).map((feat) => (
                                        <li key={feat} className="flex items-start gap-2">
                                            <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${plan.featured ? 'bg-emerald-400 text-slate-950' : 'bg-brand-50 text-brand-700'}`}>
                                                ✓
                                            </span>
                                            <span>{feat}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            <Link
                                href={auth?.user ? '/invoice-studio/plans' : `/invoice-studio/register?profession=${activeProf}`}
                                className={`mt-6 inline-flex h-11 w-full items-center justify-center rounded-full text-xs font-extrabold transition ${
                                    plan.featured
                                        ? 'bg-gradient-to-b from-amber-400 to-saffron-500 text-slate-950 hover:brightness-105'
                                        : 'bg-brand-600 text-white hover:bg-brand-700'
                                }`}
                            >
                                {plan.price_lkr === 0 ? 'Start Free (3 Invoices) →' : 'Choose Plan →'}
                            </Link>
                        </div>
                    ))}
                </div>

                <div className="mt-10 rounded-3xl border border-line bg-white p-6 text-center shadow-xs">
                    <p className="text-sm font-bold text-ink">Already running an ALTRIX POS Shop?</p>
                    <p className="mt-1 text-xs text-ink-soft">
                        Active POS Shop subscribers get <strong>unlimited access</strong> to ALTRIX Invoice Studio included free!
                    </p>
                    <div className="mt-3 flex justify-center gap-3">
                        <Link href="/login" className="text-xs font-bold text-brand-600 hover:underline">Sign in to your account →</Link>
                        <Link href="/register" className="text-xs font-bold text-ink-soft hover:text-ink">Or create a full POS Shop →</Link>
                    </div>
                </div>
            </section>
        </div>
    );
}

Showcase.layout = (page) => page;
