import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { LanguageSwitcher } from './AppLayout';
import { useT } from '../lib/i18n';

export default function InvoiceStudioLayout({ children }) {
    const { t } = useT();
    const { auth, flash, quota } = usePage().props;
    const url = usePage().url || '';
    const path = url.split('?')[0];
    const [toast, setToast] = useState(null);
    const [loggingOut, setLoggingOut] = useState(false);

    useEffect(() => {
        if (flash?.success) {
            setToast({ tone: 'ok', text: flash.success });
        } else if (flash?.error) {
            setToast({ tone: 'err', text: flash.error });
        }
    }, [flash]);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), 4000);
        return () => clearTimeout(timer);
    }, [toast]);

    const handleLogout = () => {
        setLoggingOut(true);
        router.post('/logout', {}, { onFinish: () => setLoggingOut(false) });
    };

    const isSuperAdmin = Boolean(auth?.user?.is_super_admin);
    const navItems = [
        { label: 'Dashboard', href: '/invoice-studio', match: '/invoice-studio', exact: true, icon: '📋' },
        { label: 'New Invoice', href: '/invoice-studio/create', match: '/invoice-studio/create', icon: '✨' },
        { label: 'Branding & Colors', href: '/invoice-studio/branding', match: '/invoice-studio/branding', icon: '🎨' },
        { label: 'Invoice Designs', href: '/invoice-designs', match: '/invoice-designs', icon: '🖼' },
        { label: 'Plans & Quota', href: '/invoice-studio/plans', match: '/invoice-studio/plans', icon: '💳' },
    ];

    const quotaPill = () => {
        if (!quota) return null;
        if (quota.is_unlimited) {
            return (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 ring-1 ring-emerald-500/20">
                    <span>∞</span>
                    <span>{quota.plan_name}</span>
                </span>
            );
        }
        const exhausted = quota.remaining <= 0 || quota.status !== 'active';
        return (
            <Link
                href="/invoice-studio/plans"
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ring-1 transition ${
                    exhausted
                        ? 'bg-red-50 text-red-700 ring-red-500/30 hover:bg-red-100'
                        : 'bg-brand-50 text-brand-700 ring-brand-500/25 hover:bg-brand-100'
                }`}
            >
                <span className="tabular">
                    {quota.remaining}/{quota.invoice_limit} left
                </span>
                {quota.days_left !== null && quota.days_left >= 0 && (
                    <span className="opacity-75">· {quota.days_left}d</span>
                )}
            </Link>
        );
    };

    return (
        <div className="min-h-screen bg-[#f3f6f5] text-ink">
            <header className="sticky top-0 z-30 border-b border-line/80 bg-white/90 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 lg:px-6">
                    <div className="flex items-center gap-5">
                        <Link href="/invoice-studio" className="flex items-center gap-2.5">
                            <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#041d3d] to-[#0f6a5c] text-xs font-black text-amber-300 shadow-sm">
                                IS
                            </div>
                            <div className="leading-tight">
                                <div className="text-sm font-black uppercase tracking-wider text-ink">
                                    ALTRIX <span className="text-brand-600">Invoice Studio</span>
                                </div>
                                <div className="text-[10px] font-medium text-ink-soft">Custom Invoices · No POS Needed</div>
                            </div>
                        </Link>

                        <nav className="hidden items-center gap-1 md:flex">
                            {navItems.map((item) => {
                                const active = item.exact ? path === item.match : path.startsWith(item.match);
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                                            active
                                                ? 'bg-slate-900 text-white shadow-xs'
                                                : 'text-ink-soft hover:bg-paper hover:text-ink'
                                        }`}
                                    >
                                        <span>{item.icon}</span>
                                        <span>{t(item.label)}</span>
                                    </Link>
                                );
                            })}
                        </nav>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <div className="hidden sm:block">{quotaPill()}</div>
                        <LanguageSwitcher compact />

                        {auth?.user?.has_shop && (
                            <Link
                                href="/dashboard"
                                className="hidden h-8 items-center gap-1 rounded-full border border-line bg-paper px-3 text-xs font-bold text-ink transition hover:border-brand-500/40 lg:inline-flex"
                            >
                                ← {t('POS Shop')}
                            </Link>
                        )}
                        {isSuperAdmin && (
                            <Link
                                href="/admin/invoice-studio"
                                className="hidden h-8 items-center gap-1 rounded-full border border-violet-500/25 bg-violet-50 px-3 text-xs font-bold text-violet-700 transition hover:bg-violet-100 xl:inline-flex"
                            >
                                🛡 Admin
                            </Link>
                        )}
                        <button
                            type="button"
                            onClick={handleLogout}
                            disabled={loggingOut}
                            className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-danger-600 transition hover:bg-danger-50 disabled:opacity-50"
                        >
                            {t('Log out')}
                        </button>
                    </div>
                </div>

                {/* Mobile quick navigation */}
                <div className="flex items-center gap-1.5 overflow-x-auto border-t border-line/60 px-4 py-2 md:hidden">
                    {navItems.map((item) => {
                        const active = item.exact ? path === item.match : path.startsWith(item.match);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                                    active ? 'bg-slate-900 text-white' : 'bg-paper text-ink-soft'
                                }`}
                            >
                                {item.icon} {t(item.label)}
                            </Link>
                        );
                    })}
                    <div className="ml-auto shrink-0">{quotaPill()}</div>
                </div>
            </header>

            <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-6">{children}</main>

            {toast && (
                <div
                    className={`fixed right-4 bottom-4 z-50 max-w-sm rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${
                        toast.tone === 'ok' ? 'bg-ink text-white' : 'bg-danger-600 text-white'
                    }`}
                    role="status"
                >
                    {toast.text}
                </div>
            )}
        </div>
    );
}
