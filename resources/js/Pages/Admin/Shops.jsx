import { Head, router } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, Input, Select, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

export default function Shops({ tenants = [], stats = {} }) {
    const { t } = useT();
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return tenants.filter((shop) => {
            if (statusFilter === 'active' && !shop.is_active_sub) return false;
            if (statusFilter === 'locked' && shop.is_active_sub) return false;
            if (!q) return true;
            return (
                (shop.name || '').toLowerCase().includes(q) ||
                (shop.industry || '').toLowerCase().includes(q) ||
                (shop.phone || '').toLowerCase().includes(q)
            );
        });
    }, [tenants, search, statusFilter]);

    const updateShop = (shopId, payload) => {
        router.put(`/admin/shops/${shopId}`, payload, { preserveScroll: true });
    };

    return (
        <>
            <Head title={t('Super-Admin · SaaS Shops & Subscriptions')} />

            <TechHero
                eyebrow={t('SAAS PLATFORM CONTROL')}
                title={t('ALTRIX POS — Client Shops & Subscriptions')}
                subtitle={t('Control monthly/annual subscriptions, extend trials, suspend unpaid accounts, and launch any client shop portal.')}
                accent="violet"
                stats={[
                    { label: t('Total Client Shops'), value: stats.total_shops ?? 0 },
                    { label: t('Active / Trial'), value: stats.active_shops ?? 0, tone: 'text-emerald-300' },
                    { label: t('Suspended / Expired'), value: stats.suspended_or_expired ?? 0, tone: 'text-rose-400' },
                    { label: t('Platform Sales Volume'), value: money(stats.platform_gmv ?? 0, 'LKR'), tone: 'text-amber-300' },
                ]}
            >
                <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" href="/admin/invoice-studio">
                        ✨ Invoice Studio Admin
                    </Button>
                    <Button variant="accent" href="/register">
                        + {t('Create Client Shop')}
                    </Button>
                </div>
            </TechHero>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-1.5">
                    {[
                        { key: 'all', label: `${t('All')} (${tenants.length})` },
                        { key: 'active', label: `🟢 ${t('Active')}` },
                        { key: 'locked', label: `🔴 ${t('Locked / Expired')}` },
                    ].map((p) => (
                        <button
                            key={p.key}
                            type="button"
                            onClick={() => setStatusFilter(p.key)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                                statusFilter === p.key ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'
                            }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
                <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('Search shop name, industry, phone...')}
                    className="h-9 w-72"
                />
            </div>

            <Card className="overflow-hidden" padded={false}>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                            <tr>
                                <th className="px-4 py-3">{t('Shop')}</th>
                                <th className="px-4 py-3">{t('Plan & Status')}</th>
                                <th className="px-4 py-3">{t('Expires')}</th>
                                <th className="px-4 py-3 text-right">{t('Usage / Revenue')}</th>
                                <th className="px-4 py-3 text-right">{t('SaaS Controls')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {filtered.map((shop) => (
                                <tr key={shop.id} className="hover:bg-paper/40">
                                    <td className="px-4 py-3">
                                        <div className="font-bold text-ink">
                                            #{shop.id} · {shop.name}
                                        </div>
                                        <div className="text-xs capitalize text-ink-soft">
                                            {shop.industry} · {shop.phone || '—'} · {shop.users_count} {t('users')}
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-1.5">
                                            <Select
                                                value={shop.plan}
                                                onChange={(e) => updateShop(shop.id, { plan: e.target.value })}
                                                className="h-8 w-28 text-xs"
                                            >
                                                <option value="trial">Trial</option>
                                                <option value="starter">Starter</option>
                                                <option value="pro">Pro</option>
                                                <option value="enterprise">Enterprise</option>
                                            </Select>
                                            <Badge tone={!shop.is_active_sub ? 'danger' : shop.subscription_status === 'trial' ? 'warn' : 'brand'}>
                                                {shop.subscription_status}
                                            </Badge>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 text-xs">
                                        <div className="font-semibold text-ink">{shop.subscription_expires_at || t('Unlimited')}</div>
                                        {shop.days_left !== null && (
                                            <div className={shop.days_left < 0 ? 'font-bold text-danger-600' : 'text-ink-soft'}>
                                                {shop.days_left < 0 ? `${t('Expired')} ${Math.abs(shop.days_left)}d` : `${shop.days_left}d left`}
                                            </div>
                                        )}
                                    </td>
                                    <td className="tabular px-4 py-3 text-right text-xs">
                                        <div className="font-bold text-ink">{money(shop.total_revenue, 'LKR')}</div>
                                        <div className="text-ink-soft">{shop.sales_count} {t('bills')}</div>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="flex flex-wrap justify-end gap-1.5">
                                            <Button size="sm" variant="primary" onClick={() => updateShop(shop.id, { extend_days: 30 })}>
                                                +30d
                                            </Button>
                                            <Button size="sm" variant="secondary" onClick={() => updateShop(shop.id, { extend_days: 365 })}>
                                                +1 Yr
                                            </Button>
                                            {shop.subscription_status === 'suspended' ? (
                                                <Button size="sm" variant="accent" onClick={() => updateShop(shop.id, { subscription_status: 'active' })}>
                                                    {t('Activate')}
                                                </Button>
                                            ) : (
                                                <Button size="sm" variant="danger" onClick={() => updateShop(shop.id, { subscription_status: 'suspended' })}>
                                                    {t('Suspend')}
                                                </Button>
                                            )}
                                            <a
                                                href={`/shop/${shop.id}/login`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex h-8 items-center rounded-xl border border-line bg-surface px-2.5 text-xs font-bold text-ink hover:bg-paper"
                                            >
                                                {t('Portal')} ↗
                                            </a>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </>
    );
}
