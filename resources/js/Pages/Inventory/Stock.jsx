import { Head, useForm, usePage } from '@inertiajs/react';
import { Badge, Button, Card, Empty, Field, Input, PageHeader, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { num } from '../../lib/util';

function daysUntil(date) {
    if (!date) return null;
    return Math.round((new Date(date) - new Date(new Date().toDateString())) / 86400000);
}

export default function Stock({ movements, batches, products }) {
    const { t, tr } = useT();
    const { tenant } = usePage().props;
    const form = useForm({ product_id: '', quantity: '', note: '' });

    return (
        <>
            <Head title={t('Stock & Expiry')} />
            <PageHeader title={t('Stock & Expiry')} />

            <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
                <div className="space-y-4">
                    {tenant.features.includes('batches') && (
                        <Card title={t('Batches by expiry (FEFO)')} padded={false}>
                            <Table head={[t('Product'), t('Batch'), t('Expiry'), { label: t('Quantity'), right: true }]} empty={batches.length === 0 && <Empty>{t('No batch stock.')}</Empty>}>
                                {batches.map((batch) => {
                                    const days = daysUntil(batch.expiry_date);
                                    return (
                                        <tr key={batch.id}>
                                            <td className="px-4 py-2.5">{tr(batch.product?.name)}</td>
                                            <td className="px-4 py-2.5">{batch.batch_no}</td>
                                            <td className="px-4 py-2.5">
                                                {batch.expiry_date ? (
                                                    <span className="flex items-center gap-2">
                                                        {batch.expiry_date.slice(0, 10)}
                                                        {days !== null && days <= 90 && (
                                                            <Badge tone={days < 0 ? 'danger' : days <= 30 ? 'danger' : days <= 60 ? 'warn' : 'neutral'}>
                                                                {days < 0 ? t('Expired') : t(':days days', { days })}
                                                            </Badge>
                                                        )}
                                                    </span>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td className="tabular px-4 py-2.5 text-right">
                                                {num(batch.quantity, 3)} {batch.product?.base_unit}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </Table>
                        </Card>
                    )}

                    <Card title={t('Stock ledger (latest 50)')} padded={false}>
                        <Table head={[t('Date'), t('Product'), t('Type'), { label: t('Change'), right: true }, { label: t('Balance'), right: true }, t('Reference')]} empty={movements.length === 0 && <Empty>{t('No movements.')}</Empty>}>
                            {movements.map((movement) => (
                                <tr key={movement.id}>
                                    <td className="px-4 py-2.5 text-ink-soft">{new Date(movement.created_at).toLocaleString('en-GB')}</td>
                                    <td className="px-4 py-2.5">{tr(movement.product?.name)}</td>
                                    <td className="px-4 py-2.5">
                                        <Badge tone={movement.type === 'IN' ? 'brand' : movement.type === 'OUT' ? 'neutral' : 'warn'}>{movement.type}</Badge>
                                    </td>
                                    <td className={`tabular px-4 py-2.5 text-right ${Number(movement.quantity) < 0 ? 'text-danger-600' : 'text-brand-700'}`}>
                                        {Number(movement.quantity) > 0 ? '+' : ''}
                                        {num(movement.quantity, 3)}
                                    </td>
                                    <td className="tabular px-4 py-2.5 text-right">{num(movement.balance_after, 3)}</td>
                                    <td className="px-4 py-2.5 text-xs text-ink-soft">
                                        {movement.reference_type ? `${movement.reference_type} #${movement.reference_id}` : movement.note}
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    </Card>
                </div>

                <Card title={t('Stock adjustment')}>
                    <form
                        className="space-y-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.post('/inventory/stock/adjust', { preserveScroll: true, onSuccess: () => form.reset() });
                        }}
                    >
                        <Field label={t('Product')} error={form.errors.product_id}>
                            <Select value={form.data.product_id} onChange={(e) => form.setData('product_id', e.target.value)}>
                                <option value="">—</option>
                                {products.map((product) => (
                                    <option key={product.id} value={product.id}>
                                        {tr(product.name)} ({product.base_unit})
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Quantity (+ add / − remove)')} error={form.errors.quantity}>
                            <Input type="number" step="any" value={form.data.quantity} onChange={(e) => form.setData('quantity', e.target.value)} />
                        </Field>
                        <Field label={t('Reason')} error={form.errors.note}>
                            <Input value={form.data.note} onChange={(e) => form.setData('note', e.target.value)} placeholder={t('e.g. damaged, stock count')} />
                        </Field>
                        <Button type="submit" className="w-full" disabled={form.processing}>
                            {t('Adjust stock')}
                        </Button>
                        <p className="text-xs text-ink-soft">{t('Batch and IMEI items are adjusted through GRNs and sales.')}</p>
                    </form>
                </Card>
            </div>
        </>
    );
}
