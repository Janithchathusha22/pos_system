import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, Checkbox, Field, Input, Modal, PageHeader, Select, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function BranchNetwork({ branchCards = [], networkStats = {}, stockMatrix = [], transfers = [] }) {
    const { t } = useT();
    const { tenant, auth } = usePage().props;
    const currency = tenant?.currency || 'LKR';
    const isOwner = Boolean(auth?.user?.is_owner || auth?.user?.roles?.includes?.('owner'));

    const [activeTab, setActiveTab] = useState('overview');
    const [stockSearch, setStockSearch] = useState('');
    const [branchModal, setBranchModal] = useState(null); // null | 'new' | branchObj
    const [transferModal, setTransferModal] = useState(false);

    const branchForm = useForm({ name: '', code: '', address: '', phone: '', is_active: true });
    const transferForm = useForm({
        from_branch_id: branchCards[0]?.id ?? '',
        to_branch_id: branchCards[1]?.id ?? '',
        instant_receive: false,
        notes: '',
        items: [{ product_id: '', quantity: 1, serials: [] }],
    });

    const openBranchModal = (branch = null) => {
        branchForm.clearErrors();
        if (branch) {
            branchForm.setData({
                name: branch.name,
                code: branch.code,
                address: branch.address || '',
                phone: branch.phone || '',
                is_active: branch.is_active !== false,
            });
            setBranchModal(branch);
        } else {
            branchForm.setData({ name: '', code: '', address: '', phone: '', is_active: true });
            setBranchModal('new');
        }
    };

    const openQuickTransfer = (productId = '', fromId = null) => {
        const defaultFrom = fromId || branchCards.find((b) => b.is_current)?.id || branchCards[0]?.id || '';
        const defaultTo = branchCards.find((b) => Number(b.id) !== Number(defaultFrom))?.id || '';
        transferForm.setData({
            from_branch_id: defaultFrom,
            to_branch_id: defaultTo,
            instant_receive: isOwner,
            notes: '',
            items: [{ product_id: productId || stockMatrix[0]?.id || '', quantity: 1, serials: [] }],
        });
        setTransferModal(true);
    };

    const filteredMatrix = useMemo(() => {
        const q = stockSearch.trim().toLowerCase();
        if (!q) return stockMatrix;
        return stockMatrix.filter(
            (p) =>
                (p.name || '').toLowerCase().includes(q) ||
                (p.sku || '').toLowerCase().includes(q) ||
                (p.barcode || '').toLowerCase().includes(q),
        );
    }, [stockMatrix, stockSearch]);

    const addTransferRow = () => {
        transferForm.setData('items', [...transferForm.data.items, { product_id: '', quantity: 1, serials: [] }]);
    };

    const updateTransferRow = (idx, patch) => {
        transferForm.setData(
            'items',
            transferForm.data.items.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
        );
    };

    const removeTransferRow = (idx) => {
        if (transferForm.data.items.length <= 1) return;
        transferForm.setData(
            'items',
            transferForm.data.items.filter((_, i) => i !== idx),
        );
    };

    return (
        <>
            <Head title={t('Connected Multi-Branch Hub')} />

            <TechHero
                eyebrow={t('CONNECTED MULTI-BRANCH NETWORK')}
                title={`${tenant?.name} — ${t('Connected Branches & Stock Sync')}`}
                subtitle={t('Monitor every branch live in one place, compare cross-branch stock levels, and transfer inventory or serials between branches.')}
                accent="emerald"
                stats={[
                    { label: t('Connected Branches'), value: networkStats.branches_count ?? 0 },
                    { label: t('All-Branch Sales Today'), value: money(networkStats.today_revenue ?? 0, currency), tone: 'text-emerald-300' },
                    { label: t('30-Day Network Sales'), value: money(networkStats.month_revenue ?? 0, currency), tone: 'text-amber-300' },
                    { label: t('In-Transit Transfers'), value: networkStats.in_transit_count ?? 0, tone: 'text-sky-300' },
                ]}
            >
                <div className="flex flex-wrap gap-2">
                    {branchCards.length >= 2 && (
                        <Button variant="accent" onClick={() => openQuickTransfer()}>
                            ⇄ {t('Transfer Stock Between Branches')}
                        </Button>
                    )}
                    {isOwner && (
                        <Button variant="secondary" onClick={() => openBranchModal(null)}>
                            + {t('Add New Branch')}
                        </Button>
                    )}
                </div>
            </TechHero>

            {branchCards.length < 2 && (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950">
                    <span>
                        💡 {t('You currently have 1 branch. Add a second branch (e.g. Kandy / Negombo / Outlet 2) to enable Inter-Branch Stock Transfers and side-by-side comparison!')}
                    </span>
                    {isOwner && (
                        <Button size="sm" variant="primary" onClick={() => openBranchModal(null)}>
                            + {t('Add 2nd Branch Now')}
                        </Button>
                    )}
                </div>
            )}

            {/* Tab Bar */}
            <div className="mb-4 flex flex-wrap gap-1.5">
                {[
                    { key: 'overview', label: `🏢 ${t('Connected Branches')} (${branchCards.length})` },
                    { key: 'matrix', label: `📦 ${t('Cross-Branch Live Stock')} (${stockMatrix.length})` },
                    { key: 'transfers', label: `⇄ ${t('Inter-Branch Transfers')} (${transfers.length})` },
                ].map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key)}
                        className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                            activeTab === tab.key ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft hover:border-brand-400'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* TAB 1: BRANCH CARDS */}
            {activeTab === 'overview' && (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {branchCards.map((b) => (
                        <Card key={b.id} className={b.is_current ? 'ring-2 ring-brand-500' : ''}>
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-xs font-black text-amber-300">
                                            {b.code}
                                        </span>
                                        <h3 className="text-base font-extrabold text-ink">{b.name}</h3>
                                    </div>
                                    <div className="mt-1 text-xs text-ink-soft">
                                        {b.address || t('No address set')} {b.phone ? `· 📞 ${b.phone}` : ''}
                                    </div>
                                </div>
                                {b.is_current ? (
                                    <Badge tone="brand">{t('Active Counter')}</Badge>
                                ) : (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => router.post('/branch', { branch_id: b.id })}
                                    >
                                        {t('Switch Here')}
                                    </Button>
                                )}
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-paper/70 p-3 text-xs">
                                <div>
                                    <div className="text-[10.5px] font-bold uppercase text-ink-soft">{t('Today Sales')}</div>
                                    <div className="tabular text-sm font-black text-emerald-700">{money(b.today_revenue, currency)}</div>
                                    <div className="text-[10.5px] text-ink-soft">{b.today_bills} {t('bills')}</div>
                                </div>
                                <div>
                                    <div className="text-[10.5px] font-bold uppercase text-ink-soft">{t('30-Day Sales')}</div>
                                    <div className="tabular text-sm font-black text-ink">{money(b.month_revenue, currency)}</div>
                                </div>
                                <div>
                                    <div className="text-[10.5px] font-bold uppercase text-ink-soft">{t('Stock Cost Value')}</div>
                                    <div className="tabular text-sm font-bold text-ink">{money(b.stock_value, currency)}</div>
                                </div>
                                <div>
                                    <div className="text-[10.5px] font-bold uppercase text-ink-soft">{t('Ops Status')}</div>
                                    <div className="text-[11px] font-semibold text-ink">
                                        {b.open_shifts} {t('open shifts')} · {b.staff_count} {t('staff')}
                                    </div>
                                    {b.low_stock_count > 0 && (
                                        <div className="text-[10.5px] font-bold text-rose-600">{b.low_stock_count} {t('low stock')}</div>
                                    )}
                                </div>
                            </div>

                            <div className="mt-3 flex flex-wrap justify-between gap-2">
                                {branchCards.length >= 2 && (
                                    <Button size="sm" variant="secondary" onClick={() => openQuickTransfer('', b.id)}>
                                        ⇄ {t('Send Stock From Here')}
                                    </Button>
                                )}
                                {isOwner && (
                                    <Button size="sm" variant="ghost" onClick={() => openBranchModal(b)}>
                                        ✏️ {t('Edit Branch')}
                                    </Button>
                                )}
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            {/* TAB 2: CROSS-BRANCH STOCK MATRIX */}
            {activeTab === 'matrix' && (
                <Card padded={false} className="overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
                        <div className="text-sm font-extrabold text-ink">{t('Live Stock Across All Connected Branches')}</div>
                        <Input
                            value={stockSearch}
                            onChange={(e) => setStockSearch(e.target.value)}
                            placeholder={t('Search product, SKU, barcode...')}
                            className="h-9 w-72"
                        />
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">{t('Product')}</th>
                                    {branchCards.map((b) => (
                                        <th key={b.id} className="px-4 py-3 text-right">
                                            {b.code} · {b.name}
                                        </th>
                                    ))}
                                    <th className="px-4 py-3 text-right">{t('Network Total')}</th>
                                    <th className="px-4 py-3 text-right">{t('Action')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {filteredMatrix.map((p) => (
                                    <tr key={p.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-2.5">
                                            <div className="font-bold text-ink">{p.name}</div>
                                            <div className="text-[10.5px] text-ink-soft">
                                                {p.sku || '—'} · {money(p.sell_price, currency)}
                                            </div>
                                        </td>
                                        {branchCards.map((b) => {
                                            const qty = Number(p.branches_stock?.[b.id] ?? 0);
                                            const low = qty <= p.reorder_level;
                                            return (
                                                <td key={b.id} className={`tabular px-4 py-2.5 text-right font-bold ${low ? 'text-rose-600' : 'text-ink'}`}>
                                                    {num(qty, 2)} {p.unit}
                                                </td>
                                            );
                                        })}
                                        <td className="tabular px-4 py-2.5 text-right font-black text-brand-700">
                                            {num(p.total_stock, 2)} {p.unit}
                                        </td>
                                        <td className="px-4 py-2.5 text-right">
                                            {branchCards.length >= 2 && (
                                                <Button size="sm" variant="secondary" onClick={() => openQuickTransfer(p.id)}>
                                                    ⇄ {t('Transfer')}
                                                </Button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* TAB 3: INTER-BRANCH TRANSFERS */}
            {activeTab === 'transfers' && (
                <Card padded={false} className="overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">{t('Transfer #')}</th>
                                    <th className="px-4 py-3">{t('Route (From → To)')}</th>
                                    <th className="px-4 py-3">{t('Items')}</th>
                                    <th className="px-4 py-3 text-right">{t('Cost Value')}</th>
                                    <th className="px-4 py-3">{t('Status')}</th>
                                    <th className="px-4 py-3 text-right">{t('Action')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {transfers.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-10 text-center text-ink-soft">
                                            {t('No inter-branch stock transfers yet.')}
                                        </td>
                                    </tr>
                                ) : (
                                    transfers.map((trf) => (
                                        <tr key={trf.id} className="hover:bg-paper/40">
                                            <td className="px-4 py-3">
                                                <div className="font-mono font-extrabold text-ink">{trf.transfer_no}</div>
                                                <div className="text-[10.5px] text-ink-soft">{trf.dispatched_at}</div>
                                            </td>
                                            <td className="px-4 py-3 font-bold text-ink">
                                                {trf.from_branch} <span className="text-brand-600">→</span> {trf.to_branch}
                                                {trf.notes && <div className="text-[10.5px] font-normal text-ink-soft">{trf.notes}</div>}
                                            </td>
                                            <td className="px-4 py-3">
                                                {trf.items.map((it) => (
                                                    <div key={it.id}>
                                                        <strong>{it.product_name}</strong> × {num(it.quantity, 2)} {it.unit}
                                                        {it.serials?.length > 0 && (
                                                            <span className="ml-1 font-mono text-[10px] text-ink-soft">
                                                                [{it.serials.join(', ')}]
                                                            </span>
                                                        )}
                                                    </div>
                                                ))}
                                            </td>
                                            <td className="tabular px-4 py-3 text-right font-bold">{money(trf.total_cost, currency)}</td>
                                            <td className="px-4 py-3">
                                                <Badge tone={trf.status === 'received' ? 'brand' : trf.status === 'cancelled' ? 'danger' : 'warn'}>
                                                    {trf.status}
                                                </Badge>
                                                {trf.received_at && <div className="mt-0.5 text-[10px] text-ink-soft">{trf.received_at}</div>}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                {trf.status === 'in_transit' && (
                                                    <div className="flex justify-end gap-1.5">
                                                        <Button
                                                            size="sm"
                                                            variant="primary"
                                                            onClick={() => router.post(`/inventory/transfers/${trf.id}/receive`, {}, { preserveScroll: true })}
                                                        >
                                                            ✓ {t('Confirm Receive')}
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="danger"
                                                            onClick={() => router.post(`/inventory/transfers/${trf.id}/cancel`, {}, { preserveScroll: true })}
                                                        >
                                                            {t('Cancel')}
                                                        </Button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* ADD / EDIT BRANCH MODAL */}
            <Modal
                open={Boolean(branchModal)}
                onClose={() => setBranchModal(null)}
                title={branchModal === 'new' ? t('Add Connected Branch') : `${t('Edit Branch')}: ${branchModal?.name ?? ''}`}
            >
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (branchModal === 'new') {
                            branchForm.post('/settings/branches', {
                                preserveScroll: true,
                                onSuccess: () => setBranchModal(null),
                            });
                        } else {
                            branchForm.put(`/branches/${branchModal.id}`, {
                                preserveScroll: true,
                                onSuccess: () => setBranchModal(null),
                            });
                        }
                    }}
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Branch Name')} error={branchForm.errors.name}>
                            <Input value={branchForm.data.name} onChange={(e) => branchForm.setData('name', e.target.value)} placeholder="e.g. Kandy Branch" required />
                        </Field>
                        <Field label={t('Short Code (Invoice Prefix)')} error={branchForm.errors.code}>
                            <Input value={branchForm.data.code} onChange={(e) => branchForm.setData('code', e.target.value)} placeholder="KDY" required />
                        </Field>
                    </div>
                    <Field label={t('Phone')} error={branchForm.errors.phone}>
                        <Input value={branchForm.data.phone} onChange={(e) => branchForm.setData('phone', e.target.value)} placeholder="081 222 3344" />
                    </Field>
                    <Field label={t('Address')} error={branchForm.errors.address}>
                        <Input value={branchForm.data.address} onChange={(e) => branchForm.setData('address', e.target.value)} placeholder="No. 15, Peradeniya Rd, Kandy" />
                    </Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="secondary" onClick={() => setBranchModal(null)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={branchForm.processing}>{t('Save Branch')}</Button>
                    </div>
                </form>
            </Modal>

            {/* TRANSFER STOCK MODAL */}
            <Modal open={transferModal} onClose={() => setTransferModal(false)} title={t('Transfer Stock Between Branches')}>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        transferForm.post('/inventory/transfers', {
                            preserveScroll: true,
                            onSuccess: () => {
                                setTransferModal(false);
                                setActiveTab('transfers');
                            },
                        });
                    }}
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('From Source Branch')} error={transferForm.errors.from_branch_id}>
                            <Select
                                value={transferForm.data.from_branch_id}
                                onChange={(e) => transferForm.setData('from_branch_id', e.target.value)}
                            >
                                {branchCards.map((b) => (
                                    <option key={b.id} value={b.id}>{b.code} · {b.name}</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('To Destination Branch')} error={transferForm.errors.to_branch_id}>
                            <Select
                                value={transferForm.data.to_branch_id}
                                onChange={(e) => transferForm.setData('to_branch_id', e.target.value)}
                            >
                                {branchCards.map((b) => (
                                    <option key={b.id} value={b.id}>{b.code} · {b.name}</option>
                                ))}
                            </Select>
                        </Field>
                    </div>

                    {transferForm.errors.items && (
                        <div className="rounded-xl bg-danger-50 p-2.5 text-xs font-semibold text-danger-600">
                            {transferForm.errors.items}
                        </div>
                    )}

                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-ink">{t('Products to Transfer')}</span>
                            <Button type="button" size="sm" variant="secondary" onClick={addTransferRow}>+ {t('Add Item')}</Button>
                        </div>

                        {transferForm.data.items.map((row, idx) => {
                            const prod = stockMatrix.find((p) => Number(p.id) === Number(row.product_id));
                            const avail = prod ? Number(prod.branches_stock?.[transferForm.data.from_branch_id] ?? 0) : 0;
                            const availSerials = prod?.type === 'serial'
                                ? (prod.branches_serials?.[transferForm.data.from_branch_id] ?? [])
                                : [];

                            return (
                                <div key={idx} className="rounded-xl border border-line bg-paper/50 p-3">
                                    <div className="grid gap-2 sm:grid-cols-12">
                                        <div className="sm:col-span-8">
                                            <Select
                                                value={row.product_id}
                                                onChange={(e) => updateTransferRow(idx, { product_id: e.target.value, serials: [] })}
                                            >
                                                <option value="">— {t('Select Product')} —</option>
                                                {stockMatrix.map((p) => (
                                                    <option key={p.id} value={p.id}>
                                                        {p.name} ({t('Avail')}: {num(p.branches_stock?.[transferForm.data.from_branch_id] ?? 0, 2)})
                                                    </option>
                                                ))}
                                            </Select>
                                        </div>
                                        <div className="sm:col-span-3">
                                            <Input
                                                type="number"
                                                step="any"
                                                min="0.001"
                                                disabled={prod?.type === 'serial'}
                                                value={prod?.type === 'serial' ? row.serials.length : row.quantity}
                                                onChange={(e) => updateTransferRow(idx, { quantity: e.target.value })}
                                                placeholder={t('Qty')}
                                            />
                                        </div>
                                        <div className="flex items-center justify-end sm:col-span-1">
                                            {transferForm.data.items.length > 1 && (
                                                <button type="button" onClick={() => removeTransferRow(idx)} className="text-xs font-bold text-danger-600">✕</button>
                                            )}
                                        </div>
                                    </div>
                                    {prod && (
                                        <div className="mt-1 text-[11px] text-ink-soft">
                                            {t('Available at source')}: <strong>{num(avail, 2)} {prod.unit}</strong>
                                        </div>
                                    )}
                                    {prod?.type === 'serial' && (
                                        <div className="mt-2 flex flex-wrap gap-1">
                                            {availSerials.length === 0 ? (
                                                <span className="text-[11px] text-danger-600">{t('No serials in stock at source branch.')}</span>
                                            ) : (
                                                availSerials.map((sn) => {
                                                    const picked = row.serials.includes(sn);
                                                    return (
                                                        <button
                                                            key={sn}
                                                            type="button"
                                                            onClick={() => {
                                                                const next = picked ? row.serials.filter((s) => s !== sn) : [...row.serials, sn];
                                                                updateTransferRow(idx, { serials: next, quantity: Math.max(1, next.length) });
                                                            }}
                                                            className={`rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                                                                picked ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink'
                                                            }`}
                                                        >
                                                            {sn}
                                                        </button>
                                                    );
                                                })
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    <Field label={t('Transfer Notes (Vehicle / Driver / Reason)')}>
                        <Input
                            value={transferForm.data.notes}
                            onChange={(e) => transferForm.setData('notes', e.target.value)}
                            placeholder="e.g. Sent via Kandy shuttle van"
                        />
                    </Field>

                    <Checkbox
                        label={t('Receive immediately into destination branch (skip In-Transit confirmation)')}
                        checked={transferForm.data.instant_receive}
                        onChange={(e) => transferForm.setData('instant_receive', e.target.checked)}
                    />

                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={() => setTransferModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={transferForm.processing}>
                            {transferForm.processing ? t('Processing…') : `⇄ ${t('Dispatch Transfer')}`}
                        </Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
