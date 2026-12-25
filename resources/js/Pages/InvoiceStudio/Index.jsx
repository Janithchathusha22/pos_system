import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Input } from '../../Components/ui';
import InvoiceStudioLayout from '../../Layouts/InvoiceStudioLayout';
import { money } from '../../lib/util';

export default function Index({ profile, quota, invoices = [], filters = {}, stats = {}, professions = [] }) {
    const [search, setSearch] = useState(filters.q || '');

    const applyFilter = (nextStatus, nextQ = search) => {
        router.get('/invoice-studio', { status: nextStatus, q: nextQ }, { preserveState: true, replace: true });
    };

    const pctUsed = quota?.is_unlimited
        ? 100
        : quota?.invoice_limit > 0
            ? Math.min(100, Math.round((quota.invoices_used / quota.invoice_limit) * 100))
            : 100;

    const statusTone = (status) => {
        if (status === 'paid') return 'brand';
        if (status === 'partial') return 'warn';
        if (status === 'cancelled') return 'danger';
        return 'muted';
    };

    return (
        <>
            <Head title="Invoice Studio Dashboard" />

            {/* Hero Quota Banner */}
            <div className="mb-6 rounded-3xl bg-gradient-to-r from-[#041d3d] via-[#062852] to-[#0f6a5c] p-6 text-white shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-5">
                    <div>
                        <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
                            {profile?.business_name || 'Your Invoice Studio'}
                        </div>
                        <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
                            {quota?.is_unlimited
                                ? 'Unlimited Custom Invoices Active'
                                : `${quota?.remaining ?? 0} of ${quota?.invoice_limit ?? 3} Invoices Remaining`}
                        </h1>
                        <p className="mt-1 text-xs text-blue-100/85">
                            Plan: <strong>{quota?.plan_name}</strong>
                            {quota?.expires_at && ` · Valid until ${quota.expires_at} (${quota.days_left >= 0 ? `${quota.days_left} days left` : 'Expired'})`}
                            {!quota?.is_unlimited && !quota?.expires_at && ' · Free Starter Pack'}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <Button variant="accent" href="/invoice-studio/create">
                            ✨ + Create New Invoice
                        </Button>
                        <Button variant="secondary" href="/invoice-studio/branding">
                            🎨 Customize Theme
                        </Button>
                        {!quota?.is_unlimited && (
                            <Button variant="secondary" href="/invoice-studio/plans">
                                💳 Upgrade / Renew
                            </Button>
                        )}
                    </div>
                </div>

                {!quota?.is_unlimited && (
                    <div className="mt-5 max-w-md">
                        <div className="mb-1 flex justify-between text-[11px] font-semibold text-blue-100">
                            <span>Used: {quota?.invoices_used ?? 0}</span>
                            <span>Limit: {quota?.invoice_limit ?? 3}</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                                className={`h-full rounded-full transition-all ${pctUsed >= 100 ? 'bg-rose-400' : pctUsed >= 75 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                                style={{ width: `${pctUsed}%` }}
                            />
                        </div>
                        {quota?.reason && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-100 ring-1 ring-rose-300/30">
                                <span>⚠️ {quota.reason}</span>
                                <Link href="/invoice-studio/plans" className="underline hover:text-white">
                                    View Plans →
                                </Link>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Stats Row */}
            <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="p-4" padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">Issued Invoices</div>
                        <div className="tabular mt-1 text-2xl font-black text-ink">{stats.total_issued ?? 0}</div>
                        <div className="text-[11px] text-ink-soft">{stats.draft_count ?? 0} drafts saved</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">Total Billed</div>
                        <div className="tabular mt-1 text-2xl font-black text-ink">{money(stats.total_billed ?? 0, profile?.currency || 'LKR')}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">Collected / Advance</div>
                        <div className="tabular mt-1 text-2xl font-black text-emerald-700">{money(stats.total_collected ?? 0, profile?.currency || 'LKR')}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">Balance Due</div>
                        <div className="tabular mt-1 text-2xl font-black text-rose-600">{money(stats.total_balance ?? 0, profile?.currency || 'LKR')}</div>
                    </div>
                </Card>
            </div>

            {/* Profession Quick-Start Pills */}
            <div className="mb-5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-ink-soft">Quick Start Preset:</span>
                {professions.map((prof) => (
                    <Link
                        key={prof.key}
                        href={`/invoice-studio/create?preset=${prof.key}`}
                        className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-ink shadow-2xs transition hover:border-brand-500 hover:bg-brand-50"
                    >
                        <span>{prof.icon}</span>
                        <span>{prof.label}</span>
                    </Link>
                ))}
            </div>

            {/* Filters & Search */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                    {['all', 'draft', 'issued', 'partial', 'paid'].map((st) => (
                        <button
                            key={st}
                            type="button"
                            onClick={() => applyFilter(st)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                                (filters.status || 'all') === st
                                    ? 'bg-slate-900 text-white'
                                    : 'border border-line bg-white text-ink-soft hover:border-brand-400'
                            }`}
                        >
                            {st}
                        </button>
                    ))}
                </div>
                <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        applyFilter(filters.status || 'all', search);
                    }}
                >
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search invoice #, client, phone..."
                        className="h-9 w-64"
                    />
                    <Button type="submit" size="sm" variant="secondary">Search</Button>
                </form>
            </div>

            {/* Invoices Table */}
            <Card padded={false} className="overflow-hidden">
                {invoices.length === 0 ? (
                    <div className="p-12 text-center">
                        <div className="text-4xl">🧾</div>
                        <div className="mt-2 text-base font-extrabold text-ink">No invoices yet</div>
                        <p className="mt-1 text-xs text-ink-soft">
                            Create your first customized invoice with your own colors, logo, cover banner &amp; signature.
                        </p>
                        <Button className="mt-4" href="/invoice-studio/create">
                            ✨ Create Your First Invoice
                        </Button>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">Invoice</th>
                                    <th className="px-4 py-3">Client</th>
                                    <th className="px-4 py-3">Date</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Total / Balance</th>
                                    <th className="px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {invoices.map((inv) => (
                                    <tr key={inv.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                <span className="size-3 rounded-full" style={{ backgroundColor: inv.primary_color }} />
                                                <Link href={`/invoice-studio/invoices/${inv.id}`} className="font-mono text-xs font-extrabold text-ink hover:text-brand-700">
                                                    {inv.invoice_no}
                                                </Link>
                                            </div>
                                            <div className="mt-0.5 text-[10.5px] capitalize text-ink-soft">
                                                {inv.template} · {inv.items_count} items
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="text-xs font-bold text-ink">{inv.client_name}</div>
                                            {inv.client_phone && <div className="text-[11px] text-ink-soft">{inv.client_phone}</div>}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-ink-soft">
                                            <div>{inv.issue_date}</div>
                                            {inv.event_date && <div className="text-[10.5px] font-semibold text-indigo-700">Event: {inv.event_date}</div>}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                                        </td>
                                        <td className="tabular px-4 py-3 text-right text-xs">
                                            <div className="font-extrabold text-ink">{money(inv.total, inv.currency)}</div>
                                            {inv.balance_due > 0 && inv.status !== 'draft' && (
                                                <div className="text-[11px] font-semibold text-rose-600">Due: {money(inv.balance_due, inv.currency)}</div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex justify-end gap-1.5">
                                                <Button size="sm" variant="secondary" href={`/invoice-studio/invoices/${inv.id}`}>View</Button>
                                                <Button size="sm" variant="ghost" href={`/invoice-studio/invoices/${inv.id}/edit`}>Edit</Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => {
                                                        if (confirm(`Delete invoice ${inv.invoice_no}? (Note: deleting an issued invoice does not restore quota credits.)`)) {
                                                            router.delete(`/invoice-studio/invoices/${inv.id}`);
                                                        }
                                                    }}
                                                >
                                                    🗑
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </>
    );
}

Index.layout = (page) => <InvoiceStudioLayout>{page}</InvoiceStudioLayout>;
