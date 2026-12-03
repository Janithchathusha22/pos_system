import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Pagination, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

export default function Suppliers({ suppliers, filters }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [payingSupplier, setPayingSupplier] = useState(null);

    const form = useForm({
        name: '',
        company_name: '',
        phone: '',
        email: '',
        address: '',
        credit_days: 30,
    });

    const payForm = useForm({ amount: '' });

    const openCreate = () => {
        setEditing(null);
        form.reset();
        setOpen(true);
    };

    const openEdit = (s) => {
        setEditing(s);
        form.setData({
            name: s.name ?? '',
            company_name: s.company_name ?? '',
            phone: s.phone ?? '',
            email: s.email ?? '',
            address: s.address ?? '',
            credit_days: s.credit_days ?? 30,
        });
        setOpen(true);
    };

    const submit = (e) => {
        e.preventDefault();
        if (editing) {
            form.put(`/inventory/suppliers/${editing.id}`, { onSuccess: () => setOpen(false) });
        } else {
            form.post('/inventory/suppliers', { onSuccess: () => setOpen(false) });
        }
    };

    const submitPayment = (e) => {
        e.preventDefault();
        payForm.post(`/inventory/suppliers/${payingSupplier.id}/pay`, {
            onSuccess: () => {
                payForm.reset();
                setPayingSupplier(null);
            },
        });
    };

    const applySearch = (e) => {
        e.preventDefault();
        router.get('/inventory/suppliers', { search }, { preserveState: true, replace: true });
    };

    return (
        <>
            <Head title={t('Suppliers')} />
            <PageHeader
                title={t('Suppliers')}
                subtitle={t('Pharmaceutical distributors, credit terms, and payable balances.')}
                actions={<Button onClick={openCreate}>+ {t('Add Supplier')}</Button>}
            />

            <Card padded={false}>
                <form onSubmit={applySearch} className="flex gap-2 border-b border-line p-3">
                    <Input placeholder={t('Search supplier or distributor company...')} value={search} onChange={(e) => setSearch(e.target.value)} />
                    <Button type="submit" variant="secondary">{t('Search')}</Button>
                </form>

                <Table
                    head={[t('Supplier'), t('Phone / Email'), t('Credit Terms'), { label: t('GRNs'), right: true }, { label: t('Balance Due'), right: true }, '']}
                    empty={suppliers.data.length === 0 && <Empty>{t('No suppliers yet.')}</Empty>}
                >
                    {suppliers.data.map((s) => (
                        <tr key={s.id} className="hover:bg-paper/60">
                            <td className="px-4 py-3">
                                <div className="font-semibold">{s.name}</div>
                                {s.company_name && <div className="text-xs text-ink-soft">{s.company_name}</div>}
                            </td>
                            <td className="px-4 py-3 text-xs text-ink-soft">
                                <div>{s.phone || '—'}</div>
                                <div>{s.email || ''}</div>
                            </td>
                            <td className="px-4 py-3">
                                <Badge tone="neutral">{s.credit_days ?? 30} {t('days')}</Badge>
                            </td>
                            <td className="tabular px-4 py-3 text-right">{s.grns_count ?? 0}</td>
                            <td className="tabular px-4 py-3 text-right font-semibold">
                                <span className={Number(s.balance_due) > 0 ? 'text-danger-600' : 'text-ink-soft'}>
                                    {money(s.balance_due, tenant?.currency)}
                                </span>
                            </td>
                            <td className="px-4 py-3 text-right space-x-3">
                                {Number(s.balance_due) > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPayingSupplier(s);
                                            payForm.setData('amount', s.balance_due);
                                        }}
                                        className="text-xs font-semibold text-brand-600 hover:underline"
                                    >
                                        {t('Record Payment')}
                                    </button>
                                )}
                                <button type="button" onClick={() => openEdit(s)} className="text-xs font-semibold text-ink-soft hover:text-ink">
                                    {t('Edit')}
                                </button>
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={suppliers.links} />

            <Modal open={open} onClose={() => setOpen(false)} title={editing ? t('Edit Supplier') : t('Add Supplier')}>
                <form onSubmit={submit} className="space-y-3">
                    <Field label={t('Contact / Distributor Name')} error={form.errors.name}>
                        <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
                    </Field>
                    <Field label={t('Company Name')} error={form.errors.company_name}>
                        <Input placeholder="Hemas Pharmaceuticals (Pvt) Ltd" value={form.data.company_name} onChange={(e) => form.setData('company_name', e.target.value)} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Phone')} error={form.errors.phone}>
                            <Input value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                        </Field>
                        <Field label={t('Credit Days')} error={form.errors.credit_days}>
                            <Input type="number" min="0" value={form.data.credit_days} onChange={(e) => form.setData('credit_days', e.target.value)} />
                        </Field>
                    </div>
                    <Field label={t('Email')} error={form.errors.email}>
                        <Input type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} />
                    </Field>
                    <Field label={t('Address')} error={form.errors.address}>
                        <Input value={form.data.address} onChange={(e) => form.setData('address', e.target.value)} />
                    </Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setOpen(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{t('Save')}</Button>
                    </div>
                </form>
            </Modal>

            <Modal open={Boolean(payingSupplier)} onClose={() => setPayingSupplier(null)} title={t('Record Supplier Payment')}>
                {payingSupplier && (
                    <form onSubmit={submitPayment} className="space-y-3">
                        <p className="text-sm text-ink-soft">
                            {payingSupplier.name} — {t('Balance Due')}: <b>{money(payingSupplier.balance_due, tenant?.currency)}</b>
                        </p>
                        <Field label={t('Payment Amount')} error={payForm.errors.amount}>
                            <Input type="number" step="0.01" value={payForm.data.amount} onChange={(e) => payForm.setData('amount', e.target.value)} />
                        </Field>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="secondary" onClick={() => setPayingSupplier(null)}>{t('Cancel')}</Button>
                            <Button type="submit" disabled={payForm.processing}>{t('Confirm Payment')}</Button>
                        </div>
                    </form>
                )}
            </Modal>
        </>
    );
}
