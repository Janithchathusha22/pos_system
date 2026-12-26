import { Head, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Field, Input, Modal } from '../../Components/ui';
import InvoiceStudioLayout from '../../Layouts/InvoiceStudioLayout';
import { money } from '../../lib/util';

export default function Plans({ profile, quota, plans = [], bankPayment = {}, orders = [] }) {
    const [selectedPlan, setSelectedPlan] = useState(null);
    const form = useForm({
        plan_code: 'starter_100',
        reference_no: '',
        note: '',
        slip: null,
    });

    const openOrderModal = (plan) => {
        setSelectedPlan(plan);
        form.setData({
            plan_code: plan.code,
            reference_no: '',
            note: '',
            slip: null,
        });
    };

    const waNumber = (bankPayment.whatsapp || '94783356601').replace(/\D/g, '');
    const buildOrderWaUrl = (order) =>
        `https://wa.me/${waNumber}?text=${encodeURIComponent(
            `Hi ALTRIX Admin! I submitted a payment for Invoice Studio Plan: ${order.plan_name} (LKR ${order.amount_lkr}).\nBusiness: ${profile?.business_name}\nOrder #${order.id}${order.reference_no ? `\nRef: ${order.reference_no}` : ''}`,
        )}`;

    return (
        <>
            <Head title="Invoice Studio Plans & Quota" />

            <div className="mb-6 rounded-3xl bg-gradient-to-r from-[#041d3d] via-[#062852] to-[#0f6a5c] p-6 text-white shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-300">Current Subscription</div>
                        <h1 className="mt-1 text-2xl font-black">{quota?.plan_name}</h1>
                        <p className="mt-1 text-xs text-blue-100/85">
                            {quota?.is_unlimited
                                ? 'Included unlimited with your active ALTRIX POS subscription.'
                                : `${quota?.remaining ?? 0} remaining of ${quota?.invoice_limit ?? 3} invoices${quota?.expires_at ? ` · Expires ${quota.expires_at} (${quota.days_left >= 0 ? `${quota.days_left} days left` : 'Expired'})` : ''}`}
                        </p>
                    </div>
                    <Badge tone={quota?.can_issue ? 'brand' : 'danger'}>
                        {quota?.status?.toUpperCase() || 'ACTIVE'}
                    </Badge>
                </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {plans.map((plan) => {
                    const isCurrent = quota?.plan_code === plan.code;
                    return (
                        <div
                            key={plan.code}
                            className={`flex flex-col justify-between rounded-3xl p-6 transition ${
                                plan.featured
                                    ? 'bg-gradient-to-b from-[#041d3d] to-[#08305a] text-white shadow-xl ring-2 ring-amber-400/70'
                                    : 'border border-line bg-surface text-ink shadow-xs'
                            }`}
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-base font-extrabold">{plan.name}</h3>
                                    {plan.badge && (
                                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${plan.featured ? 'bg-amber-400 text-slate-950' : 'bg-brand-50 text-brand-700'}`}>
                                            {plan.badge}
                                        </span>
                                    )}
                                </div>

                                <div className="mt-4 flex items-baseline gap-1">
                                    <span className="text-xs font-bold opacity-75">LKR</span>
                                    <span className="tabular text-3xl font-black">{Number(plan.price_lkr).toLocaleString()}</span>
                                    <span className="text-xs opacity-75">{plan.duration_days ? `/ ${plan.duration_days} days` : ''}</span>
                                </div>
                                <div className={`mt-1 text-xs font-bold ${plan.featured ? 'text-emerald-300' : 'text-brand-600'}`}>
                                    {plan.invoice_limit.toLocaleString()} Invoices
                                </div>
                                <p className={`mt-2 text-xs ${plan.featured ? 'text-blue-100/80' : 'text-ink-soft'}`}>{plan.description}</p>

                                <ul className="mt-5 space-y-2 text-xs">
                                    {(plan.features || []).map((feat) => (
                                        <li key={feat} className="flex items-start gap-2">
                                            <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${plan.featured ? 'bg-emerald-400 text-slate-950' : 'bg-brand-50 text-brand-700'}`}>
                                                ✓
                                            </span>
                                            <span>{feat}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="mt-6">
                                {plan.price_lkr === 0 ? (
                                    <div className="rounded-full border border-line/50 py-2.5 text-center text-xs font-bold opacity-70">
                                        {isCurrent ? 'Current Starter Plan' : 'Starter Pack'}
                                    </div>
                                ) : (
                                    <Button
                                        variant={plan.featured ? 'accent' : 'primary'}
                                        className="w-full"
                                        disabled={!bankPayment.available}
                                        onClick={() => openOrderModal(plan)}
                                    >
                                        {isCurrent ? 'Renew 30 Days' : 'Activate Plan'} →
                                    </Button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Bank Transfer Details Card */}
            <Card title="Bank Transfer / LankaQR Payment Instructions" className="mt-6">
                {!bankPayment.available ? (
                    <p className="text-sm text-ink-soft">Payments are not open now. Please try again later.</p>
                ) : (
                <div className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                        <div className="font-bold uppercase text-ink-soft">Bank</div>
                        <div className="mt-0.5 text-sm font-extrabold text-ink">{bankPayment.bank_name}</div>
                    </div>
                    <div>
                        <div className="font-bold uppercase text-ink-soft">Account Name</div>
                        <div className="mt-0.5 text-sm font-extrabold text-ink">{bankPayment.account_name}</div>
                    </div>
                    <div>
                        <div className="font-bold uppercase text-ink-soft">Account Number</div>
                        <div className="mt-0.5 font-mono text-sm font-black text-brand-700">{bankPayment.account_number}</div>
                    </div>
                    <div>
                        <div className="font-bold uppercase text-ink-soft">Branch</div>
                        <div className="mt-0.5 text-sm font-extrabold text-ink">{bankPayment.branch}</div>
                    </div>
                </div>
                )}
            </Card>

            {/* Order History */}
            {orders.length > 0 && (
                <Card title="Your Payment Requests & Renewal History" className="mt-6" padded={false}>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">Order</th>
                                    <th className="px-4 py-3">Plan</th>
                                    <th className="px-4 py-3">Reference</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {orders.map((order) => (
                                    <tr key={order.id}>
                                        <td className="px-4 py-3 font-mono font-bold">#{order.id} · {order.created_at?.slice(0, 10)}</td>
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-ink">{order.plan_name}</div>
                                            <div className="text-ink-soft">{money(order.amount_lkr, 'LKR')} · {order.invoice_limit} inv / {order.duration_days}d</div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div>{order.reference_no || '—'}</div>
                                            {order.admin_note && <div className="text-[11px] text-ink-soft">Admin: {order.admin_note}</div>}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Badge tone={order.status === 'approved' ? 'brand' : order.status === 'rejected' ? 'danger' : 'warn'}>
                                                {order.status}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            {order.status === 'pending' && (
                                                <a
                                                    href={buildOrderWaUrl(order)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                                                >
                                                    💬 Notify on WhatsApp
                                                </a>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            <Modal
                open={Boolean(selectedPlan)}
                onClose={() => setSelectedPlan(null)}
                title={selectedPlan ? `Activate ${selectedPlan.name} — LKR ${Number(selectedPlan.price_lkr).toLocaleString()}` : ''}
            >
                {selectedPlan && (
                    <form
                        className="space-y-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post('/invoice-studio/plans/order', {
                                forceFormData: true,
                                onSuccess: () => setSelectedPlan(null),
                            });
                        }}
                    >
                        <div className="rounded-xl border border-line bg-paper/60 p-3 text-xs">
                            <div className="font-bold text-ink">{selectedPlan.invoice_limit} Customized Invoices · {selectedPlan.duration_days} Days</div>
                            <div className="mt-1 text-ink-soft">
                                Transfer <strong>LKR {Number(selectedPlan.price_lkr).toLocaleString()}</strong> to <strong>{bankPayment.bank_name}</strong> ({bankPayment.account_number}) and upload your payment slip below.
                            </div>
                        </div>

                        <Field label="Bank Reference / Transaction ID" error={form.errors.reference_no}>
                            <Input
                                value={form.data.reference_no}
                                onChange={(e) => form.setData('reference_no', e.target.value)}
                                placeholder="e.g. TXN-20261225-001"
                            />
                        </Field>

                        <Field label="Upload Payment Slip (PNG / JPG · Max 4MB)" error={form.errors.slip}>
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => form.setData('slip', e.target.files?.[0] || null)}
                                className="w-full rounded-xl border border-line bg-white p-2 text-xs"
                            />
                        </Field>

                        <Field label="Note (optional)" error={form.errors.note}>
                            <Input
                                value={form.data.note}
                                onChange={(e) => form.setData('note', e.target.value)}
                                placeholder="e.g. Transferred via Commercial Bank online app"
                            />
                        </Field>

                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="secondary" onClick={() => setSelectedPlan(null)}>Cancel</Button>
                            <Button type="submit" disabled={form.processing}>
                                {form.processing ? 'Submitting…' : 'Submit Payment Request'}
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>
        </>
    );
}

Plans.layout = (page) => <InvoiceStudioLayout>{page}</InvoiceStudioLayout>;
