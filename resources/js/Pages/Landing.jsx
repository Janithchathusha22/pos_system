import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { LanguageSwitcher } from '../Layouts/AppLayout';
import { useT } from '../lib/i18n';

const INDUSTRIES = [
    {
        key: 'computer',
        name: 'Computer & Tech Shop',
        badge: 'Flagship',
        tone: 'from-blue-600 to-indigo-600',
        soft: 'bg-blue-50 text-blue-700',
        desc: 'Custom PC Builder with live wattage & socket check, Kanban Repair Bench, S/N Warranty Verifier & RMA Claims.',
    },
    {
        key: 'pharmacy',
        name: 'Clinical Pharmacy',
        badge: 'NMRA Ready',
        tone: 'from-emerald-600 to-teal-600',
        soft: 'bg-emerald-50 text-emerald-700',
        desc: 'Auto-FEFO expiry hard-block, loose-tablet pricing, generic substitutes, Controlled Drugs log & 50×30mm trilingual stickers.',
    },
    {
        key: 'restaurant',
        name: 'Restaurant & Cafe',
        badge: 'KDS + KOT',
        tone: 'from-amber-500 to-orange-600',
        soft: 'bg-amber-50 text-amber-700',
        desc: 'Interactive floor tables, live Kitchen Display Screen, instant KOT firing, recipe BOM deduction & service charge.',
    },
    {
        key: 'supermarket',
        name: 'Supermarket',
        badge: 'High Speed',
        tone: 'from-teal-600 to-cyan-600',
        soft: 'bg-teal-50 text-teal-700',
        desc: 'Fast barcode checkout, weighed EAN-13 scale labels, multi-unit pack conversions, loyalty points & FEFO batches.',
    },
    {
        key: 'phone',
        name: 'Mobile & Electronics',
        badge: 'Dual IMEI',
        tone: 'from-violet-600 to-purple-600',
        soft: 'bg-violet-50 text-violet-700',
        desc: 'Dual-IMEI tracking per handset, warranty expiry certificates, repair intake slips & bulk CSV serial import.',
    },
    {
        key: 'hardware',
        name: 'Hardware & Trade',
        badge: 'Wholesale',
        tone: 'from-slate-700 to-zinc-800',
        soft: 'bg-slate-100 text-slate-700',
        desc: 'Retail + wholesale contractor pricing tiers, ft/bag/kg conversions, supplier payables & customer khata accounts.',
    },
    {
        key: 'grocery',
        name: 'Grocery & Mini-Mart',
        badge: 'Everyday',
        tone: 'from-lime-600 to-emerald-600',
        soft: 'bg-lime-50 text-lime-700',
        desc: 'Loose goods, bag-to-kg auto deduction, khata customer credit ledger & Sinhala/Tamil thermal bills.',
    },
    {
        key: 'clothing',
        name: 'Fashion & Clothing',
        badge: 'Variants',
        tone: 'from-fuchsia-600 to-pink-600',
        soft: 'bg-fuchsia-50 text-fuchsia-700',
        desc: 'Size × colour variant matrix generator, instant barcode price tag stickers & customer loyalty rewards.',
    },
    {
        key: 'hotel',
        name: 'Hotel & Villa',
        badge: 'Hospitality',
        tone: 'from-rose-500 to-pink-600',
        soft: 'bg-rose-50 text-rose-700',
        desc: 'Dining tables, kitchen tickets, guest room credit folios & multi-language guest invoices.',
    },
    {
        key: 'agriculture',
        name: 'Agriculture & Agro Shop',
        badge: '50kg / FEFO',
        tone: 'from-green-600 to-emerald-700',
        soft: 'bg-green-50 text-green-700',
        desc: 'Fertilizer 50kg bag & loose kg pricing, seed/agro-chemical FEFO expiry guard & farmer khata credit.',
    },
    {
        key: 'vehicle',
        name: 'Vehicle Shop & Rent-a-Car',
        badge: 'Fleet + Parts',
        tone: 'from-sky-600 to-indigo-700',
        soft: 'bg-sky-50 text-sky-700',
        desc: 'Vehicle fleet & rental agreements (daily/KM billing, deposits), spare parts POS & battery serial warranties.',
    },
    {
        key: 'gym',
        name: 'Gym & Fitness Center',
        badge: 'IoT + Portal',
        tone: 'from-rose-600 to-orange-600',
        soft: 'bg-rose-50 text-rose-700',
        desc: 'Member fee reminders, workout schedules, ZKTeco/ESP32 fingerprint door lock webhook & Member Self-Login Portal.',
    },
    {
        key: 'clinic',
        name: 'Medical Clinic & Channeling',
        badge: 'Doctor + QR ID',
        tone: 'from-teal-600 to-indigo-600',
        soft: 'bg-teal-50 text-teal-700',
        desc: 'Doctor channeling token queue, vitals & consultations, Patient QR ID cards, online patient booking & dispensary POS.',
    },
    {
        key: 'salon',
        name: 'Salon, Barber & Spa',
        badge: 'Bookings + Staff',
        tone: 'from-fuchsia-600 to-rose-600',
        soft: 'bg-fuchsia-50 text-fuchsia-700',
        desc: 'Stylist time-slot appointments with overlap protection, staff commissions, WhatsApp reminders & online client booking.',
    },
];

const CAPABILITIES = [
    {
        icon: '💬',
        title: '1-Click WhatsApp Bills & Quotes',
        desc: 'Send itemized receipts, serial warranty summaries, and Custom PC quotations directly to customer WhatsApp — zero monthly API cost.',
    },
    {
        icon: '🛡',
        title: 'Owner Anti-Theft Audit Trail',
        desc: 'Know exactly who edited a product price, adjusted stock, granted a discount, or voided a bill with user, IP & timestamp.',
    },
    {
        icon: '📊',
        title: 'Expenses & Real Net Profit',
        desc: 'Record daily rent, CEB electricity, courier & salary payouts right in ALTRIX POS to see true Net Profit live on your Dashboard.',
    },
    {
        icon: '🏷',
        title: 'Thermal Barcode & Price Tags',
        desc: 'Generate scannable ISO Code-128 barcodes with LKR price & warranty badges for 38×25mm, 50×25mm rolls or A4 sticker sheets.',
    },
    {
        icon: '⚡',
        title: 'Offline-First Billing Engine',
        desc: 'Internet dropped? Keep billing without interruption — sales queue locally in IndexedDB and auto-sync the moment you reconnect.',
    },
    {
        icon: '📑',
        title: 'IRD VAT & Excel CSV Exports',
        desc: 'Download UTF-8 Excel-ready CSVs for Daily Sales VAT/SSCL registers, Profit Margins, Supplier Payables & 1-Click Shop Backups.',
    },
];

const PLANS = [
    {
        name: 'Starter Shop',
        desc: 'For single-counter retail shops & pharmacies getting started.',
        monthly: 3500,
        annual: 2800,
        featured: false,
        cta: 'Start Free Trial',
        features: [
            '1 Branch · Up to 2 Staff Users',
            'Offline-First POS & Thermal Receipts (58/80mm)',
            'English, සිංහල & தமிழ் UI + Print',
            '1-Click WhatsApp Bill Sharing',
            'Barcode & Price Tag Sticker Generator',
            'Daily Sales & Shift X/Z Reports',
        ],
    },
    {
        name: 'Pro Business Suite',
        desc: 'Complete industry power for Computer Shops, Pharmacies & Restaurants.',
        monthly: 6500,
        annual: 5200,
        featured: true,
        badge: 'Most Popular',
        cta: 'Launch Pro Trial',
        features: [
            '1 Branch · Unlimited Cashiers & Technicians',
            'Full Computer Shop (PC Builder, Repairs, S/N RMA) OR Pharmacy (FEFO, Rx, 50mm Labels)',
            'Partial Sales Returns & Customer Khata Ledger',
            'Expenses Cashbook & Live Real Net Profit',
            'Owner Anti-Theft Audit Trail + Manager PIN Guards',
            'Excel CSV Exports (IRD VAT) + 1-Click Backup',
        ],
    },
    {
        name: 'Multi-Branch Enterprise',
        desc: 'For growing chains managing multiple outlets & distributors.',
        monthly: 12500,
        annual: 10000,
        featured: false,
        cta: 'Talk to Sales',
        whatsapp: true,
        features: [
            'Up to 5 Branches with Instant Branch Switching',
            'Unlimited Staff, Products, Batches & Serials',
            'Supplier GRN Credits & Distributor Payables',
            'Custom Domain / Local Server + Cloud Hybrid Setup',
            'Dedicated WhatsApp & On-Site Staff Training',
            'Priority Feature Requests & SLA Support',
        ],
    },
];

export default function Landing() {
    const { t } = useT();
    const { auth } = usePage().props;
    const loggedIn = Boolean(auth?.user);
    const [annual, setAnnual] = useState(true);

    const salesWaUrl =
        'https://wa.me/94783356601?text=' +
        encodeURIComponent('Hi ALTRIX POS team! I would like a live demo and pricing details for my business.');

    return (
        <div className="min-h-screen bg-[#f3f6f5] text-ink">
            <Head title="ALTRIX POS — Smarter Business Solutions for Sri Lanka" />

            {/* Sticky Glass Navbar */}
            <header className="sticky top-0 z-40 border-b border-line/70 bg-white/85 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
                    <Link href="/" className="flex items-center gap-2.5">
                        <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#041d3d] to-[#0a3668] text-xs font-black tracking-tight text-amber-400 shadow-md ring-1 ring-amber-400/30">
                            AX
                        </div>
                        <div>
                            <div className="text-sm font-black uppercase tracking-[0.15em] text-ink">
                                ALTRIX <span className="text-brand-600">POS</span>
                            </div>
                            <div className="text-[10px] font-medium text-ink-soft">Smarter Business Solutions</div>
                        </div>
                    </Link>

                    <nav className="hidden items-center gap-7 text-sm font-semibold text-ink-soft md:flex">
                        <a href="#industries" className="transition hover:text-brand-600">
                            {t('Industries')}
                        </a>
                        <a href="#features" className="transition hover:text-brand-600">
                            {t('Features')}
                        </a>
                        <Link href="/invoices" className="transition hover:text-brand-600">
                            ✨ {t('Invoice Studio')}
                        </Link>
                        <a href="#pricing" className="transition hover:text-brand-600">
                            {t('Pricing')}
                        </a>
                        <a href="#contact" className="transition hover:text-brand-600">
                            {t('Contact')}
                        </a>
                    </nav>

                    <div className="flex items-center gap-2.5">
                        <LanguageSwitcher />
                        {loggedIn ? (
                            <Link
                                href="/dashboard"
                                className="inline-flex h-10 items-center justify-center rounded-full bg-gradient-to-b from-brand-500 to-brand-700 px-5 text-xs font-bold text-white shadow-md transition hover:brightness-110"
                            >
                                {t('Open Dashboard')} →
                            </Link>
                        ) : (
                            <>
                                <Link
                                    href="/login"
                                    className="hidden h-9 items-center rounded-full border border-line bg-surface px-4 text-xs font-bold text-ink transition hover:border-brand-500/40 sm:inline-flex"
                                >
                                    {t('Sign in')}
                                </Link>
                                <Link
                                    href="/register"
                                    className="inline-flex h-9 items-center justify-center rounded-full bg-gradient-to-b from-brand-500 to-brand-700 px-4 text-xs font-bold text-white shadow-md transition hover:brightness-110"
                                >
                                    {t('Start Free Trial')} →
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </header>

            {/* Hero Section */}
            <section className="relative overflow-hidden bg-gradient-to-br from-[#041d3d] via-[#062852] to-[#083948] text-white">
                <div className="tech-grid pointer-events-none absolute inset-0 opacity-45" />
                <div className="pointer-events-none absolute -top-24 right-10 size-[28rem] rounded-full bg-emerald-400/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-28 left-0 size-96 rounded-full bg-amber-400/15 blur-3xl" />

                <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 lg:grid-cols-12 lg:px-8 lg:py-20">
                    <div className="fade-up lg:col-span-7">
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-amber-300 backdrop-blur">
                            <span className="pulse-dot size-2 rounded-full bg-emerald-400" />
                            <span>Sri Lanka&apos;s All-in-One Multi-Industry Cloud &amp; Offline POS</span>
                        </div>

                        <h1 className="mt-5 text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                            Professional Billing.{' '}
                            <span className="bg-gradient-to-r from-amber-300 via-emerald-300 to-teal-200 bg-clip-text text-transparent">
                                Clear Records.
                            </span>{' '}
                            Better Control.
                        </h1>

                        <p className="mt-5 max-w-2xl text-base leading-relaxed text-blue-100/85 sm:text-lg">
                            Launch a tailored POS for your <strong>Computer Shop</strong>, <strong>Pharmacy</strong>, <strong>Restaurant</strong>, or{' '}
                            <strong>Retail Store</strong> in 60 seconds — complete with trilingual receipts (English / <span lang="si">සිංහල</span> /{' '}
                            <span lang="ta">தமிழ்</span>), WhatsApp bills, real Net Profit cashbook, and owner anti-theft audit logs.
                        </p>

                        <div className="mt-8 flex flex-wrap items-center gap-3">
                            <Link
                                href="/register"
                                className="inline-flex h-13 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-amber-400 to-saffron-500 px-8 text-sm font-extrabold text-slate-950 shadow-[0_12px_30px_-8px_rgba(250,188,15,0.65)] transition hover:brightness-105 active:scale-95"
                            >
                                🚀 {t('Start Free Trial')} — 60s Setup
                            </Link>
                            <Link
                                href="/invoices"
                                className="inline-flex h-13 items-center justify-center gap-2 rounded-full border border-emerald-300/40 bg-emerald-500/20 px-6 text-sm font-bold text-emerald-100 backdrop-blur transition hover:bg-emerald-500/30"
                            >
                                ✨ Free Invoice Maker (3 Free)
                            </Link>
                            <Link
                                href="/login"
                                className="inline-flex h-13 items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-7 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
                            >
                                ⚡ {t('Explore Live Demo')}
                            </Link>
                        </div>

                        <div className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {[
                                { value: '9 Suites', label: 'Industry Presets' },
                                { value: '100%', label: 'Offline Resilient' },
                                { value: 'EN·සිං·தமி', label: 'Trilingual Print' },
                                { value: '0 LKR', label: 'WhatsApp API Fee' },
                            ].map((stat) => (
                                <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-3 backdrop-blur">
                                    <div className="text-lg font-black text-emerald-300">{stat.value}</div>
                                    <div className="text-[11px] font-medium text-blue-100/75">{stat.label}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Right ALTRIX Poster Artwork Showcase */}
                    <div className="fade-up relative lg:col-span-5">
                        <div className="relative mx-auto max-w-[440px] overflow-hidden rounded-3xl border border-white/20 bg-[#041d3d] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] ring-1 ring-amber-400/25">
                            <img
                                src="/image/f90b3754-9879-4e2f-bb20-0f31f2cf5925.png"
                                alt="ALTRIX POS — Smarter Business Solutions"
                                className="h-auto w-full object-cover"
                            />
                        </div>
                    </div>
                </div>
            </section>

            {/* 14 Industry Showcase Grid */}
            <section id="industries" className="mx-auto max-w-7xl px-4 py-16 lg:px-8">
                <div className="mx-auto max-w-2xl text-center">
                    <span className="inline-flex rounded-full bg-brand-50 px-3.5 py-1 text-xs font-extrabold uppercase tracking-[0.16em] text-brand-700 ring-1 ring-brand-500/20">
                        Built Around Your Workflow
                    </span>
                    <h2 className="mt-3 text-3xl font-black tracking-tight text-ink sm:text-4xl">
                        One platform. <span className="text-brand-600">14 tailored industry suites.</span>
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-ink-soft sm:text-base">
                        Choose your business type at sign-up and ALTRIX automatically configures your billing screens, stock controls, and printouts.
                    </p>
                </div>

                <div className="stagger mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {INDUSTRIES.map((ind) => (
                        <Link
                            key={ind.key}
                            href="/register"
                            className="group relative overflow-hidden rounded-3xl border border-line/80 bg-surface p-6 shadow-xs transition duration-200 hover:-translate-y-1 hover:border-brand-500/40 hover:shadow-[0_18px_40px_-16px_rgba(16,24,40,0.18)]"
                        >
                            <span className={`pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${ind.tone}`} />
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-lg font-extrabold tracking-tight text-ink group-hover:text-brand-700">{ind.name}</h3>
                                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${ind.soft}`}>{ind.badge}</span>
                            </div>
                            <p className="mt-2.5 text-xs leading-relaxed text-ink-soft">{ind.desc}</p>
                            <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand-600">
                                Configure {ind.name} →
                            </div>
                        </Link>
                    ))}
                </div>
            </section>

            {/* Production Capabilities */}
            <section id="features" className="border-y border-line/80 bg-white py-16">
                <div className="mx-auto max-w-7xl px-4 lg:px-8">
                    <div className="mx-auto max-w-2xl text-center">
                        <span className="inline-flex rounded-full bg-amber-50 px-3.5 py-1 text-xs font-extrabold uppercase tracking-[0.16em] text-amber-700 ring-1 ring-amber-500/20">
                            Engineered for Real Shops
                        </span>
                        <h2 className="mt-3 text-3xl font-black tracking-tight text-ink sm:text-4xl">
                            Everything owners need to grow — and stop leakage
                        </h2>
                    </div>

                    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {CAPABILITIES.map((cap) => (
                            <div key={cap.title} className="rounded-3xl border border-line/80 bg-[#f8faf9] p-6 transition hover:border-brand-500/35 hover:bg-white hover:shadow-md">
                                <div className="flex size-12 items-center justify-center rounded-2xl bg-white text-2xl shadow-xs ring-1 ring-line">
                                    {cap.icon}
                                </div>
                                <h3 className="mt-4 text-base font-extrabold text-ink">{cap.title}</h3>
                                <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{cap.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Standalone Invoice Studio Banner (No POS Shop Required) */}
            <section className="mx-auto max-w-7xl px-4 py-14 lg:px-8">
                <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#041d3d] via-[#0b3a4a] to-[#0f6a5c] p-8 text-white shadow-xl sm:p-10">
                    <div className="grid items-center gap-8 lg:grid-cols-12">
                        <div className="lg:col-span-6">
                            <span className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 px-3.5 py-1 text-xs font-extrabold uppercase tracking-[0.14em] text-amber-300 ring-1 ring-amber-300/30">
                                ✨ Standalone · No POS Shop Needed
                            </span>
                            <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
                                ALTRIX Invoice Studio for Photographers, Freelancers &amp; Creators
                            </h2>
                            <p className="mt-3 text-sm leading-relaxed text-blue-100/85">
                                Don&apos;t need a full shop counter? Create stunning multi-color invoices with your own <strong>Logo</strong>, <strong>Header Banner</strong>, <strong>Signature</strong> &amp; <strong>Custom Heading</strong>. Start with <strong>3 Free Customized Invoices</strong>!
                            </p>
                            <div className="mt-6 flex flex-wrap gap-3">
                                <Link
                                    href="/invoices"
                                    className="inline-flex h-11 items-center rounded-full bg-amber-400 px-6 text-xs font-extrabold text-slate-950 shadow-md hover:brightness-105"
                                >
                                    Try Live Preview →
                                </Link>
                                <Link
                                    href="/invoice-studio/register"
                                    className="inline-flex h-11 items-center rounded-full border border-white/25 bg-white/10 px-6 text-xs font-bold text-white hover:bg-white/20"
                                >
                                    Get 3 Free Invoices
                                </Link>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 lg:col-span-6">
                            {[
                                { name: 'Free Starter', price: 'Rs. 0', sub: '3 Invoices Free', highlight: false },
                                { name: 'Starter 100', price: 'Rs. 500', sub: '100 Invoices / 30 Days', highlight: false },
                                { name: 'Pro 300', price: 'Rs. 1,000', sub: '300 Invoices / 30 Days', highlight: true },
                                { name: 'Business 1000', price: 'Rs. 2,500', sub: '1,000 Invoices / 30 Days', highlight: false },
                            ].map((p) => (
                                <Link
                                    key={p.name}
                                    href="/invoices#invoice-plans"
                                    className={`rounded-2xl p-4 transition hover:-translate-y-0.5 ${
                                        p.highlight
                                            ? 'bg-amber-400 text-slate-950 shadow-lg'
                                            : 'border border-white/15 bg-white/10 text-white backdrop-blur hover:bg-white/15'
                                    }`}
                                >
                                    <div className="text-xs font-bold opacity-80">{p.name}</div>
                                    <div className="tabular mt-1 text-2xl font-black">{p.price}</div>
                                    <div className="mt-0.5 text-[11px] font-semibold opacity-85">{p.sub}</div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Transparent Sri Lankan LKR Pricing */}
            <section id="pricing" className="mx-auto max-w-7xl px-4 py-16 lg:px-8">
                <div className="mx-auto max-w-2xl text-center">
                    <span className="inline-flex rounded-full bg-brand-50 px-3.5 py-1 text-xs font-extrabold uppercase tracking-[0.16em] text-brand-700 ring-1 ring-brand-500/20">
                        Simple LKR Pricing
                    </span>
                    <h2 className="mt-3 text-3xl font-black tracking-tight text-ink sm:text-4xl">
                        Transparent plans built for Sri Lankan businesses
                    </h2>
                    <div className="mt-5 inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-xs">
                        <button
                            type="button"
                            onClick={() => setAnnual(false)}
                            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${!annual ? 'bg-slate-900 text-white' : 'text-ink-soft'}`}
                        >
                            Monthly
                        </button>
                        <button
                            type="button"
                            onClick={() => setAnnual(true)}
                            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${annual ? 'bg-brand-600 text-white' : 'text-ink-soft'}`}
                        >
                            Annual · Save 20%
                        </button>
                    </div>
                </div>

                <div className="mt-10 grid gap-6 lg:grid-cols-3">
                    {PLANS.map((plan) => {
                        const price = annual ? plan.annual : plan.monthly;
                        return (
                            <div
                                key={plan.name}
                                className={`relative flex flex-col justify-between rounded-3xl p-7 transition ${
                                    plan.featured
                                        ? 'bg-gradient-to-b from-[#041d3d] to-[#08305a] text-white shadow-[0_24px_60px_-20px_rgba(4,29,61,0.75)] ring-2 ring-amber-400/60'
                                        : 'border border-line bg-surface text-ink shadow-xs'
                                }`}
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="text-lg font-extrabold">{plan.name}</h3>
                                        {plan.badge && (
                                            <span className="rounded-full bg-amber-400 px-3 py-0.5 text-[10px] font-black uppercase text-slate-950">
                                                {plan.badge}
                                            </span>
                                        )}
                                    </div>
                                    <p className={`mt-1.5 text-xs ${plan.featured ? 'text-blue-100/80' : 'text-ink-soft'}`}>{plan.desc}</p>

                                    <div className="mt-6 flex items-baseline gap-1">
                                        <span className="text-xs font-bold opacity-75">LKR</span>
                                        <span className="tabular text-4xl font-black tracking-tight">{price.toLocaleString()}</span>
                                        <span className="text-xs opacity-75">/ month</span>
                                    </div>

                                    <ul className="mt-6 space-y-2.5 text-xs">
                                        {plan.features.map((feat) => (
                                            <li key={feat} className="flex items-start gap-2">
                                                <span
                                                    className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                                                        plan.featured ? 'bg-emerald-400 text-slate-950' : 'bg-brand-50 text-brand-700'
                                                    }`}
                                                >
                                                    ✓
                                                </span>
                                                <span className={plan.featured ? 'text-blue-50' : 'text-ink/85'}>{feat}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="mt-8">
                                    {plan.whatsapp ? (
                                        <a
                                            href={salesWaUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex h-12 w-full items-center justify-center rounded-full border border-line bg-paper text-sm font-extrabold text-ink transition hover:border-brand-500 hover:bg-brand-50"
                                        >
                                            💬 {plan.cta}
                                        </a>
                                    ) : (
                                        <Link
                                            href="/register"
                                            className={`inline-flex h-12 w-full items-center justify-center rounded-full text-sm font-extrabold transition ${
                                                plan.featured
                                                    ? 'bg-gradient-to-b from-amber-400 to-saffron-500 text-slate-950 shadow-lg hover:brightness-105'
                                                    : 'bg-brand-600 text-white hover:bg-brand-700'
                                            }`}
                                        >
                                            {plan.cta} →
                                        </Link>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Contact & WhatsApp Sales Banner */}
            <section id="contact" className="mx-auto max-w-7xl px-4 pb-16 lg:px-8">
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#041d3d] via-[#062852] to-[#0b4b43] p-8 text-white shadow-xl sm:p-12">
                    <div className="tech-grid pointer-events-none absolute inset-0 opacity-35" />
                    <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
                        <div>
                            <div className="text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300">Ready to Upgrade Your Counter?</div>
                            <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                                Get ALTRIX POS running in your shop today.
                            </h2>
                            <p className="mt-2 text-sm text-blue-100/85">
                                Call or WhatsApp us for hardware advice (thermal printers, barcode scanners) or a guided live walkthrough.
                            </p>
                            <div className="mt-4 flex flex-wrap gap-4 text-sm font-bold text-emerald-300">
                                <span>📞 078 335 6601</span>
                                <span>📞 070 427 6212</span>
                                <span>✉ altix99@gmail.com</span>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            <a
                                href={salesWaUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-12 items-center gap-2 rounded-full bg-emerald-500 px-7 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-400"
                            >
                                💬 Chat on WhatsApp
                            </a>
                            <Link
                                href="/register"
                                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300"
                            >
                                Create Free Workspace →
                            </Link>
                        </div>
                    </div>
                </div>
            </section>

            <footer className="border-t border-line bg-white py-6 text-center text-xs text-ink-soft">
                © {new Date().getFullYear()} <strong>ALTRIX POS</strong> · Smarter Business Solutions · Sri Lanka · 078 335 6601 | altix99@gmail.com
            </footer>
        </div>
    );
}

Landing.layout = (page) => page;
