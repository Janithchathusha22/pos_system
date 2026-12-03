import { Head, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Pagination, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function Returns({ returns, suppliers, batches, preselectedBatchId }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const preBatch = preselectedBatchId ? batches.find((b) => b.id === preselectedBatchId) : null;

    const [open, setOpen] = useState(Boolean(preBatch));

    const form = useForm({
        supplier_id: suppliers[0]?.id ?? '',
        reason: preBatch && preBatch.days <= 0 ? 'expired' : 'near_expiry',
        notes: '',
        items: preBatch
            ? [{ product_batch_id: preBatch.id, qty_in_base_units: preBatch.qty_in_base_units }]
            : [{ product_batch_id: batches[0]?.id ?? '', qty_in_base_units: batches[0]?.qty_in_base_units ?? 1 }],
    });

    const addLine = () => {
        const next = batches[0];
        form.setData('items', [...form.data.items, { product_batch_id: next?.id ?? '', qty_in_base_units: next?.qty_in_base_units ?? 1 }]);
    };

    const updateLine = (idx, field, value) => {
        const copy = [...form.data.items];
        copy[idx] = { ...copy[idx], [field]: value };
        if (field === 'product_batch_id') {
            const b = batches.find((x) => String(x.id) === String(value));
            if (b) copy[idx].qty_in_base_units = b.qty_in_base_units;
        }
        form.setData('items', copy);
    };

    const removeLine = (idx) => {
        form.setData('items', form.data.items.filter((_, i) => i !== idx));
    };

    const submit = (e) => {
        e.preventDefault();
        form.post('/inventory/returns', { onSuccess: () => setOpen(false) });
    };

    return (
        <>
            <Head title={t('Supplier Returns')} />
            <PageHeader
                title={t('Supplier Returns')}
                subtitle={t('Return expired or near-expiry batches to distributors and credit payable balances.')}
                actions={<Button onClick={() => setOpen(true)}>+ {t('New Supplier Return')}</Button>}
            />

            <Card padded={false}>
                <Table
                    head={[t('Return No'), t('Date'), t('Supplier'), t('Reason'), t('Batches'), { label: t('Credit Value'), right: true }]}
                    empty={returns.data.length === 0 && <Empty>{t('No supplier returns posted yet.')}</Empty>}
                >
                    {returns.data.map((ret) => (
                        <tr key={ret.id} className="hover:bg-paper/60">
                            <td className="px-4 py-3 font-semibold">{ret.return_no}</td>
                            <td className="px-4 py-3 text-xs text-ink-soft">{new Date(ret.created_at).toLocaleDateString()}</td>
                            <td className="px-4 py-3">{ret.supplier?.name || '—'}</td>
                            <td className="px-4 py-3">
                                <Badge tone={ret.reason === 'expired' ? 'danger' : 'warn'}>{t(ret.reason)}</Badge>
                            </td>
                            <td className="px-4 py-3 text-xs text-ink-soft">
                                {ret.items?.map((i) => `${i.product?.brand_name || ''} (${i.batch?.batch_no} × ${num(i.qty_in_base_units, 0)})`).join(', ')}
                            </td>
                            <td className="tabular px-4 py-3 text-right font-semibold">{money(ret.total_value, tenant?.currency)}</td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={returns.links} />

            <Modal open={open} onClose={() => setOpen(false)} title={t('Create Supplier Return')} wide>
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Supplier')} error={form.errors.supplier_id}>
                            <Select value={form.data.supplier_id} onChange={(e) => form.setData('supplier_id', e.target.value)}>
                                <option value="">{t('Select supplier')}</option>
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Reason')} error={form.errors.reason}>
                            <Select value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)}>
                                <option value="expired">{t('Expired Stock')}</option>
                                <option value="near_expiry">{t('Near Expiry (≤ 30 Days)')}</option>
                                <option value="damaged">{t('Damaged / Recalled')}</option>
                            </Select>
                        </Field>
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-ink-soft">{t('Batches to Return')}</span>
                            <Button size="sm" variant="secondary" onClick={addLine}>+ {t('Add Batch')}</Button>
                        </div>
                        {form.data.items.map((line, idx) => (
                            <div key={idx} className="grid grid-cols-12 items-end gap-2 rounded-lg border border-line bg-paper/40 p-2.5">
                                <Field label={t('Medicine & Batch')} className="col-span-8">
                                    <Select value={line.product_batch_id} onChange={(e) => updateLine(idx, 'product_batch_id', e.target.value)}>
                                        {batches.map((b) => (
                                            <option key={b.id} value={b.id}>
                                                {b.product_name} {b.strength || ''} · {b.batch_no} · Exp {b.expiry_date || 'N/A'} ({num(b.qty_in_base_units, 0)} {b.base_unit_name})
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                                <Field label={t('Return Qty (Base)')} className="col-span-3">
                                    <Input
                                        type="number"
                                        min="1"
                                        value={line.qty_in_base_units}
                                        onChange={(e) => updateLine(idx, 'qty_in_base_units', e.target.value)}
                                    />
                                </Field>
                                <div className="col-span-1 text-right">
                                    {form.data.items.length > 1 && (
                                        <button type="button" onClick={() => removeLine(idx)} className="h-10 px-2 text-danger-600 hover:underline">✕</button>
                                    )}
                                </div>
                            </div>
                        ))}
                        {form.errors.items && <p className="text-xs font-medium text-danger-600">{form.errors.items}</p>}
                    </div>

                    <Field label={t('Notes')}>
                        <Input value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} />
                    </Field>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setOpen(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{t('Post Return Note')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
