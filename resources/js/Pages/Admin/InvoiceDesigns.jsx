import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import DesignPreview from '../../Components/DesignPreview';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

const ORDER_TONES = { pending: 'warn', approved: 'brand', rejected: 'danger' };

export default function InvoiceDesigns({ designs = [], orders = [] }) {
    const { t } = useT();
    const [rejecting, setRejecting] = useState(null);
    const [note, setNote] = useState('');
    const pending = orders.filter((order) => order.status === 'pending').length;

    return (
        <>
            <Head title={t('Invoice Designs')} />
            <PageHeader
                title={t('Invoice Designs')}
                subtitle={t('Design invoices, sell them to users, or give one to a single user.')}
                actions={
                    <Button href="/admin/invoice-designs/create">+ {t('New design')}</Button>
                }
            />

            {designs.length === 0 ? (
                <Card>
                    <Empty>{t('No designs yet. Create the first one.')}</Empty>
                </Card>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {designs.map((design) => (
                        <div key={design.id} className="rounded-2xl border border-line bg-surface p-3">
                            <div className="flex justify-center">
                                <DesignPreview design={design.design} width={230} />
                            </div>
                            <div className="mt-3 flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="truncate font-bold">{design.name}</div>
                                    <div className="text-xs text-ink-soft">
                                        {design.is_private
                                            ? `${t('Only for')} ${design.private_to ?? t('nobody')}`
                                            : `${design.price_lkr > 0 ? money(design.price_lkr) : t('Free')} · ${design.grants_count} ${t('users')}`}
                                    </div>
                                </div>
                                <Badge tone={design.is_published ? (design.is_private ? 'violet' : 'brand') : 'neutral'}>
                                    {t(design.is_published ? (design.is_private ? 'Private' : 'In store') : 'Not published')}
                                </Badge>
                            </div>
                            <Button size="sm" variant="secondary" className="mt-3 w-full" href={`/admin/invoice-designs/${design.id}/edit`}>
                                {t('Edit')}
                            </Button>
                        </div>
                    ))}
                </div>
            )}

            <Card title={`${t('Design payments')} (${pending} ${t('waiting')})`} padded={false} className="mt-6">
                <Table
                    head={[t('Date'), t('Buyer'), t('Design'), { label: t('Amount'), right: true }, t('Payment proof'), t('Status'), { label: t('Actions'), right: true }]}
                    empty={orders.length === 0 && <Empty>{t('No payments yet.')}</Empty>}
                >
                    {orders.map((order) => (
                        <tr key={order.id}>
                            <td className="px-4 py-3 text-xs">{order.created_at}</td>
                            <td className="px-4 py-3">
                                <div className="font-semibold">{order.buyer}</div>
                                <div className="text-xs text-ink-soft">{order.email}</div>
                            </td>
                            <td className="px-4 py-3">{order.design}</td>
                            <td className="tabular px-4 py-3 text-right font-semibold">{money(order.amount_lkr)}</td>
                            <td className="px-4 py-3 text-xs">
                                {order.reference_no && <div>{order.reference_no}</div>}
                                {order.has_slip && (
                                    <a href={`/admin/design-orders/${order.id}/slip`} target="_blank" rel="noreferrer" className="font-bold text-brand-600 underline">
                                        {t('View slip')}
                                    </a>
                                )}
                            </td>
                            <td className="px-4 py-3">
                                <Badge tone={ORDER_TONES[order.status]}>{t(order.status)}</Badge>
                                {order.admin_note && <div className="mt-1 text-xs text-ink-soft">{order.admin_note}</div>}
                            </td>
                            <td className="px-4 py-3">
                                {order.status === 'pending' && (
                                    <div className="flex justify-end gap-1.5">
                                        <Button size="sm" onClick={() => router.post(`/admin/design-orders/${order.id}/approve`, {}, { preserveScroll: true })}>
                                            ✓ {t('Approve')}
                                        </Button>
                                        <Button size="sm" variant="danger" onClick={() => setRejecting(order)}>
                                            {t('Reject')}
                                        </Button>
                                    </div>
                                )}
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>

            <Modal open={rejecting !== null} onClose={() => setRejecting(null)} title={t('Reject payment')}>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        router.post(`/admin/design-orders/${rejecting.id}/reject`, { admin_note: note }, { preserveScroll: true, onSuccess: () => { setRejecting(null); setNote(''); } });
                    }}
                >
                    <Field label={t('Reason (the user will see it)')}>
                        <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
                    </Field>
                    <div className="flex justify-end">
                        <Button type="submit" variant="danger">
                            {t('Reject')}
                        </Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
