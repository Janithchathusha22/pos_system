import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select } from '../../Components/ui';
import { downloadElementAsPdf } from '../../lib/downloadInvoice';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

export default function Shipping({ jobs = [], recentSales = [], filters = {}, stats = {} }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency || 'LKR';

    const [jobModal, setJobModal] = useState(false);
    const [expModal, setExpModal] = useState(null);
    const [slipJob, setSlipJob] = useState(null);
    const slipRef = useRef(null);

    const jobForm = useForm({
        sale_id: '',
        recipient_name: '',
        recipient_phone: '',
        delivery_address: '',
        courier_service: '',
        tracking_no: '',
        vehicle_or_rider: '',
        delivery_charge: 0,
        cod_amount: 0,
        notes: '',
    });

    const expForm = useForm({ amount: '', payment_method: 'cash', note: '' });

    const pickSale = (saleId) => {
        const sale = recentSales.find((s) => Number(s.id) === Number(saleId));
        jobForm.setData({
            ...jobForm.data,
            sale_id: saleId,
            recipient_name: sale ? sale.customer_name : jobForm.data.recipient_name,
            recipient_phone: sale ? sale.customer_phone : jobForm.data.recipient_phone,
        });
    };

    const setStatus = (jobId, status) => {
        router.patch(`/shipping/${jobId}/status`, { status }, { preserveScroll: true });
    };

    return (
        <>
            <Head title={t('Shipping & Delivery Dispatch')} />
            <PageHeader
                title={t('Shipping, Delivery & Job Dispatch')}
                subtitle={t('Create Courier / Delivery Job Forms, print Waybill slips, track COD deliveries, and record Shipping Expenses.')}
                actions={
                    <Button variant="primary" onClick={() => setJobModal(true)}>
                        + {t('New Shipping Job Form')}
                    </Button>
                }
            />

            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Active / In-Transit Jobs')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-ink">{stats.active_jobs ?? 0}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Completed Deliveries')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-emerald-700">{stats.delivered_jobs ?? 0}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Pending COD to Collect')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-amber-700">{money(stats.pending_cod ?? 0, currency)}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Shipping Expenses')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-rose-600">{money(stats.total_shipping_exp ?? 0, currency)}</div>
                    </div>
                </Card>
            </div>

            <div className="mb-4 flex flex-wrap gap-1.5">
                {['all', 'pending', 'packed', 'dispatched', 'delivered', 'returned'].map((st) => (
                    <button
                        key={st}
                        type="button"
                        onClick={() => router.get('/shipping', { status: st }, { preserveState: true, replace: true })}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize ${
                            (filters.status || 'all') === st ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'
                        }`}
                    >
                        {st}
                    </button>
                ))}
            </div>

            <Card padded={false} className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                            <tr>
                                <th className="px-4 py-3">{t('Job # / Invoice')}</th>
                                <th className="px-4 py-3">{t('Recipient & Address')}</th>
                                <th className="px-4 py-3">{t('Courier / Tracking')}</th>
                                <th className="px-4 py-3 text-right">{t('COD / Exp')}</th>
                                <th className="px-4 py-3">{t('Status')}</th>
                                <th className="px-4 py-3 text-right">{t('Actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {jobs.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-4 py-10 text-center text-ink-soft">{t('No shipping jobs found.')}</td>
                                </tr>
                            ) : (
                                jobs.map((j) => (
                                    <tr key={j.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <div className="font-mono font-extrabold text-ink">{j.job_no}</div>
                                            {j.invoice_no && <div className="font-mono text-[10.5px] text-brand-700">{j.invoice_no}</div>}
                                            <div className="text-[10px] text-ink-soft">{j.created_at}</div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-ink">{j.recipient_name}</div>
                                            {j.recipient_phone && <div className="text-[11px] text-ink-soft">📞 {j.recipient_phone}</div>}
                                            <div className="max-w-xs truncate text-[11px] text-ink-soft">{j.delivery_address}</div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-ink">{j.courier_service || j.vehicle_or_rider || '—'}</div>
                                            {j.tracking_no && <div className="font-mono text-[10.5px] text-ink-soft">TRK: {j.tracking_no}</div>}
                                        </td>
                                        <td className="tabular px-4 py-3 text-right">
                                            {j.cod_amount > 0 && <div className="font-extrabold text-amber-700">COD: {money(j.cod_amount, currency)}</div>}
                                            {j.shipping_expense > 0 && <div className="text-[11px] text-rose-600">Exp: {money(j.shipping_expense, currency)}</div>}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Select value={j.status} onChange={(e) => setStatus(j.id, e.target.value)} className="h-8 w-32 text-xs">
                                                <option value="pending">Pending</option>
                                                <option value="packed">Packed</option>
                                                <option value="dispatched">Dispatched</option>
                                                <option value="delivered">Delivered</option>
                                                <option value="returned">Returned</option>
                                            </Select>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex justify-end gap-1.5">
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    onClick={() => {
                                                        setExpModal(j);
                                                        expForm.setData({ amount: '', payment_method: 'cash', note: '' });
                                                    }}
                                                >
                                                    + {t('Add Exp')}
                                                </Button>
                                                <Button size="sm" variant="ghost" onClick={() => setSlipJob(j)}>
                                                    🏷 {t('Job Slip')}
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* NEW JOB FORM MODAL */}
            <Modal open={jobModal} onClose={() => setJobModal(false)} title={t('Shipping — New Delivery Job Form')}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        jobForm.post('/shipping', {
                            preserveScroll: true,
                            onSuccess: () => {
                                setJobModal(false);
                                jobForm.reset();
                            },
                        });
                    }}
                >
                    <Field label={t('Link to Recent POS Invoice (optional)')}>
                        <Select value={jobForm.data.sale_id} onChange={(e) => pickSale(e.target.value)}>
                            <option value="">— {t('Standalone / Manual Job')} —</option>
                            {recentSales.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.invoice_no} · {s.customer_name} ({money(s.total, currency)})
                                </option>
                            ))}
                        </Select>
                    </Field>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Recipient Name')} error={jobForm.errors.recipient_name}>
                            <Input value={jobForm.data.recipient_name} onChange={(e) => jobForm.setData('recipient_name', e.target.value)} required />
                        </Field>
                        <Field label={t('Recipient Phone')}>
                            <Input value={jobForm.data.recipient_phone} onChange={(e) => jobForm.setData('recipient_phone', e.target.value)} />
                        </Field>
                    </div>

                    <Field label={t('Delivery Address')} error={jobForm.errors.delivery_address}>
                        <textarea
                            rows={2}
                            value={jobForm.data.delivery_address}
                            onChange={(e) => jobForm.setData('delivery_address', e.target.value)}
                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs outline-none focus:border-brand-500"
                            required
                        />
                    </Field>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field label={t('Courier Service')}>
                            <Input value={jobForm.data.courier_service} onChange={(e) => jobForm.setData('courier_service', e.target.value)} placeholder="Domex / PromptXP / Rider" />
                        </Field>
                        <Field label={t('Waybill / Tracking #')}>
                            <Input value={jobForm.data.tracking_no} onChange={(e) => jobForm.setData('tracking_no', e.target.value)} />
                        </Field>
                        <Field label={t('Vehicle / Rider')}>
                            <Input value={jobForm.data.vehicle_or_rider} onChange={(e) => jobForm.setData('vehicle_or_rider', e.target.value)} />
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={`${t('Delivery Charge')} (${currency})`}>
                            <Input type="number" step="any" min="0" value={jobForm.data.delivery_charge} onChange={(e) => jobForm.setData('delivery_charge', e.target.value)} />
                        </Field>
                        <Field label={`${t('Cash on Delivery (COD) to Collect')} (${currency})`}>
                            <Input type="number" step="any" min="0" value={jobForm.data.cod_amount} onChange={(e) => jobForm.setData('cod_amount', e.target.value)} />
                        </Field>
                    </div>

                    <Field label={t('Dispatch Notes / Fragile Instructions')}>
                        <Input value={jobForm.data.notes} onChange={(e) => jobForm.setData('notes', e.target.value)} />
                    </Field>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="secondary" onClick={() => setJobModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={jobForm.processing}>{t('Save Job Form')}</Button>
                    </div>
                </form>
            </Modal>

            {/* ADD EXPENSE MODAL */}
            <Modal open={Boolean(expModal)} onClose={() => setExpModal(null)} title={`${t('Add Shipping Expense')} — ${expModal?.job_no ?? ''}`}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        expForm.post(`/shipping/${expModal.id}/expense`, {
                            preserveScroll: true,
                            onSuccess: () => setExpModal(null),
                        });
                    }}
                >
                    <Field label={`${t('Expense Amount')} (${currency})`} error={expForm.errors.amount}>
                        <Input type="number" step="any" min="1" value={expForm.data.amount} onChange={(e) => expForm.setData('amount', e.target.value)} required />
                    </Field>
                    <Field label={t('Paid Via')}>
                        <Select value={expForm.data.payment_method} onChange={(e) => expForm.setData('payment_method', e.target.value)}>
                            <option value="cash">Cash</option>
                            <option value="bank">Bank Transfer</option>
                            <option value="card">Card</option>
                            <option value="qr">QR</option>
                        </Select>
                    </Field>
                    <Field label={t('Description (Courier Fee / Fuel / Packaging)')}>
                        <Input value={expForm.data.note} onChange={(e) => expForm.setData('note', e.target.value)} placeholder="e.g. Courier fee + bubble wrap" />
                    </Field>
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={() => setExpModal(null)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={expForm.processing}>{t('Record Shipping Expense')}</Button>
                    </div>
                </form>
            </Modal>

            {/* WAYBILL / JOB SLIP PREVIEW & DOWNLOAD */}
            <Modal open={Boolean(slipJob)} onClose={() => setSlipJob(null)} title={`${t('Dispatch Waybill Slip')} · ${slipJob?.job_no ?? ''}`}>
                {slipJob && (
                    <div className="space-y-4">
                        <div ref={slipRef} className="rounded-xl border-2 border-slate-900 bg-white p-5 text-xs text-slate-900">
                            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
                                <div>
                                    <div className="text-base font-black uppercase">{tenant?.name}</div>
                                    <div className="text-[11px] text-slate-600">{tenant?.phone}</div>
                                </div>
                                <div className="text-right">
                                    <div className="font-mono text-sm font-black">{slipJob.job_no}</div>
                                    {slipJob.invoice_no && <div className="font-mono text-[11px]">Ref: {slipJob.invoice_no}</div>}
                                </div>
                            </div>
                            <div className="mt-3 space-y-1">
                                <div className="text-[10px] font-bold uppercase text-slate-500">DELIVER TO</div>
                                <div className="text-base font-black">{slipJob.recipient_name}</div>
                                {slipJob.recipient_phone && <div className="font-bold">Tel: {slipJob.recipient_phone}</div>}
                                <div className="whitespace-pre-line text-slate-700">{slipJob.delivery_address}</div>
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-dashed border-slate-400 pt-3">
                                <div>
                                    <span className="text-slate-500">Courier:</span> <strong>{slipJob.courier_service || slipJob.vehicle_or_rider || 'Standard'}</strong>
                                    {slipJob.tracking_no && <div className="font-mono">TRK: {slipJob.tracking_no}</div>}
                                </div>
                                <div className="text-right">
                                    <div className="text-[10px] font-bold uppercase text-slate-500">COD AMOUNT</div>
                                    <div className="tabular text-base font-black">
                                        {slipJob.cod_amount > 0 ? money(slipJob.cod_amount, currency) : 'PREPAID (0.00)'}
                                    </div>
                                </div>
                            </div>
                            {slipJob.notes && <div className="mt-2 rounded bg-slate-100 p-2 text-[11px]">Note: {slipJob.notes}</div>}
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button variant="secondary" onClick={() => setSlipJob(null)}>{t('Close')}</Button>
                            <Button variant="primary" onClick={() => downloadElementAsPdf(slipRef.current, slipJob.job_no, 'a4')}>
                                ⬇ {t('Download Waybill PDF')}
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </>
    );
}
