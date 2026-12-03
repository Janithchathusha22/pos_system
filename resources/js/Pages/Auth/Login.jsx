import { Head, Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Button, Checkbox, Field, Input } from '../../Components/ui';
import { LanguageSwitcher } from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';

const DEMO_ACCOUNTS = [
    { label: 'Pharmacy Owner', sub: 'Suwa Pharmacy', email: 'owner@pharmacy.demo', badge: 'Rx' },
    { label: 'Pharmacy Cashier', sub: 'Counter Staff', email: 'cashier@pharmacy.demo', badge: 'POS' },
    { label: 'Grocery Owner', sub: 'Lanka Grocery', email: 'owner@grocery.demo', badge: 'Retail' },
    { label: 'Restaurant Owner', sub: 'Colombo Kitchen', email: 'owner@restaurant.demo', badge: 'KDS' },
];

export default function Login() {
    const { t } = useT();
    const form = useForm({ email: '', password: '', remember: true });
    const [showPassword, setShowPassword] = useState(false);

    const submit = (event) => {
        event.preventDefault();
        form.post('/login', { onFinish: () => form.reset('password') });
    };

    const fillDemo = (email) => {
        form.setData((prev) => ({ ...prev, email, password: 'password' }));
    };

    return (
        <div className="grid min-h-screen bg-paper lg:grid-cols-12">
            <Head title={t('Sign in')} />

            {/* Left Brand Showcase Panel */}
            <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-700 via-[#0a4b41] to-[#062e28] p-10 text-white lg:col-span-6 lg:flex xl:col-span-7 xl:p-14">
                {/* Subtle geometric background accents */}
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 opacity-15"
                    style={{
                        backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.45) 1px, transparent 0)',
                        backgroundSize: '28px 28px',
                    }}
                />
                <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-brand-500/30 blur-3xl" />
                <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-24 size-80 rounded-full bg-saffron-500/20 blur-3xl" />

                {/* Top Brand Mark */}
                <div className="relative z-10 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="flex size-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
                            <svg className="size-6 text-saffron-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                                <rect x="3" y="3" width="18" height="18" rx="4" strokeOpacity="0.45" />
                            </svg>
                        </div>
                        <div>
                            <div className="text-sm font-bold uppercase tracking-[0.2em] text-saffron-100">Lanka POS</div>
                            <div className="text-xs text-brand-100/80">{t('Sri Lankan Pharmacy & Retail Suite')}</div>
                        </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-brand-100 ring-1 ring-white/15">
                        <span className="size-2 rounded-full bg-emerald-400" />
                        {t('Offline-Ready')}
                    </span>
                </div>

                {/* Center Value Proposition + Live Clinical Preview */}
                <div className="relative z-10 my-auto max-w-xl py-8">
                    <div className="inline-flex items-center gap-2 rounded-full bg-saffron-500/20 px-3 py-1 text-xs font-semibold text-saffron-100 ring-1 ring-saffron-500/40">
                        <span>NMRA-Aligned</span>
                        <span aria-hidden>·</span>
                        <span>FEFO Batch Control</span>
                        <span aria-hidden>·</span>
                        <span>Trilingual Rx Labels</span>
                    </div>
                    <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
                        {t('Precision billing & batch control built for Sri Lankan pharmacies.')}
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-brand-100/85">
                        {t('Auto-FEFO expiry protection, loose-tablet pricing, generic substitute finder, controlled drug register, and 50mm trilingual dosage stickers.')}
                    </p>

                    {/* Glassmorphic Live Preview Cards */}
                    <div className="mt-7 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-md">
                            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-brand-100/80">
                                <span>{t('FEFO Batch Guard')}</span>
                                <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-emerald-200">AUTO</span>
                            </div>
                            <div className="mt-2 font-semibold">Panadol 500mg · Paracetamol</div>
                            <div className="mt-1 flex items-center justify-between text-xs text-brand-100/80">
                                <span>Batch B2608 · Rack A-01</span>
                                <span className="tabular font-semibold text-saffron-100">LKR 4.50 / tab</span>
                            </div>
                            <div className="mt-2.5 flex items-center gap-2 text-[11px]">
                                <span className="rounded-md bg-emerald-500/25 px-2 py-0.5 text-emerald-100">Exp 2027-08 ✓</span>
                                <span className="rounded-md bg-red-500/30 px-2 py-0.5 text-red-100 line-through">Exp 2026-01 Blocked</span>
                            </div>
                        </div>

                        <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-md">
                            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-brand-100/80">
                                <span>{t('Dosage Sticker · 50×30mm')}</span>
                                <span className="rounded bg-saffron-500/30 px-1.5 py-0.5 text-saffron-100">සිං · தமி · EN</span>
                            </div>
                            <div className="mt-2 rounded-lg bg-white p-2.5 text-ink shadow-sm">
                                <div className="flex items-center justify-between text-[10px] font-bold text-brand-700">
                                    <span>SUWA PHARMACY</span>
                                    <span>EXP 08/27</span>
                                </div>
                                <div className="mt-0.5 text-xs font-bold">Amoxicillin 500mg (15 Caps)</div>
                                <div className="mt-1 rounded bg-brand-50 px-1.5 py-1 text-[11px] font-semibold text-brand-700" lang="si">
                                    උදේ 1 · දවල් 1 · රෑ 1 — කෑමට පසු (දින 5)
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Languages & Capabilities */}
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-5 text-xs text-brand-100/80">
                    <div className="flex items-center gap-3 font-medium">
                        <span>English</span>
                        <span aria-hidden>·</span>
                        <span lang="si">සිංහල</span>
                        <span aria-hidden>·</span>
                        <span lang="ta">தமிழ்</span>
                    </div>
                    <div>{t('Works offline · Prints 80mm receipts & 50mm dosage labels')}</div>
                </div>
            </aside>

            {/* Right Sign-In Form Panel */}
            <main className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-6 xl:col-span-5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 lg:hidden">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">+</span>
                        <span className="text-sm font-bold uppercase tracking-wider text-brand-700">Lanka POS</span>
                    </div>
                    <div className="ml-auto">
                        <LanguageSwitcher />
                    </div>
                </div>

                <div className="mx-auto my-auto w-full max-w-md py-6">
                    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
                        <div className="mb-6">
                            <h1 className="text-2xl font-bold tracking-tight text-ink">{t('Welcome back')}</h1>
                            <p className="mt-1 text-sm text-ink-soft">{t('Sign in to open your POS terminal and branch dashboard.')}</p>
                        </div>

                        <form onSubmit={submit} className="space-y-4">
                            <Field label={t('Email')} error={form.errors.email}>
                                <Input
                                    type="email"
                                    autoFocus
                                    autoComplete="username"
                                    placeholder="owner@pharmacy.demo"
                                    value={form.data.email}
                                    onChange={(e) => form.setData('email', e.target.value)}
                                />
                            </Field>

                            <Field label={t('Password')} error={form.errors.password}>
                                <div className="relative">
                                    <Input
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        placeholder="••••••••"
                                        className="pr-16"
                                        value={form.data.password}
                                        onChange={(e) => form.setData('password', e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-paper hover:text-ink"
                                    >
                                        {showPassword ? t('Hide') : t('Show')}
                                    </button>
                                </div>
                            </Field>

                            <div className="flex items-center justify-between pt-1">
                                <Checkbox label={t('Remember me')} checked={form.data.remember} onChange={(e) => form.setData('remember', e.target.checked)} />
                                <span className="text-xs text-ink-soft">{t('Manager PIN')}: 1234</span>
                            </div>

                            <Button type="submit" size="lg" className="mt-2 h-12 w-full" disabled={form.processing}>
                                {form.processing ? t('Signing in...') : t('Sign in')}
                            </Button>
                        </form>

                        {/* One-Click Demo Quick-Fill */}
                        <div className="mt-6 border-t border-line pt-5">
                            <div className="mb-2.5 flex items-center justify-between">
                                <span className="text-xs font-semibold uppercase tracking-wider text-ink-soft">{t('Quick Demo Access')}</span>
                                <span className="text-[11px] text-ink-soft">password: <b>password</b></span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                {DEMO_ACCOUNTS.map((acc) => (
                                    <button
                                        key={acc.email}
                                        type="button"
                                        onClick={() => fillDemo(acc.email)}
                                        className={`group rounded-xl border p-2.5 text-left transition ${
                                            form.data.email === acc.email
                                                ? 'border-brand-500 bg-brand-50/70 ring-1 ring-brand-500/30'
                                                : 'border-line bg-paper/50 hover:border-brand-500/50 hover:bg-brand-50/30'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-1">
                                            <span className="truncate text-xs font-semibold text-ink">{t(acc.label)}</span>
                                            <span className="rounded bg-brand-100/80 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">{acc.badge}</span>
                                        </div>
                                        <div className="mt-0.5 truncate text-[11px] text-ink-soft">{acc.sub}</div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <p className="mt-5 text-center text-sm text-ink-soft">
                        {t('New shop?')}{' '}
                        <Link href="/register" className="font-semibold text-brand-600 hover:underline">
                            {t('Create your shop')} →
                        </Link>
                    </p>
                </div>

                <footer className="text-center text-xs text-ink-soft/75">
                    Lanka POS · {t('Built for Sri Lankan Pharmacies & Retail Businesses')}
                </footer>
            </main>
        </div>
    );
}
