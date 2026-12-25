import { Head, router, usePage } from '@inertiajs/react';
import { Badge, Button, Card, PageHeader } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function Reorder({ items = [], scope = 'branch', branchesCount = 1, stats = {} }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency || 'LKR';

    return (
        <>
            <Head title={t('Reorder & Low-Stock Planner')} />
            <PageHeader
                title={t('Reorder & Low-Stock Purchase Planner')}
                subtitle={t('Identify items below reorder level, calculate suggested order quantities & export supplier purchase sheets.')}
                actions={
                    <div className="flex flex-wrap gap-2">
                        <a
                            href={`/inventory/reorder?scope=${scope}&export=csv`}
                            className="inline-flex h-10 items-center rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-paper"
                        >
                            ⬇ {t('Export Purchase Order CSV')}
                        </a>
                        <Button variant="primary" href="/inventory/grns/create">
                            + {t('Receive Stock (GRN)')}
                        </Button>
                    </div>
                }
            />

            <div className="mb-5 grid gap-3 sm:grid-cols-3">
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Items Below Reorder Level')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-amber-700">{stats.low_count ?? 0}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Out of Stock (0 Qty)')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-danger-600">{stats.out_of_stock ?? 0}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Est. Restock Budget')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-ink">{money(stats.total_est_cost ?? 0, currency)}</div>
                    </div>
                </Card>
            </div>

            {branchesCount > 1 && (
                <div className="mb-4 flex gap-2">
                    {[
                        { key: 'branch', label: t('Active Branch Only') },
                        { key: 'network', label: `🏢 ${t('All Connected Branches')}` },
                    ].map((opt) => (
                        <button
                            key={opt.key}
                            type="button"
                            onClick={() => router.get('/inventory/reorder', { scope: opt.key }, { preserveState: true, replace: true })}
                            className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                                scope === opt.key ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            )}

            <Card padded={false} className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                            <tr>
                                <th className="px-4 py-3">{t('Product')}</th>
                                <th className="px-4 py-3 text-right">{t('On Hand')}</th>
                                <th className="px-4 py-3 text-right">{t('Reorder Level')}</th>
                                <th className="px-4 py-3 text-right">{t('Suggested Order')}</th>
                                <th className="px-4 py-3 text-right">{t('Unit Cost')}</th>
                                <th className="px-4 py-3 text-right">{t('Est. Total')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {items.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-4 py-10 text-center text-ink-soft">
                                        ✓ {t('All tracked products are healthy and above reorder level!')}
                                    </td>
                                </tr>
                            ) : (
                                items.map((row) => (
                                    <tr key={row.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-ink">{row.name}</div>
                                            <div className="text-[10.5px] text-ink-soft">{row.sku || '—'} {row.barcode ? `· ${row.barcode}` : ''}</div>
                                        </td>
                                        <td className="tabular px-4 py-3 text-right">
                                            <Badge tone={row.stock <= 0 ? 'danger' : 'warn'}>
                                                {num(row.stock, 2)} {row.unit}
                                            </Badge>
                                        </td>
                                        <td className="tabular px-4 py-3 text-right text-ink-soft">{num(row.reorder_level, 2)} {row.unit}</td>
                                        <td className="tabular px-4 py-3 text-right font-extrabold text-brand-700">{num(row.suggested_qty, 2)} {row.unit}</td>
                                        <td className="tabular px-4 py-3 text-right">{money(row.cost_price, currency)}</td>
                                        <td className="tabular px-4 py-3 text-right font-black text-ink">{money(row.est_cost, currency)}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        </>
    );
}
