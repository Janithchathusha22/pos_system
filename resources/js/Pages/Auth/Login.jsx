import { Head, Link, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { Button, Checkbox, Field, Input, Select } from '../../Components/ui';
import { LanguageSwitcher } from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';
import { getIndustryTheme } from '../../lib/industryTheme';

const DEMO_ACCOUNTS = [
    { label: 'Computer Shop', sub: 'Altrix Tech & PCs', email: 'owner@computer.demo', badge: 'PC · RMA' },
    { label: 'Pharmacy Owner', sub: 'Suwa Pharmacy', email: 'owner@pharmacy.demo', badge: 'Rx · FEFO' },
    { label: 'Restaurant', sub: 'Colombo Kitchen', email: 'owner@restaurant.demo', badge: 'KOT · KDS' },
    { label: 'Supermarket', sub: 'Ceylon Super', email: 'owner@supermarket.demo', badge: 'Retail' },
];

export default function Login({ lockedShop = null, shops = [], isLocal = true }) {
    const { t } = useT();
    const form = useForm({
        email: '',
        password: '',
        tenant_id: lockedShop?.id ? String(lockedShop.id) : '',
        remember: true,
    });
    const [showPassword, setShowPassword] = useState(false);

    const handleBack = () => {
        if (window.history.length > 1) {
            window.history.back();
        } else {
            window.location.href = '/';
        }
    };

    useEffect(() => {
        const onKey = (event) => {
            if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'Backspace')) {
                event.preventDefault();
                handleBack();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const submit = (event) => {
        event.preventDefault();
        form.post('/login', { onFinish: () => form.reset('password') });
    };

    const fillDemo = (email) => {
        form.setData((prev) => ({ ...prev, email, password: 'password', tenant_id: '' }));
    };

    const activeTheme = lockedShop ? getIndustryTheme(lockedShop.industry) : null;

    return (
        <div className="grid min-h-screen bg-[#f3f6f5] lg:grid-cols-12">
            <Head title={`${lockedShop ? `${lockedShop.name} · ` : ''}${t('Sign in')} · ALTRIX POS`} />

            {/* Left Showcase Panel — Built around the official ALTRIX POS Brand Poster */}
            <aside className="relative hidden flex-col items-center justify-between overflow-hidden bg-gradient-to-b from-[#041d3d] via-[#062852] to-[#03152e] p-6 text-white lg:col-span-6 lg:flex xl:col-span-7 xl:p-8">
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 opacity-20"
                    style={{
                        backgroundImage:
                            'radial-gradient(circle at 20% 15%, rgba(250, 188, 15, 0.28), transparent 45%), radial-gradient(circle at 80% 85%, rgba(19, 128, 111, 0.35), transparent 50%)',
                    }}
                />

                {/* Framed Official ALTRIX Promotional Artwork */}
                <div className="relative z-10 flex w-full flex-1 items-center justify-center py-2">
                    <div className="relative max-h-[86vh] w-full max-w-[560px] overflow-hidden rounded-3xl border border-white/15 bg-[#041d3d] shadow-[0_25px_70px_-15px_rgba(0,0,0,0.75)] ring-1 ring-amber-400/20">
                        <img
                            src="/image/f90b3754-9879-4e2f-bb20-0f31f2cf5925.png"
                            alt="ALTRIX Smarter Business Solutions — Professional Billing, Clear Records, Better Control"
                            className="h-full max-h-[84vh] w-full object-contain"
                        />
                    </div>
                </div>

                {/* Subtle Trilingual & Multi-Industry Strip */}
                <div className="relative z-10 mt-2 flex w-full max-w-[560px] flex-wrap items-center justify-between gap-2 px-2 text-xs text-blue-100/80">
                    <span className="inline-flex items-center gap-2 font-medium">
                        <span className="size-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                        <span>{t('Offline-First Cloud & Local POS')}</span>
                    </span>
                    <span className="font-medium">
                        English · <span lang="si">සිංහල</span> · <span lang="ta">தமிழ்</span>
                    </span>
                </div>
            </aside>

            {/* Right Clean SaaS Sign-In Panel */}
            <main className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-6 xl:col-span-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={handleBack}
                            title="Alt + ←"
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-ink shadow-2xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                        >
                            <span>←</span>
                            <span>{t('Back')}</span>
                            <kbd className="hidden rounded bg-paper px-1 font-mono text-[9px] text-ink-soft ring-1 ring-line sm:inline">Alt+←</kbd>
                        </button>
                        <div className="flex size-9 items-center justify-center rounded-xl bg-[#062852] text-sm font-black tracking-tighter text-amber-400 shadow-sm">
                            AX
                        </div>
                        <div>
                            <div className="text-sm font-extrabold tracking-wider text-ink">
                                ALTRIX <span className="text-brand-600">POS</span>
                            </div>
                            <div className="text-[11px] text-ink-soft">Smarter Business Solutions</div>
                        </div>
                    </div>
                    <LanguageSwitcher />
                </div>

                <div className="mx-auto my-auto w-full max-w-md py-6">
                    <div className="rounded-3xl border border-line/80 bg-surface p-7 shadow-[0_12px_40px_-12px_rgba(16,24,40,0.08)] sm:p-9">
                        {lockedShop ? (
                            <div className="mb-6">
                                <div className="flex items-center justify-between gap-2">
                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${activeTheme?.pill || 'bg-brand-50 text-brand-700 ring-brand-500/20'}`}>
                                        <span>{activeTheme?.icon}</span>
                                        <span>{t(activeTheme?.label || lockedShop.industry)}</span>
                                    </span>
                                    <Link href="/login" className="text-xs font-semibold text-brand-600 hover:underline">
                                        {t('Switch Shop')}
                                    </Link>
                                </div>
                                <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink">{lockedShop.name}</h1>
                                <p className="mt-1 text-sm text-ink-soft">
                                    {t('Dedicated Shop Counter Login — sign in directly to this shop.')}
                                </p>
                            </div>
                        ) : (
                            <div className="mb-6">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                                    <span className="size-1.5 rounded-full bg-brand-600" />
                                    {t('Multi-Industry POS Platform')}
                                </span>
                                <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink">{t('Welcome back')}</h1>
                                <p className="mt-1 text-sm text-ink-soft">{t('Sign in to launch your billing counter and live inventory.')}</p>
                            </div>
                        )}

                        <form onSubmit={submit} className="space-y-4">
                            {!lockedShop && shops.length > 0 && (
                                <Field
                                    label={t('Select Shop')}
                                    error={form.errors.tenant_id}
                                    hint={
                                        form.data.tenant_id
                                            ? `${t('Direct counter URL')}: /shop/${form.data.tenant_id}/login`
                                            : undefined
                                    }
                                >
                                    <Select
                                        className="h-11 rounded-xl"
                                        value={form.data.tenant_id}
                                        onChange={(e) => form.setData('tenant_id', e.target.value)}
                                    >
                                        <option value="">{t('All Shops (Auto-detect by email)')}</option>
                                        {shops.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} ({t(s.industry)})
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                            )}

                            <Field label={t('Email')} error={form.errors.email}>
                                <Input
                                    type="email"
                                    autoFocus
                                    autoComplete="username"
                                    placeholder={lockedShop ? 'cashier@yourshop.lk' : 'owner@yourshop.lk'}
                                    className="h-11 rounded-xl"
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
                                        className="h-11 rounded-xl pr-16"
                                        value={form.data.password}
                                        onChange={(e) => form.setData('password', e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1 text-xs font-semibold text-ink-soft hover:bg-paper hover:text-ink"
                                    >
                                        {showPassword ? t('Hide') : t('Show')}
                                    </button>
                                </div>
                            </Field>

                            <div className="flex items-center justify-between pt-0.5">
                                <Checkbox label={t('Remember me')} checked={form.data.remember} onChange={(e) => form.setData('remember', e.target.checked)} />
                                <div className="flex items-center gap-2">
                                    {isLocal && (
                                        <span className="rounded-md bg-paper px-2 py-0.5 text-xs font-medium text-ink-soft">{t('PIN')}: 1234</span>
                                    )}
                                    <Link href="/forgot-password" className="text-xs font-semibold text-brand-600 hover:underline">
                                        {t('Forgot password?')}
                                    </Link>
                                </div>
                            </div>

                            <Button type="submit" size="lg" className="mt-2 h-12 w-full rounded-full shadow-sm" disabled={form.processing}>
                                {form.processing ? t('Signing in...') : t('Sign in to Terminal')} →
                            </Button>
                        </form>

                        {/* One-Click Demo Quick-Fill (Local / Testing only, hidden on shop-locked portals) */}
                        {!lockedShop && isLocal && (
                            <div className="mt-6 border-t border-line pt-5">
                                <div className="mb-2.5 flex items-center justify-between">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">{t('Instant Demo Workspaces')}</span>
                                    <span className="text-[11px] text-ink-soft">
                                        pw: <b className="text-ink">password</b>
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    {DEMO_ACCOUNTS.map((acc) => {
                                        const selected = form.data.email === acc.email;
                                        return (
                                            <button
                                                key={acc.email}
                                                type="button"
                                                onClick={() => fillDemo(acc.email)}
                                                className={`group rounded-2xl border p-2.5 text-left transition ${
                                                    selected
                                                        ? 'border-brand-500 bg-brand-50/80 ring-2 ring-brand-500/20'
                                                        : 'border-line bg-paper/40 hover:border-brand-500/50 hover:bg-brand-50/30'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-1">
                                                    <span className="truncate text-xs font-bold text-ink">{t(acc.label)}</span>
                                                    <span className="shrink-0 rounded-full bg-brand-100/90 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                                                        {acc.badge}
                                                    </span>
                                                </div>
                                                <div className="mt-0.5 truncate text-[11px] text-ink-soft">{acc.sub}</div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    <p className="mt-5 text-center text-sm text-ink-soft">
                        {t('Starting a new business?')}{' '}
                        <Link href="/register" className="font-bold text-brand-600 hover:underline">
                            {t('Create your shop')} →
                        </Link>
                    </p>
                </div>

                <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-xs text-ink-soft/80">
                    <span className="font-semibold text-ink/80">ALTRIX POS</span>
                    <span>·</span>
                    <span>078 335 6601 / 070 427 6212</span>
                    <span>·</span>
                    <span>altix99@gmail.com</span>
                </footer>
            </main>
        </div>
    );
}
