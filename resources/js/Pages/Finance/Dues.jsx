import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Field, Input, Modal, PageHeader } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function Dues({ customerDues = [], supplierDues = [], stats = {} }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency || 'LKR';

    const [tab, setTab] = useState('customers');
    const [repayTarget, setRepayTarget] = useState(null);
    const [paySupplierTarget, setPaySupplierTarget] = useState(null);

    const repayForm = useForm({ amount: '', note: '' });
    const paySupplierForm = useForm({ amount: '', note: '' });

    const buildWaReminder = (c) => {
        const clean = (c.phone || '').replace(/\D/g, '');
        const phone = clean.startsWith('0') ? `94${clean.slice(1)}` : clean;
        const msg = `Dear ${c.name}, gentle reminder from ${tenant?.name}: your outstanding credit balance is ${currency} ${num(c.balance)}. Thank you!`;
        return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    };

    return (
        <>
            <Head title={t('Dues & Credit Control')} />
            <PageHeader
                title={t('Unified Dues & Credit Control')}
                subtitle={t('Monitor all Customer Credit Receivables, Vendor / Supplier Payables, Credit Limits, and Post-Dated Cheques in one place.')}
                actions={
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" href="/finance/cheques">
                            🏦 {t('PDC Cheques')}
                        </Button>
                        <Button variant="secondary" href="/reports/supplier-payables">
                            📊 {t('Aging Report')}
                        </Button>
                    </div>
                }
            />

            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Customer Dues (Receivable)')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-emerald-700">{money(stats.total_receivable ?? 0, currency)}</div>
                        <div className="text-[11px] text-ink-soft">{stats.customers_count ?? 0} {t('customers')}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Vendor Dues (Payable)')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-rose-600">{money(stats.total_payable ?? 0, currency)}</div>
                        <div className="text-[11px] text-ink-soft">{stats.suppliers_count ?? 0} {t('suppliers')}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Customer PDC Cheques')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-ink">{money(stats.customer_pdc ?? 0, currency)}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Net Receivables − Payables')}</div>
                        <div className={`tabular mt-1 text-2xl font-black ${(stats.net_position ?? 0) >= 0 ? 'text-brand-700' : 'text-rose-600'}`}>
                            {money(stats.net_position ?? 0, currency)}
                        </div>
                    </div>
                </Card>
            </div>

            <div className="mb-4 flex gap-2">
                <button
                    type="button"
                    onClick={() => setTab('customers')}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold ${tab === 'customers' ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'}`}
                >
                    👥 {t('Customer Dues')} ({customerDues.length})
                </button>
                <button
                    type="button"
                    onClick={() => setTab('suppliers')}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold ${tab === 'suppliers' ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'}`}
                >
                    🚚 {t('Supplier / Vendor Dues')} ({supplierDues.length})
                </button>
            </div>

            {tab === 'customers' ? (
                <Card padded={false} className="overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">{t('Customer')}</th>
                                    <th className="px-4 py-3 text-right">{t('Credit Limit')}</th>
                                    <th className="px-4 py-3 text-right">{t('Balance Due')}</th>
                                    <th className="px-4 py-3 text-right">{t('Actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {customerDues.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-4 py-10 text-center text-ink-soft">{t('No outstanding customer dues.')}</td>
                                    </tr>
                                ) : (
                                    customerDues.map((c) => (
                                        <tr key={c.id} className="hover:bg-paper/40">
                                            <td className="px-4 py-3">
                                                <Link href={`/pos/customers/${c.id}`} className="font-bold text-ink hover:text-brand-700">
                                                    {c.name}
                                                </Link>
                                                <div className="text-[11px] text-ink-soft">{c.phone || '—'} · {c.last_activity}</div>
                                            </td>
                                            <td className="tabular px-4 py-3 text-right">
                                                {c.credit_limit > 0 ? money(c.credit_limit, currency) : t('No limit')}
                                                {c.over_limit && <div className="text-[10px] font-bold text-danger-600">{t('Over Limit')}</div>}
                                            </td>
                                            <td className="tabular px-4 py-3 text-right text-sm font-black text-rose-600">
                                                {money(c.balance, currency)}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="flex justify-end gap-1.5">
                                                    <Button
                                                        size="sm"
                                                        variant="primary"
                                                        onClick={() => {
                                                            setRepayTarget(c);
                                                            repayForm.setData({ amount: c.balance, note: '' });
                                                        }}
                                                    >
                                                        💰 {t('Collect')}
                                                    </Button>
                                                    <a
                                                        href={buildWaReminder(c)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex h-8 items-center rounded-xl bg-emerald-600 px-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                                                    >
                                                        💬 WhatsApp
                                                    </a>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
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
                                    <th className="px-4 py-3">{t('Supplier / Vendor')}</th>
                                    <th className="px-4 py-3">{t('Terms / Overdue')}</th>
                                    <th className="px-4 py-3 text-right">{t('Payable Balance')}</th>
                                    <th className="px-4 py-3 text-right">{t('Actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {supplierDues.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-4 py-10 text-center text-ink-soft">{t('No outstanding supplier payables.')}</td>
                                    </tr>
                                ) : (
                                    supplierDues.map((s) => (
                                        <tr key={s.id} className="hover:bg-paper/40">
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-ink">{s.name}</div>
                                                <div className="text-[11px] text-ink-soft">{s.phone || '—'}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span>{s.credit_days}d {t('credit')}</span>
                                                {s.overdue_grns > 0 && (
                                                    <Badge tone="danger" className="ml-2">{s.overdue_grns} {t('Overdue GRN')}</Badge>
                                                )}
                                            </td>
                                            <td className="tabular px-4 py-3 text-right text-sm font-black text-rose-600">
                                                {money(s.balance_due, currency)}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Button
                                                    size="sm"
                                                    variant="primary"
                                                    onClick={() => {
                                                        setPaySupplierTarget(s);
                                                        paySupplierForm.setData({ amount: s.balance_due, note: '' });
                                                    }}
                                                >
                                                    💸 {t('Pay Vendor')}
                                                </Button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            <Modal open={Boolean(repayTarget)} onClose={() => setRepayTarget(null)} title={`${t('Collect Customer Due')}: ${repayTarget?.name ?? ''}`}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        repayForm.post(`/pos/customers/${repayTarget.id}/repay`, {
                            preserveScroll: true,
                            onSuccess: () => setRepayTarget(null),
                        });
                    }}
                >
                    <Field label={`${t('Amount Received')} (${currency})`} error={repayForm.errors.amount}>
                        <Input type="number" step="any" min="1" value={repayForm.data.amount} onChange={(e) => repayForm.setData('amount', e.target.value)} required />
                    </Field>
                    <Field label={t('Note / Receipt Ref')}>
                        <Input value={repayForm.data.note} onChange={(e) => repayForm.setData('note', e.target.value)} />
                    </Field>
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={() => setRepayTarget(null)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={repayForm.processing}>{t('Record Payment')}</Button>
                    </div>
                </form>
            </Modal>

            <Modal open={Boolean(paySupplierTarget)} onClose={() => setPaySupplierTarget(null)} title={`${t('Pay Supplier')}: ${paySupplierTarget?.name ?? ''}`}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        paySupplierForm.post(`/inventory/suppliers/${paySupplierTarget.id}/pay`, {
                            preserveScroll: true,
                            onSuccess: () => setPaySupplierTarget(null),
                        });
                    }}
                >
                    <Field label={`${t('Payment Amount')} (${currency})`} error={paySupplierForm.errors.amount}>
                        <Input type="number" step="any" min="1" value={paySupplierForm.data.amount} onChange={(e) => paySupplierForm.setData('amount', e.target.value)} required />
                    </Field>
                    <Field label={t('Note / Bank Ref')}>
                        <Input value={paySupplierForm.data.note} onChange={(e) => paySupplierForm.setData('note', e.target.value)} />
                    </Field>
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={() => setPaySupplierTarget(null)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={paySupplierForm.processing}>{t('Record Supplier Payment')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
