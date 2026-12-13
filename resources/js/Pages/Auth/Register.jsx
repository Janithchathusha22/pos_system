import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Button, Field, Input } from '../../Components/ui';
import { LanguageSwitcher } from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';

const INDUSTRY_ORDER = ['computer', 'pharmacy', 'restaurant', 'supermarket', 'grocery', 'phone', 'hotel', 'clothing', 'hardware'];

const INDUSTRY_META = {
    computer: {
        badge: 'Tech & PC Suite',
        tone: 'bg-blue-50 text-blue-700',
        tagline: 'Serial warranty tracking, Custom PC Builder, Quotations & Repair Jobs',
        chips: ['S/N Warranty & RMA', 'Custom PC Builder', 'Repair Job Sheets', 'Quotation → POS'],
        placeholder: 'e.g. Altrix Tech & Custom PCs',
    },
    pharmacy: {
        badge: 'Clinical Suite',
        tone: 'bg-emerald-50 text-emerald-700',
        tagline: 'FEFO batch expiry guard, loose-tablet billing, Rx & 50mm dosage stickers',
        chips: ['FEFO Expiry Guard', 'Box / Card / Tablet', 'Rx & Controlled Log', 'Trilingual Stickers'],
        placeholder: 'e.g. Suwa Pharmacy & Dispensary',
    },
    restaurant: {
        badge: 'Hospitality',
        tone: 'bg-amber-50 text-amber-700',
        tagline: 'Interactive floor tables, live Kitchen Display (KDS), KOT & recipes',
        chips: ['Floor Map & Tables', 'Kitchen Display (KDS)', 'Recipe BOM', 'Service Charge'],
        placeholder: 'e.g. Colombo Kitchen & Grill',
    },
    supermarket: {
        badge: 'High-Volume',
        tone: 'bg-teal-50 text-teal-700',
        tagline: 'Fast barcode lane, scale EAN-13 weighed produce, loyalty & batches',
        chips: ['Scale Barcodes', 'Multi-Unit Packs', 'Loyalty Points', 'FEFO Batches'],
        placeholder: 'e.g. Ceylon Super Mart',
    },
    grocery: {
        tagline: 'Loose weighed goods, bag/kg multi-unit packs & customer khata credit',
        chips: ['Loose & Weighed', 'Bag / Kg Units', 'Customer Khata'],
        placeholder: 'e.g. Lanka Fresh Grocery',
    },
    phone: {
        badge: 'IMEI Tracked',
        tone: 'bg-indigo-50 text-indigo-700',
        tagline: 'Dual-IMEI scanner, warranty months on receipt & credit accounts',
        chips: ['IMEI / Serial Scan', 'Warranty Tracking', 'Accessory Bundles'],
        placeholder: 'e.g. Smart Mobile Hub',
    },
    hotel: {
        tagline: 'Restaurant floor orders, room/guest credit accounts, KOT & mini-bar',
        chips: ['Tables & KOT', 'Guest Khata', 'Recipe BOM', 'Service Charge'],
        placeholder: 'e.g. Ella Villa Resort',
    },
    clothing: {
        tagline: 'Size × colour variant matrix generator, barcode tags & loyalty points',
        chips: ['Size × Colour Matrix', 'Barcode Labels', 'Loyalty Points'],
        placeholder: 'e.g. Kandy Fashion Studio',
    },
    hardware: {
        tagline: 'Wholesale & contractor pricing tiers, length/bag units & credit ledger',
        chips: ['Wholesale Pricing', 'Multi-Unit (ft/bag)', 'Contractor Khata'],
        placeholder: 'e.g. Galle Builders Hardware',
    },
};

function IndustryIcon({ type, active }) {
    const cls = `size-6 transition ${active ? 'text-brand-600' : 'text-ink-soft group-hover:text-brand-600'}`;
    switch (type) {
        case 'computer':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <rect x="2" y="3" width="20" height="13" rx="2.5" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 21h8m-4-5v5M6 8h4m-4 3h2m6-3h4" />
                </svg>
            );
        case 'pharmacy':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v10m5-5H7" />
                    <rect x="3" y="3" width="18" height="18" rx="4.5" />
                </svg>
            );
        case 'grocery':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21 8H7" />
                    <circle cx="10" cy="20" r="1.5" />
                    <circle cx="17" cy="20" r="1.5" />
                </svg>
            );
        case 'supermarket':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 9l1.5-5h15L21 9M4 9v11h16V9M9 20v-6h6v6" />
                </svg>
            );
        case 'restaurant':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3v18m0-18a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3" />
                </svg>
            );
        case 'hotel':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M2 21h20M8 7h2m4 0h2M8 11h2m4 0h2M10 21v-5h4v5" />
                </svg>
            );
        case 'phone':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <rect x="6" y="2" width="12" height="20" rx="2.5" />
                    <path strokeLinecap="round" d="M11 18h2" />
                </svg>
            );
        case 'clothing':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 4l4 2 4-2 5 4-3 4-2-1v9H8v-9l-2 1-3-4 5-4z" />
                </svg>
            );
        default:
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2-2 2.5-2.5z" />
                </svg>
            );
    }
}

export default function Register({ industries, featureLabels }) {
    const { t } = useT();
    const { locales, locale } = usePage().props;
    const [step, setStep] = useState(1);
    const [showPassword, setShowPassword] = useState(false);

    const defaultIndustry = industries.computer ? 'computer' : 'pharmacy';

    const form = useForm({
        shop_name: '',
        industry: defaultIndustry,
        locale,
        phone: '',
        pharmacy_license_no: '',
        owner_name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const orderedIndustries = [
        ...INDUSTRY_ORDER.filter((key) => industries[key]),
        ...Object.keys(industries).filter((key) => !INDUSTRY_ORDER.includes(key)),
    ];

    const submit = (event) => {
        event.preventDefault();
        form.post('/register', {
            onError: (errors) => {
                if (errors.industry) setStep(1);
                else if (errors.shop_name || errors.phone || errors.locale) setStep(2);
                else setStep(3);
            },
        });
    };

    const steps = [
        { num: 1, title: t('Business Type') },
        { num: 2, title: t('Shop Profile') },
        { num: 3, title: t('Owner Account') },
    ];

    const selectedFeatures = industries[form.data.industry] ?? [];
    const isPharmacy = form.data.industry === 'pharmacy';
    const isComputer = form.data.industry === 'computer';
    const currentMeta = INDUSTRY_META[form.data.industry] ?? {};

    return (
        <div className="min-h-screen bg-[#f3f6f5]">
            <Head title={`${t('Create your shop')} · ALTRIX POS`} />

            {/* Clean Top Header */}
            <header className="sticky top-0 z-20 border-b border-line/80 bg-surface/95 backdrop-blur">
                <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 lg:px-8">
                    <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-xl bg-[#062852] text-xs font-black text-amber-400 shadow-sm">
                            AX
                        </div>
                        <div>
                            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-ink">
                                ALTRIX <span className="text-brand-600">POS</span>
                            </div>
                            <div className="text-xs text-ink-soft">{t('Create your shop workspace')}</div>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <LanguageSwitcher />
                        <Link href="/login" className="hidden rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink hover:bg-paper sm:inline-flex">
                            {t('Sign in')}
                        </Link>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
                {/* Clean Pill Stepper */}
                <nav aria-label="Progress" className="mb-7">
                    <ol className="flex items-center justify-between gap-2 rounded-2xl border border-line/80 bg-surface p-3 shadow-[0_4px_20px_-6px_rgba(16,24,40,0.05)] sm:px-6">
                        {steps.map((item, idx) => {
                            const active = step === item.num;
                            const done = step > item.num;
                            return (
                                <li key={item.num} className="flex flex-1 items-center gap-2 sm:gap-3">
                                    <button type="button" onClick={() => setStep(item.num)} className="flex items-center gap-2.5 text-left">
                                        <span
                                            className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                                                done
                                                    ? 'bg-brand-600 text-white'
                                                    : active
                                                      ? 'bg-brand-50 text-brand-700 ring-2 ring-brand-500'
                                                      : 'bg-paper text-ink-soft'
                                            }`}
                                        >
                                            {done ? '✓' : item.num}
                                        </span>
                                        <span className={`text-xs font-semibold sm:text-sm ${active || done ? 'text-ink' : 'text-ink-soft'}`}>
                                            {item.title}
                                        </span>
                                    </button>
                                    {idx < steps.length - 1 && (
                                        <div className={`hidden h-0.5 flex-1 rounded-full sm:block ${done ? 'bg-brand-500' : 'bg-line'}`} />
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </nav>

                <form onSubmit={submit} className="grid gap-6 lg:grid-cols-12">
                    {/* Main Step Content */}
                    <div className="lg:col-span-8">
                        {step === 1 && (
                            <section className="rounded-3xl border border-line/80 bg-surface p-5 shadow-[0_8px_30px_-10px_rgba(16,24,40,0.06)] sm:p-7">
                                <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
                                    <div>
                                        <h1 className="text-xl font-bold tracking-tight text-ink">{t('Choose your business type')}</h1>
                                        <p className="mt-1 text-sm text-ink-soft">
                                            {t('We pre-configure tailored workflows, print layouts, and inventory controls for your industry.')}
                                        </p>
                                    </div>
                                    <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                                        {orderedIndustries.length} {t('Industries')}
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                                    {orderedIndustries.map((key) => {
                                        const meta = INDUSTRY_META[key] ?? {};
                                        const features = industries[key] ?? [];
                                        const chips = meta.chips ?? features.slice(0, 3).map((f) => featureLabels[f] ?? f);
                                        const active = form.data.industry === key;
                                        const label = key === 'computer' ? t('Computer Shop') : t(key);

                                        return (
                                            <button
                                                type="button"
                                                key={key}
                                                onClick={() => form.setData('industry', key)}
                                                className={`group relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                                                    active
                                                        ? 'border-brand-500 bg-brand-50/45 shadow-sm ring-2 ring-brand-500/20'
                                                        : 'border-line/90 bg-surface hover:-translate-y-0.5 hover:border-brand-500/50 hover:shadow-md'
                                                }`}
                                            >
                                                <div>
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div
                                                            className={`flex size-11 items-center justify-center rounded-2xl transition ${
                                                                active ? 'bg-brand-100/90' : 'bg-[#f3f6f5] group-hover:bg-brand-50'
                                                            }`}
                                                        >
                                                            <IndustryIcon type={key} active={active} />
                                                        </div>
                                                        {meta.badge ? (
                                                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${meta.tone || 'bg-brand-50 text-brand-700'}`}>
                                                                {t(meta.badge)}
                                                            </span>
                                                        ) : (
                                                            active && (
                                                                <span className="flex size-5 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
                                                                    ✓
                                                                </span>
                                                            )
                                                        )}
                                                    </div>

                                                    <div className="mt-3 flex items-center gap-1.5">
                                                        <span className="text-base font-bold capitalize text-ink">{label}</span>
                                                        {active && meta.badge && (
                                                            <span className="flex size-4 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
                                                                ✓
                                                            </span>
                                                        )}
                                                    </div>

                                                    {meta.tagline && (
                                                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-soft">{t(meta.tagline)}</p>
                                                    )}
                                                </div>

                                                <div className="mt-3 flex flex-wrap gap-1 border-t border-line/60 pt-2.5">
                                                    {chips.map((chip) => (
                                                        <span
                                                            key={chip}
                                                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                                active ? 'bg-white text-brand-700 ring-1 ring-brand-500/20' : 'bg-[#f3f6f5] text-ink-soft'
                                                            }`}
                                                        >
                                                            {t(chip)}
                                                        </span>
                                                    ))}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="mt-6 flex justify-end border-t border-line pt-5">
                                    <Button type="button" size="lg" className="h-11 rounded-full px-7" onClick={() => setStep(2)}>
                                        {t('Continue to Shop Profile')} →
                                    </Button>
                                </div>
                            </section>
                        )}

                        {step === 2 && (
                            <section className="rounded-3xl border border-line/80 bg-surface p-5 shadow-[0_8px_30px_-10px_rgba(16,24,40,0.06)] sm:p-7">
                                <div className="mb-5">
                                    <h1 className="text-xl font-bold text-ink">{t('Shop details')}</h1>
                                    <p className="mt-1 text-sm text-ink-soft">
                                        {t('This branding appears on your thermal receipts, warranty certificates, and labels.')}
                                    </p>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label={t('Shop name')} error={form.errors.shop_name} className="sm:col-span-2">
                                        <Input
                                            autoFocus
                                            className="h-11 rounded-xl"
                                            placeholder={currentMeta.placeholder || 'e.g. Altrix Business Store'}
                                            value={form.data.shop_name}
                                            onChange={(e) => form.setData('shop_name', e.target.value)}
                                        />
                                    </Field>
                                    <Field label={t('Phone')} error={form.errors.phone}>
                                        <Input
                                            className="h-11 rounded-xl"
                                            placeholder="0112 345 678 / 077 123 4567"
                                            value={form.data.phone}
                                            onChange={(e) => form.setData('phone', e.target.value)}
                                        />
                                    </Field>
                                    {isPharmacy && (
                                        <Field label={t('NMRA / Pharmacy License No. (Optional)')} error={form.errors.pharmacy_license_no}>
                                            <Input
                                                className="h-11 rounded-xl"
                                                placeholder="NMRA/PH/2026/00142"
                                                value={form.data.pharmacy_license_no}
                                                onChange={(e) => form.setData('pharmacy_license_no', e.target.value)}
                                            />
                                        </Field>
                                    )}
                                    <Field label={t('Default language')} error={form.errors.locale} className="sm:col-span-2">
                                        <div className="grid grid-cols-3 gap-2.5">
                                            {Object.entries(locales).map(([code, label]) => (
                                                <button
                                                    type="button"
                                                    key={code}
                                                    lang={code}
                                                    onClick={() => form.setData('locale', code)}
                                                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                                                        form.data.locale === code
                                                            ? 'border-brand-500 bg-brand-50 text-brand-700 ring-1 ring-brand-500/30'
                                                            : 'border-line bg-surface text-ink-soft hover:border-brand-500/40'
                                                    }`}
                                                >
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </Field>
                                </div>

                                <div className="mt-6 flex items-center justify-between border-t border-line pt-5">
                                    <Button type="button" variant="secondary" className="rounded-full" onClick={() => setStep(1)}>
                                        ← {t('Back')}
                                    </Button>
                                    <Button type="button" size="lg" className="h-11 rounded-full px-7" onClick={() => setStep(3)}>
                                        {t('Continue to Owner Account')} →
                                    </Button>
                                </div>
                            </section>
                        )}

                        {step === 3 && (
                            <section className="rounded-3xl border border-line/80 bg-surface p-5 shadow-[0_8px_30px_-10px_rgba(16,24,40,0.06)] sm:p-7">
                                <div className="mb-5">
                                    <h1 className="text-xl font-bold text-ink">{t('Owner account')}</h1>
                                    <p className="mt-1 text-sm text-ink-soft">
                                        {t('Create the primary administrator account. You can add technicians, pharmacists, and cashiers later.')}
                                    </p>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label={t('Your name')} error={form.errors.owner_name}>
                                        <Input
                                            autoFocus
                                            className="h-11 rounded-xl"
                                            placeholder="Kasun Perera"
                                            value={form.data.owner_name}
                                            onChange={(e) => form.setData('owner_name', e.target.value)}
                                        />
                                    </Field>
                                    <Field label={t('Email')} error={form.errors.email}>
                                        <Input
                                            type="email"
                                            className="h-11 rounded-xl"
                                            placeholder="owner@myshop.lk"
                                            value={form.data.email}
                                            onChange={(e) => form.setData('email', e.target.value)}
                                        />
                                    </Field>
                                    <Field label={t('Password')} error={form.errors.password} hint={t('Minimum 8 characters')}>
                                        <div className="relative">
                                            <Input
                                                type={showPassword ? 'text' : 'password'}
                                                className="h-11 rounded-xl pr-14"
                                                value={form.data.password}
                                                onChange={(e) => form.setData('password', e.target.value)}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((prev) => !prev)}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-paper"
                                            >
                                                {showPassword ? t('Hide') : t('Show')}
                                            </button>
                                        </div>
                                    </Field>
                                    <Field label={t('Confirm password')}>
                                        <Input
                                            type={showPassword ? 'text' : 'password'}
                                            className="h-11 rounded-xl"
                                            value={form.data.password_confirmation}
                                            onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                        />
                                    </Field>
                                </div>

                                <div className="mt-6 flex items-center justify-between border-t border-line pt-5">
                                    <Button type="button" variant="secondary" className="rounded-full" onClick={() => setStep(2)}>
                                        ← {t('Back')}
                                    </Button>
                                    <Button type="submit" size="lg" className="h-11 rounded-full px-8" disabled={form.processing}>
                                        {form.processing ? t('Creating shop...') : t('Launch My Shop')} →
                                    </Button>
                                </div>
                            </section>
                        )}
                    </div>

                    {/* Right Sticky Live Preview Sidebar */}
                    <aside className="space-y-4 lg:col-span-4">
                        <div className="sticky top-24 rounded-3xl border border-line/80 bg-surface p-5 shadow-[0_8px_30px_-10px_rgba(16,24,40,0.06)]">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-600">{t('Live Print Preview')}</span>
                                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold capitalize text-brand-700">
                                    {form.data.industry === 'computer' ? t('Computer Shop') : t(form.data.industry)}
                                </span>
                            </div>

                            {/* Thermal / Invoice Paper Preview */}
                            <div className="mt-4 rounded-2xl border border-dashed border-line bg-[#f8faf9] p-4 font-mono text-xs">
                                <div className="text-center">
                                    <div className="text-sm font-bold text-ink">
                                        {form.data.shop_name || (isComputer ? 'ALTRIX TECH & PC' : isPharmacy ? 'SUWA PHARMACY' : 'ALTRIX POS STORE')}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-ink-soft">{form.data.phone || '0112 345 678'}</div>
                                    {isPharmacy && form.data.pharmacy_license_no && (
                                        <div className="text-[10px] text-ink-soft">NMRA: {form.data.pharmacy_license_no}</div>
                                    )}
                                </div>
                                <div className="my-2.5 border-t border-dashed border-line" />

                                {isComputer ? (
                                    <div className="space-y-1 text-[11px]">
                                        <div className="flex justify-between font-semibold">
                                            <span>ASUS Dual RTX 4060 8GB</span>
                                            <span className="tabular">118,500.00</span>
                                        </div>
                                        <div className="text-[10px] text-ink-soft">S/N: SN-RTX4060-88412</div>
                                        <div className="mt-2 rounded-lg bg-blue-50 p-1.5 font-sans text-[10px] font-bold text-blue-700">
                                            ✓ 36 Months Agent Warranty (Valid till 2029)
                                        </div>
                                    </div>
                                ) : isPharmacy ? (
                                    <div className="space-y-1 text-[11px]">
                                        <div className="flex justify-between">
                                            <span>Panadol 500mg × 1 card</span>
                                            <span className="tabular font-semibold">54.00</span>
                                        </div>
                                        <div className="text-[10px] text-ink-soft">Batch B27010 · Exp 2028-02</div>
                                        <div className="mt-2 rounded-lg bg-brand-50 p-1.5 font-sans text-[10px] font-semibold text-brand-700" lang={form.data.locale}>
                                            {form.data.locale === 'si'
                                                ? 'උදේ 1 · දවල් 1 · රෑ 1 — කෑමට පසු'
                                                : form.data.locale === 'ta'
                                                  ? 'காலை 1 · மதியம் 1 · இரவு 1 — உணவுக்குப் பின்'
                                                  : 'Morning 1 · Noon 1 · Night 1 — After Meal'}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-1 text-[11px]">
                                        <div className="flex justify-between">
                                            <span>Sample Item × 1</span>
                                            <span className="tabular font-semibold">1,450.00</span>
                                        </div>
                                    </div>
                                )}

                                <div className="my-2.5 border-t border-dashed border-line" />
                                <div className="text-center font-sans text-[11px] text-ink-soft" lang={form.data.locale}>
                                    {form.data.locale === 'si'
                                        ? 'ස්තූතියි! නැවත එන්න.'
                                        : form.data.locale === 'ta'
                                          ? 'நன்றி! மீண்டும் வருக.'
                                          : 'Thank you! Powered by ALTRIX POS.'}
                                </div>
                            </div>

                            {/* Active Modules List */}
                            <div className="mt-4">
                                <div className="text-xs font-bold text-ink">{t('Activated Modules')}</div>
                                <ul className="mt-2.5 space-y-1.5 text-xs text-ink-soft">
                                    {selectedFeatures.map((f) => (
                                        <li key={f} className="flex items-center gap-2">
                                            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-600">
                                                ✓
                                            </span>
                                            <span>{t(featureLabels[f] ?? f)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="mt-5 border-t border-line pt-4 text-center text-xs text-ink-soft">
                                {t('Already have an account?')}{' '}
                                <Link href="/login" className="font-bold text-brand-600 hover:underline">
                                    {t('Sign in')}
                                </Link>
                            </div>
                        </div>
                    </aside>
                </form>
            </main>
        </div>
    );
}
