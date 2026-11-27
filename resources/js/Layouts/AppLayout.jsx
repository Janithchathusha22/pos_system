import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { useT } from '../lib/i18n';

export function LanguageSwitcher({ compact = false }) {
    const { locale, locales } = usePage().props;
    const short = { en: 'EN', si: 'සිං', ta: 'தமி' };
    return (
        <div className="inline-flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Language">
            {Object.keys(locales).map((code) => (
                <button
                    key={code}
                    type="button"
                    lang={code}
                    onClick={() => router.post('/locale', { locale: code }, { preserveScroll: true, preserveState: true })}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        locale === code ? 'bg-brand-600 text-white' : 'text-ink-soft hover:text-ink'
                    }`}
                >
                    {compact ? short[code] : short[code]}
                </button>
            ))}
        </div>
    );
}

function navigation(t, features, isManager) {
    const has = (feature) => features.includes(feature);
    return [
        { label: t('Dashboard'), href: '/dashboard', match: '/dashboard' },
        { label: t('POS Terminal'), href: '/pos', match: '/pos', exact: true },
        has('tables') && { label: t('Tables'), href: '/ops/tables', match: '/ops/tables' },
        has('kitchen') && { label: t('Kitchen Display'), href: '/ops/kitchen', match: '/ops/kitchen' },
        { label: t('Sales'), href: '/pos/sales', match: '/pos/sales' },
        { label: t('Shift'), href: '/pos/shift', match: '/pos/shift' },
        { label: t('Customers'), href: '/pos/customers', match: '/pos/customers' },
        isManager && { section: t('Inventory') },
        isManager && { label: t('Products'), href: '/inventory/products', match: '/inventory/products' },
        isManager && { label: t('Goods Received'), href: '/inventory/grns', match: '/inventory/grns' },
        isManager && { label: t('Stock & Expiry'), href: '/inventory/stock', match: '/inventory/stock' },
        isManager && { section: t('Settings') },
        isManager && { label: t('Shop Settings'), href: '/settings/shop', match: '/settings/shop' },
        isManager && { label: t('Users'), href: '/settings/users', match: '/settings/users' },
    ].filter(Boolean);
}

export default function AppLayout({ children, fullBleed = false }) {
    const { auth, tenant, branch, branches, flash, url } = { ...usePage().props, url: usePage().url };
    const { t } = useT();
    const [menuOpen, setMenuOpen] = useState(false);
    const [toast, setToast] = useState(null);
    const items = navigation(t, tenant?.features ?? [], auth.user?.is_manager);
    const path = url.split('?')[0];

    useEffect(() => {
        if (flash?.success || flash?.error) {
            setToast(flash.success ? { tone: 'ok', text: flash.success } : { tone: 'error', text: flash.error });
            const timer = setTimeout(() => setToast(null), 3500);
            return () => clearTimeout(timer);
        }
        return undefined;
    }, [flash]);

    useEffect(() => setMenuOpen(false), [url]);

    return (
        <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
            <aside
                className={`fixed inset-y-0 left-0 z-40 w-[232px] flex-col border-r border-line bg-surface lg:static lg:flex ${menuOpen ? 'flex' : 'hidden'}`}
            >
                <div className="border-b border-line px-4 py-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-brand-600">Lanka POS</div>
                    <div className="mt-0.5 truncate font-semibold">{tenant?.name}</div>
                    <div className="text-xs capitalize text-ink-soft">{t(tenant?.industry ?? '')}</div>
                </div>
                <nav className="flex-1 overflow-y-auto px-2 py-3">
                    {items.map((item, index) =>
                        item.section ? (
                            <div key={index} className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-ink-soft/70">
                                {item.section}
                            </div>
                        ) : (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`block rounded-lg px-3 py-2 text-sm font-medium transition ${
                                    (item.exact ? path === item.match : path.startsWith(item.match))
                                        ? 'bg-brand-50 text-brand-700'
                                        : 'text-ink-soft hover:bg-paper hover:text-ink'
                                }`}
                            >
                                {item.label}
                            </Link>
                        ),
                    )}
                </nav>
                <div className="border-t border-line p-3 text-sm">
                    <div className="truncate font-medium">{auth.user?.name}</div>
                    <div className="mb-2 text-xs capitalize text-ink-soft">{auth.user?.roles?.map((role) => t(role)).join(', ')}</div>
                    <Link href="/logout" method="post" as="button" className="text-xs font-semibold text-danger-600 hover:underline">
                        {t('Log out')}
                    </Link>
                </div>
            </aside>
            {menuOpen && <div className="fixed inset-0 z-30 bg-ink/30 lg:hidden" onClick={() => setMenuOpen(false)} />}

            <div className="flex min-w-0 flex-col">
                <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur">
                    <button type="button" className="rounded-md p-2 text-ink-soft hover:bg-paper lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Menu">
                        ☰
                    </button>
                    {branches?.length > 1 ? (
                        <select
                            value={branch?.id ?? ''}
                            onChange={(event) => router.post('/branch', { branch_id: event.target.value })}
                            className="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
                            aria-label={t('Branch')}
                        >
                            {branches.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                    ) : (
                        <span className="text-sm text-ink-soft">{branch?.name}</span>
                    )}
                    <div className="ml-auto">
                        <LanguageSwitcher />
                    </div>
                </header>
                <main className={fullBleed ? 'flex-1' : 'mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6'}>{children}</main>
            </div>

            {toast && (
                <div
                    className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-lg px-4 py-3 text-sm font-medium shadow-lg ${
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
