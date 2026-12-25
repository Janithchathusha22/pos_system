import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Checkbox, Field, Input, Modal, PageHeader, Select } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

export default function Cheques({ cheques = [], filters = {}, stats = {}, customers = [], suppliers = [] }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency || 'LKR';

    const [createModal, setCreateModal] = useState(false);
    const [bounceModal, setBounceModal] = useState(null);
    const [bounceReason, setBounceReason] = useState('');

    const form = useForm({
        direction: 'received',
        cheque_no: '',
        bank_name: '',
        bank_branch: '',
        cheque_date: new Date().toISOString().slice(0, 10),
        amount: '',
        customer_id: '',
        supplier_id: '',
        apply_to_balance: true,
        notes: '',
    });

    const applyFilter = (patch) => {
        router.get('/finance/cheques', { ...filters, ...patch }, { preserveState: true, replace: true });
    };

    const setStatus = (id, status, reason = null) => {
        router.patch(
            `/finance/cheques/${id}/status`,
            { status, bounced_reason: reason },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setBounceModal(null);
                    setBounceReason('');
                },
            },
        );
    };

    const toneFor = (st) => {
        if (st === 'realized') return 'brand';
        if (st === 'deposited') return 'neutral';
        if (st === 'bounced') return 'danger';
        if (st === 'cancelled') return 'muted';
        return 'warn';
    };

    return (
        <>
            <Head title={t('Cheques & Post-Dated Cheques (PDC)')} />
            <PageHeader
                title={t('Cheques & Post-Dated Cheques (PDC)')}
                subtitle={t('Track customer cheques received, supplier cheques issued, banking maturity dates, clearances & dishonored bounces.')}
                actions={
                    <Button variant="primary" onClick={() => setCreateModal(true)}>
                        + {t('Record Cheque')}
                    </Button>
                }
            />

            {/* KPI Cards */}
            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Pending Customer Cheques')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-emerald-700">{money(stats.pending_received ?? 0, currency)}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Pending Vendor Cheques')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-amber-700">{money(stats.pending_issued ?? 0, currency)}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Maturing Within 7 Days')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-ink">{money(stats.due_within_7d ?? 0, currency)}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Dishonored / Bounced')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-danger-600">{money(stats.bounced_total ?? 0, currency)}</div>
                    </div>
                </Card>
            </div>

            {/* Filters */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                    {[
                        { key: 'all', label: t('All Cheques') },
                        { key: 'received', label: `⬇ ${t('Customer Received')}` },
                        { key: 'issued', label: `⬆ ${t('Supplier Issued')}` },
                    ].map((d) => (
                        <button
                            key={d.key}
                            type="button"
                            onClick={() => applyFilter({ direction: d.key })}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                                (filters.direction || 'all') === d.key ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'
                            }`}
                        >
                            {d.label}
                        </button>
                    ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {[
                        { key: 'all', label: t('Any Date') },
                        { key: 'today', label: t('Due Today') },
                        { key: 'week', label: t('Next 7 Days') },
                        { key: 'overdue', label: t('Overdue Deposit') },
                    ].map((d) => (
                        <button
                            key={d.key}
                            type="button"
                            onClick={() => applyFilter({ due: d.key })}
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                (filters.due || 'all') === d.key ? 'bg-brand-600 text-white' : 'border border-line bg-white text-ink-soft'
                            }`}
                        >
                            {d.label}
                        </button>
                    ))}
                </div>
            </div>

            <Card padded={false} className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                            <tr>
                                <th className="px-4 py-3">{t('Cheque # & Bank')}</th>
                                <th className="px-4 py-3">{t('Type / Party')}</th>
                                <th className="px-4 py-3">{t('Banking Date')}</th>
                                <th className="px-4 py-3 text-right">{t('Amount')}</th>
                                <th className="px-4 py-3">{t('Status')}</th>
                                <th className="px-4 py-3 text-right">{t('Actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {cheques.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-4 py-10 text-center text-ink-soft">
                                        {t('No cheques found in this view.')}
                                    </td>
                                </tr>
                            ) : (
                                cheques.map((c) => (
                                    <tr key={c.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <div className="font-mono text-xs font-extrabold text-ink">#{c.cheque_no}</div>
                                            <div className="text-[11px] text-ink-soft">
                                                {c.bank_name} {c.bank_branch ? `· ${c.bank_branch}` : ''}
                                            </div>
                                            {c.invoice_no && <div className="font-mono text-[10px] text-brand-700">Sale: {c.invoice_no}</div>}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${c.direction === 'received' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                                                {c.direction}
                                            </span>
                                            <span className="font-bold text-ink">{c.party_name}</span>
                                            {c.notes && <div className="mt-0.5 text-[10.5px] text-ink-soft">{c.notes}</div>}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-ink">{c.cheque_date}</div>
                                            {['pending', 'deposited'].includes(c.status) && (
                                                <div className={`text-[10.5px] font-bold ${c.days_to_maturity <= 0 ? 'text-amber-700' : 'text-ink-soft'}`}>
                                                    {c.days_to_maturity === 0
                                                        ? t('Matures Today!')
                                                        : c.days_to_maturity < 0
                                                            ? `${Math.abs(c.days_to_maturity)}d ${t('past date')}`
                                                            : `${c.days_to_maturity}d ${t('to date')}`}
                                                </div>
                                            )}
                                        </td>
                                        <td className="tabular px-4 py-3 text-right font-extrabold text-ink">{money(c.amount, currency)}</td>
                                        <td className="px-4 py-3">
                                            <Badge tone={toneFor(c.status)}>{c.status}</Badge>
                                            {c.bounced_reason && <div className="mt-0.5 text-[10px] text-danger-600">{c.bounced_reason}</div>}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex flex-wrap justify-end gap-1">
                                                {c.status === 'pending' && (
                                                    <Button size="sm" variant="secondary" onClick={() => setStatus(c.id, 'deposited')}>
                                                        {t('Deposit')}
                                                    </Button>
                                                )}
                                                {['pending', 'deposited'].includes(c.status) && (
                                                    <>
                                                        <Button size="sm" variant="primary" onClick={() => setStatus(c.id, 'realized')}>
                                                            ✓ {t('Realize')}
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="danger"
                                                            onClick={() => {
                                                                setBounceModal(c);
                                                                setBounceReason('');
                                                            }}
                                                        >
                                                            {t('Bounce')}
                                                        </Button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* RECORD CHEQUE MODAL */}
            <Modal open={createModal} onClose={() => setCreateModal(false)} title={t('Record Post-Dated Cheque (PDC)')}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/finance/cheques', {
                            preserveScroll: true,
                            onSuccess: () => {
                                setCreateModal(false);
                                form.reset('cheque_no', 'bank_name', 'bank_branch', 'amount', 'notes');
                            },
                        });
                    }}
                >
                    <div className="grid grid-cols-2 gap-2">
                        {[
                            { key: 'received', label: `⬇ ${t('Customer Cheque (Received)')}` },
                            { key: 'issued', label: `⬆ ${t('Supplier Cheque (Issued)')}` },
                        ].map((opt) => (
                            <button
                                key={opt.key}
                                type="button"
                                onClick={() => form.setData('direction', opt.key)}
                                className={`rounded-xl border p-2.5 text-xs font-bold ${
                                    form.data.direction === opt.key ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-soft'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    {form.data.direction === 'received' ? (
                        <Field label={t('Customer (optional)')} error={form.errors.customer_id}>
                            <Select value={form.data.customer_id} onChange={(e) => form.setData('customer_id', e.target.value)}>
                                <option value="">— {t('Walk-in / General')} —</option>
                                {customers.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name} ({t('Due')}: {money(c.balance, currency)})
                                    </option>
                                ))}
                            </Select>
                        </Field>
                    ) : (
                        <Field label={t('Supplier / Vendor (optional)')} error={form.errors.supplier_id}>
                            <Select value={form.data.supplier_id} onChange={(e) => form.setData('supplier_id', e.target.value)}>
                                <option value="">— {t('Select Supplier')} —</option>
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name} ({t('Payable')}: {money(s.balance_due, currency)})
                                    </option>
                                ))}
                            </Select>
                        </Field>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Cheque Number')} error={form.errors.cheque_no}>
                            <Input value={form.data.cheque_no} onChange={(e) => form.setData('cheque_no', e.target.value)} placeholder="e.g. 445892" required />
                        </Field>
                        <Field label={t('Cheque / Banking Date')} error={form.errors.cheque_date}>
                            <Input type="date" value={form.data.cheque_date} onChange={(e) => form.setData('cheque_date', e.target.value)} required />
                        </Field>
                        <Field label={t('Bank Name')} error={form.errors.bank_name}>
                            <Input value={form.data.bank_name} onChange={(e) => form.setData('bank_name', e.target.value)} placeholder="Commercial / BOC / Sampath / HNB" required />
                        </Field>
                        <Field label={t('Bank Branch')} error={form.errors.bank_branch}>
                            <Input value={form.data.bank_branch} onChange={(e) => form.setData('bank_branch', e.target.value)} placeholder="Colombo / Kandy" />
                        </Field>
                    </div>

                    <Field label={`${t('Cheque Amount')} (${currency})`} error={form.errors.amount}>
                        <Input type="number" step="any" min="1" value={form.data.amount} onChange={(e) => form.setData('amount', e.target.value)} required />
                    </Field>

                    <Field label={t('Notes')}>
                        <Input value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} />
                    </Field>

                    <Checkbox
                        label={t('Deduct this cheque amount immediately from Customer / Supplier due balance')}
                        checked={form.data.apply_to_balance}
                        onChange={(e) => form.setData('apply_to_balance', e.target.checked)}
                    />

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="secondary" onClick={() => setCreateModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{t('Save Cheque')}</Button>
                    </div>
                </form>
            </Modal>

            {/* BOUNCE MODAL */}
            <Modal open={Boolean(bounceModal)} onClose={() => setBounceModal(null)} title={`${t('Mark Cheque Bounced')} #${bounceModal?.cheque_no ?? ''}`}>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (bounceModal) setStatus(bounceModal.id, 'bounced', bounceReason);
                    }}
                >
                    <p className="text-xs text-ink-soft">
                        {t('Marking a cheque as bounced automatically re-adds the amount back to the linked Customer or Supplier due balance.')}
                    </p>
                    <Field label={t('Dishonor / Bounce Reason')}>
                        <Input value={bounceReason} onChange={(e) => setBounceReason(e.target.value)} placeholder="e.g. Insufficient funds / Refer to drawer" required />
                    </Field>
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={() => setBounceModal(null)}>{t('Cancel')}</Button>
                        <Button type="submit" variant="danger">{t('Confirm Bounced')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
