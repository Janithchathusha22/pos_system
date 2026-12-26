import { Head, Link, router, useForm, usePoll } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

const COLUMNS = [
    ['new', 'New'],
    ['accepted', 'Preparing'],
    ['ready', 'Ready for rider'],
];
const PLATFORM_TONES = { uber_eats: 'brand', pickme: 'warn' };
const STATUS_TONES = { done: 'brand', rejected: 'danger', cancelled: 'danger' };
const REJECT_REASONS = { ITEM_AVAILABILITY: 'Item not available', CAPACITY: 'Too busy', STORE_CLOSED: 'Shop closed', OTHER: 'Other reason' };
/** Uber cancels an order that is not answered in 11.5 minutes. */
const ANSWER_MINUTES = 11;

const emptyItem = { product_id: null, name: '', quantity: 1, price: '', note: '' };

function AddOrder({ platforms, products, onDone }) {
    const { t, tr } = useT();
    const form = useForm({ platform: platforms.includes('pickme') ? 'pickme' : platforms[0], display_no: '', customer_name: '', customer_phone: '', note: '', items: [{ ...emptyItem }] });
    const { data, setData, errors } = form;
    const setItem = (index, patch) => setData('items', data.items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

    const pickName = (index, name) => {
        // Staff may type the name in any language, not only the one on screen.
        const typed = name.trim().toLowerCase();
        const product = typed && products.find((p) => Object.values(p.name).some((value) => value?.toLowerCase() === typed));
        setItem(index, product ? { name, product_id: product.id, price: Number(product.sell_price) } : { name, product_id: null });
    };
    const total = data.items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post('/online-orders', { preserveScroll: true, onSuccess: onDone });
            }}
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('From')} error={errors.platform}>
                    <Select value={data.platform} onChange={(e) => setData('platform', e.target.value)}>
                        {platforms.map((platform) => (
                            <option key={platform} value={platform}>
                                {t(platform)}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label={t('Order number')} error={errors.display_no}>
                    <Input required autoFocus maxLength={40} value={data.display_no} onChange={(e) => setData('display_no', e.target.value)} />
                </Field>
                <Field label={t('Customer name (optional)')} error={errors.customer_name}>
                    <Input maxLength={120} value={data.customer_name} onChange={(e) => setData('customer_name', e.target.value)} />
                </Field>
                <Field label={t('Note (optional)')} error={errors.note}>
                    <Input maxLength={490} value={data.note} onChange={(e) => setData('note', e.target.value)} />
                </Field>
            </div>

            <datalist id="online-order-products">
                {products.map((product) => (
                    <option key={product.id} value={tr(product.name)} />
                ))}
            </datalist>
            <div className="space-y-3">
                {data.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-12 items-start gap-2 rounded-xl bg-paper p-3">
                        <Field label={t('Item')} error={errors[`items.${index}.name`]} className="col-span-12 sm:col-span-5">
                            <Input required list="online-order-products" value={item.name} onChange={(e) => pickName(index, e.target.value)} />
                        </Field>
                        <Field label={t('Qty')} error={errors[`items.${index}.quantity`]} className="col-span-4 sm:col-span-2">
                            <Input required type="number" min={1} value={item.quantity} onChange={(e) => setItem(index, { quantity: e.target.value })} />
                        </Field>
                        <Field label={t('Price each')} error={errors[`items.${index}.price`]} className="col-span-8 sm:col-span-3">
                            <Input required type="number" min={0} step="0.01" value={item.price} onChange={(e) => setItem(index, { price: e.target.value })} />
                        </Field>
                        {data.items.length > 1 && (
                            <Button size="sm" variant="ghost" className="col-span-12 sm:col-span-2 sm:mt-6" onClick={() => setData('items', data.items.filter((_, i) => i !== index))}>
                                {t('Remove')}
                            </Button>
                        )}
                        <Input className="col-span-12" maxLength={150} placeholder={t('Options, for example: no onions')} aria-label={t('Options')} value={item.note} onChange={(e) => setItem(index, { note: e.target.value })} />
                    </div>
                ))}
            </div>
            {errors.items && <p className="text-sm font-semibold text-danger-600">{errors.items}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Button size="sm" variant="secondary" onClick={() => setData('items', [...data.items, { ...emptyItem }])}>
                    + {t('Add item')}
                </Button>
                <div className="flex items-center gap-4">
                    <b className="tabular">{money(total)}</b>
                    <Button type="submit" disabled={form.processing}>
                        {t('Save order')}
                    </Button>
                </div>
            </div>
        </form>
    );
}

function OrderCard({ order, onReject }) {
    const { t } = useT();
    const [busy, setBusy] = useState(false);
    const send = (action, body = {}) => router.post(`/online-orders/${order.id}/${action}`, body, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) });
    const minutes = Math.max(0, Math.floor((Date.now() - new Date(order.placed_at).getTime()) / 60000));
    const minutesLeft = ANSWER_MINUTES - minutes;

    return (
        <article className="rounded-2xl border border-line bg-surface p-4">
            <header className="flex items-start justify-between gap-2">
                <div>
                    <div className="text-lg font-extrabold">#{order.display_no}</div>
                    <div className="text-xs text-ink-soft">{[order.customer_name, order.customer_phone].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="text-right">
                    <Badge tone={PLATFORM_TONES[order.platform]}>{t(order.platform)}</Badge>
                    <div className={`mt-1 text-xs font-semibold ${order.status === 'new' && minutesLeft <= 4 ? 'text-danger-600' : 'text-ink-soft'}`}>
                        {order.status === 'new' && order.external_id ? `${Math.max(0, minutesLeft)} ${t('min left')}` : `${minutes} ${t('min')}`}
                    </div>
                </div>
            </header>
            <ul className="my-3 space-y-1 text-sm">
                {(order.items ?? []).map((item, index) => (
                    <li key={index}>
                        <span className="tabular font-bold">{item.quantity}×</span> {item.name}
                        {item.note && <div className="text-xs font-medium text-saffron-700">↳ {item.note}</div>}
                    </li>
                ))}
                {!order.items && <li className="text-ink-soft">{t('Waiting for the order details from Uber Eats...')}</li>}
            </ul>
            {order.note && <p className="mb-3 rounded-lg bg-saffron-100 px-3 py-2 text-xs font-semibold text-saffron-700">{order.note}</p>}
            {order.error && (
                <p className="mb-3 rounded-lg bg-danger-50 px-3 py-2 text-xs font-semibold text-danger-600" role="alert">
                    {order.error}
                </p>
            )}
            <div className="mb-3 flex items-center justify-between text-sm">
                <b className="tabular">{money(order.total)}</b>
                {order.sale && (
                    <Link href={`/pos/sales/${order.sale_id}`} className="text-xs font-bold text-brand-600 underline">
                        {t('Bill')} {order.sale.invoice_no}
                    </Link>
                )}
            </div>
            <div className="flex gap-2">
                {order.status === 'new' && (
                    <>
                        <Button size="sm" className="flex-1" disabled={busy} onClick={() => send('accept')}>
                            ✓ {t('Accept')}
                        </Button>
                        <Button size="sm" variant="danger" disabled={busy} onClick={() => onReject(order)}>
                            {t('Reject')}
                        </Button>
                    </>
                )}
                {order.status !== 'new' && !order.sale_id && (
                    <Button size="sm" variant="accent" className="flex-1" disabled={busy} onClick={() => send('bill')}>
                        {t('Make bill')}
                    </Button>
                )}
                {order.status === 'accepted' && (
                    <Button size="sm" className="flex-1" disabled={busy} onClick={() => send('status', { status: 'ready' })}>
                        {t('Ready')}
                    </Button>
                )}
                {order.status === 'ready' && (
                    <Button size="sm" className="flex-1" disabled={busy} onClick={() => send('status', { status: 'done' })}>
                        {t('Given to rider')}
                    </Button>
                )}
            </div>
        </article>
    );
}

export default function OnlineOrders({ platforms = [], orders = [], products = [] }) {
    const { t } = useT();
    const [adding, setAdding] = useState(false);
    const [rejecting, setRejecting] = useState(null);
    const [reason, setReason] = useState('ITEM_AVAILABILITY');
    usePoll(8000, { only: ['orders'] });

    const finished = orders.filter((order) => STATUS_TONES[order.status]).reverse();

    return (
        <>
            <Head title={t('Online Orders')} />
            <PageHeader
                title={t('Online Orders')}
                subtitle={platforms.map((platform) => t(platform)).join(' · ')}
                actions={<Button onClick={() => setAdding(true)}>+ {t('Add order')}</Button>}
            />

            <div className="grid gap-5 lg:grid-cols-3">
                {COLUMNS.map(([status, label]) => {
                    const list = orders.filter((order) => order.status === status);
                    return (
                        <section key={status}>
                            <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-ink-soft">
                                {t(label)} ({list.length})
                            </h2>
                            <div className="space-y-3">
                                {list.map((order) => (
                                    <OrderCard key={order.id} order={order} onReject={setRejecting} />
                                ))}
                                {list.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-ink-soft">{t('Nothing here')}</p>}
                            </div>
                        </section>
                    );
                })}
            </div>

            <Card title={t('Finished in the last 24 hours')} padded={false} className="mt-6">
                <Table
                    head={[t('Order'), t('From'), t('Customer'), { label: t('Amount'), right: true }, t('Status'), t('Bill')]}
                    empty={finished.length === 0 && <Empty>{t('No finished orders yet.')}</Empty>}
                >
                    {finished.map((order) => (
                        <tr key={order.id}>
                            <td className="px-4 py-3 font-bold">#{order.display_no}</td>
                            <td className="px-4 py-3">{t(order.platform)}</td>
                            <td className="px-4 py-3">{order.customer_name}</td>
                            <td className="tabular px-4 py-3 text-right">{money(order.total)}</td>
                            <td className="px-4 py-3">
                                <Badge tone={STATUS_TONES[order.status]}>{t(order.status)}</Badge>
                            </td>
                            <td className="px-4 py-3 text-xs">
                                {order.sale && (
                                    <Link href={`/pos/sales/${order.sale_id}`} className="font-bold text-brand-600 underline">
                                        {order.sale.invoice_no}
                                    </Link>
                                )}
                                {order.status === 'cancelled' && order.sale?.status === 'completed' && <div className="font-semibold text-danger-600">{t('A manager should void this bill')}</div>}
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>

            <Modal open={adding} onClose={() => setAdding(false)} title={t('Add order')} wide>
                <AddOrder platforms={platforms} products={products} onDone={() => setAdding(false)} />
            </Modal>
            <Modal open={rejecting !== null} onClose={() => setRejecting(null)} title={`${t('Reject order')} #${rejecting?.display_no}`}>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        router.post(`/online-orders/${rejecting.id}/reject`, { reason }, { preserveScroll: true, onFinish: () => setRejecting(null) });
                    }}
                >
                    <Field label={t('Reason')}>
                        <Select value={reason} onChange={(e) => setReason(e.target.value)}>
                            {Object.entries(REJECT_REASONS).map(([code, label]) => (
                                <option key={code} value={code}>
                                    {t(label)}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <div className="flex justify-end">
                        <Button type="submit" variant="danger">
                            {t('Reject order')}
                        </Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
