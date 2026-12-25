import { Head, router } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, Input, Modal, Select, TechHero } from '../../Components/ui';
import { money } from '../../lib/util';

export default function InvoiceStudioAdmin({ orders = [], subscriptions = [], plans = [], stats = {} }) {
    const [tab, setTab] = useState(orders.some((o) => o.status === 'pending') ? 'orders' : 'users');
    const [search, setSearch] = useState('');
    const [slipPreview, setSlipPreview] = useState(null);
    const [rejectOrder, setRejectOrder] = useState(null);
    const [rejectNote, setRejectNote] = useState('');

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        return subscriptions.filter((sub) => {
            if (!q) return true;
            return (
                (sub.user_name || '').toLowerCase().includes(q) ||
                (sub.user_email || '').toLowerCase().includes(q) ||
                (sub.business_name || '').toLowerCase().includes(q) ||
                (sub.phone || '').toLowerCase().includes(q)
            );
        });
    }, [subscriptions, search]);

    const updateSub = (id, payload) => {
        router.put(`/admin/invoice-studio/subscriptions/${id}`, payload, { preserveScroll: true });
    };

    const approveOrder = (orderId) => {
        router.post(`/admin/invoice-studio/orders/${orderId}/approve`, {}, { preserveScroll: true });
    };

    const submitReject = (e) => {
        e.preventDefault();
        if (!rejectOrder) return;
        router.post(
            `/admin/invoice-studio/orders/${rejectOrder.id}/reject`,
            { admin_note: rejectNote },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRejectOrder(null);
                    setRejectNote('');
                },
            },
        );
    };

    return (
        <>
            <Head title="Super-Admin · Invoice Studio Control" />

            <TechHero
                eyebrow="SAAS PLATFORM CONTROL"
                title="ALTRIX Invoice Studio — Plans, Slips & Users"
                subtitle="Approve bank transfer slips in 1 click, grant 30-day plans (Rs. 500 / 1,000 / 2,500), add bonus invoice credits, and manage standalone users."
                accent="emerald"
                stats={[
                    { label: 'Studio Users', value: stats.total_studio_users ?? 0 },
                    { label: 'Active Paid Plans', value: stats.active_paid_users ?? 0, tone: 'text-emerald-300' },
                    { label: 'Pending Slips', value: stats.pending_orders ?? 0, tone: 'text-amber-300' },
                    { label: 'Approved Revenue', value: money(stats.approved_revenue_lkr ?? 0, 'LKR'), tone: 'text-emerald-300' },
                ]}
            >
                <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" href="/admin/shops">
                        🏪 POS Shops Admin
                    </Button>
                    <Button variant="accent" href="/invoice-studio">
                        ✨ Open Invoice Studio
                    </Button>
                </div>
            </TechHero>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-1.5">
                    <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                            tab === 'orders' ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'
                        }`}
                    >
                        💳 Payment Slips ({orders.length})
                        {stats.pending_orders > 0 && (
                            <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                                {stats.pending_orders}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('users')}
                        className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                            tab === 'users' ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'
                        }`}
                    >
                        👥 Subscribers & Quotas ({subscriptions.length})
                    </button>
                </div>
                {tab === 'users' && (
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search user, studio, email, phone..."
                        className="h-9 w-72"
                    />
                )}
            </div>

            {tab === 'orders' ? (
                <Card padded={false} className="overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">Order / User</th>
                                    <th className="px-4 py-3">Plan & Amount</th>
                                    <th className="px-4 py-3">Reference / Slip</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Admin Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {orders.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-10 text-center text-ink-soft">
                                            No payment slip orders submitted yet.
                                        </td>
                                    </tr>
                                ) : orders.map((order) => (
                                    <tr key={order.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-ink">#{order.id} · {order.business_name || order.user_name}</div>
                                            <div className="text-ink-soft">{order.user_email} {order.phone ? `· ${order.phone}` : ''}</div>
                                            <div className="text-[10.5px] text-ink-soft">{order.created_at}</div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-extrabold text-ink">{order.plan_name}</div>
                                            <div className="tabular font-bold text-brand-700">{money(order.amount_lkr, 'LKR')}</div>
                                            <div className="text-ink-soft">{order.invoice_limit} invoices / {order.duration_days}d</div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-mono">{order.reference_no || 'No Ref'}</div>
                                            {order.note && <div className="text-ink-soft">{order.note}</div>}
                                            {order.slip_path && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSlipPreview(order.slip_path)}
                                                    className="mt-1 inline-flex items-center gap-1 rounded bg-paper px-2 py-0.5 font-bold text-brand-700 ring-1 ring-line hover:bg-brand-50"
                                                >
                                                    🖼 View Slip
                                                </button>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Badge tone={order.status === 'approved' ? 'brand' : order.status === 'rejected' ? 'danger' : 'warn'}>
                                                {order.status}
                                            </Badge>
                                            {order.admin_note && <div className="mt-1 text-[10.5px] text-ink-soft">{order.admin_note}</div>}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            {order.status === 'pending' ? (
                                                <div className="flex justify-end gap-1.5">
                                                    <Button size="sm" variant="primary" onClick={() => approveOrder(order.id)}>
                                                        ✓ Approve (+{order.duration_days}d)
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="danger"
                                                        onClick={() => {
                                                            setRejectOrder(order);
                                                            setRejectNote('');
                                                        }}
                                                    >
                                                        Reject
                                                    </Button>
                                                </div>
                                            ) : (
                                                <span className="text-[11px] text-ink-soft">
                                                    By {order.reviewer_name || 'Admin'}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            ) : (
                <Card padded={false} className="overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">User / Studio</th>
                                    <th className="px-4 py-3">Plan & Status</th>
                                    <th className="px-4 py-3">Quota Used</th>
                                    <th className="px-4 py-3">Expires</th>
                                    <th className="px-4 py-3 text-right">Quick Controls</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {filteredUsers.map((sub) => (
                                    <tr key={sub.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-ink">{sub.business_name || sub.user_name}</div>
                                            <div className="text-ink-soft">{sub.user_email} {sub.phone ? `· ${sub.phone}` : ''}</div>
                                            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] capitalize text-ink-soft">
                                                <span>{sub.profession}</span>
                                                {sub.has_shop && (
                                                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-bold text-indigo-700">
                                                        POS: {sub.shop_name}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-1.5">
                                                <Select
                                                    value={sub.plan_code}
                                                    onChange={(e) => updateSub(sub.id, { plan_code: e.target.value })}
                                                    className="h-8 w-36 text-xs"
                                                >
                                                    {plans.map((p) => (
                                                        <option key={p.code} value={p.code}>{p.name}</option>
                                                    ))}
                                                </Select>
                                                <Badge tone={sub.status === 'active' ? 'brand' : sub.status === 'expired' ? 'warn' : 'danger'}>
                                                    {sub.status}
                                                </Badge>
                                            </div>
                                        </td>
                                        <td className="tabular px-4 py-3">
                                            <div className="font-bold text-ink">
                                                {sub.invoices_used} / {sub.invoice_limit}
                                            </div>
                                            <div className="text-[10.5px] text-ink-soft">
                                                {sub.remaining} left · Lifetime: {sub.lifetime_invoices_issued}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-ink">{sub.expires_at || 'No expiry'}</div>
                                            {sub.days_left !== null && (
                                                <div className={sub.days_left < 0 ? 'font-bold text-danger-600' : 'text-ink-soft'}>
                                                    {sub.days_left < 0 ? `Expired ${Math.abs(sub.days_left)}d` : `${sub.days_left}d left`}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex flex-wrap justify-end gap-1">
                                                <Button size="sm" variant="primary" onClick={() => updateSub(sub.id, { extend_days: 30 })}>
                                                    +30d
                                                </Button>
                                                <Button size="sm" variant="secondary" onClick={() => updateSub(sub.id, { add_invoices: 50 })}>
                                                    +50 inv
                                                </Button>
                                                <Button size="sm" variant="secondary" onClick={() => updateSub(sub.id, { reset_used: true })}>
                                                    Reset Used
                                                </Button>
                                                {sub.raw_status === 'suspended' ? (
                                                    <Button size="sm" variant="accent" onClick={() => updateSub(sub.id, { status: 'active' })}>
                                                        Activate
                                                    </Button>
                                                ) : (
                                                    <Button size="sm" variant="danger" onClick={() => updateSub(sub.id, { status: 'suspended' })}>
                                                        Suspend
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            <Modal open={Boolean(slipPreview)} onClose={() => setSlipPreview(null)} title="Payment Slip Preview">
                {slipPreview && (
                    <div className="space-y-3 text-center">
                        <img src={slipPreview} alt="Payment Slip" className="mx-auto max-h-[500px] rounded-xl border border-line object-contain" />
                        <a href={slipPreview} target="_blank" rel="noreferrer" className="inline-block text-xs font-bold text-brand-700 hover:underline">
                            Open Full Image ↗
                        </a>
                    </div>
                )}
            </Modal>

            <Modal open={Boolean(rejectOrder)} onClose={() => setRejectOrder(null)} title={`Reject Order #${rejectOrder?.id ?? ''}`}>
                <form className="space-y-4" onSubmit={submitReject}>
                    <Input
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="Reason (e.g. Slip amount mismatch or unclear image)"
                    />
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={() => setRejectOrder(null)}>Cancel</Button>
                        <Button type="submit" variant="danger">Confirm Reject</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
