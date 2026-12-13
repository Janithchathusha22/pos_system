import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Table } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money } from '../../../lib/util';

function whatsappUrl(phone, patientName, shopName) {
    if (!phone) return null;
    const digits = phone.replace(/\D/g, '');
    const intl = digits.startsWith('0') ? `94${digits.slice(1)}` : digits;
    const text = encodeURIComponent(
        `ආයුබෝවන් ${patientName}, ${shopName} වෙතින් මතක් කිරීමකි: ඔබේ මාසික ඖෂධ නැවත ලබාගැනීමේ දිනය ළඟයි. (Friendly refill reminder from ${shopName})`,
    );
    return `https://wa.me/${intl}?text=${text}`;
}

export default function CustomerShow({ customer, ledger, prescriptions = [] }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const isPharmacy = Boolean(tenant?.features?.includes('pharmacy'));
    const [editing, setEditing] = useState(false);
    const [rxPreview, setRxPreview] = useState(null);
    const repayForm = useForm({ amount: '', note: '' });

    const editForm = useForm({
        name: customer.name ?? '',
        phone: customer.phone ?? '',
        age: customer.age ?? '',
        gender: customer.gender ?? '',
        nic_no: customer.nic_no ?? '',
        allergies: customer.allergies ?? '',
        chronic_conditions: customer.chronic_conditions ?? '',
        next_refill_date: customer.next_refill_date ? String(customer.next_refill_date).slice(0, 10) : '',
        credit_limit: customer.credit_limit ?? 0,
    });

    const waLink = isPharmacy ? whatsappUrl(customer.phone, customer.name, tenant?.name ?? 'Pharmacy') : null;

    return (
        <>
            <Head title={customer.name} />
            <PageHeader
                title={customer.name}
                subtitle={[customer.phone, customer.nic_no].filter(Boolean).join(' · ')}
                actions={
                    <>
                        <Button variant="secondary" href="/pos/customers">
                            ← {isPharmacy ? t('Patients / Customers') : t('Customers')}
                        </Button>
                        {waLink && (
                            <a
                                href={waLink}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-10 items-center justify-center rounded-lg border border-brand-500/40 bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100"
                            >
                                WhatsApp {t('Refill Reminder')}
                            </a>
                        )}
                        <Button onClick={() => setEditing(true)}>{t('Edit')}</Button>
                    </>
                }
            />

            <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
                <div className="space-y-4">
                    {isPharmacy && (
                        <Card title={t('Medical Profile')}>
                            <dl className="space-y-2.5 text-sm">
                                <div className="flex justify-between">
                                    <dt className="text-ink-soft">{t('Age / Gender')}</dt>
                                    <dd className="font-medium capitalize">
                                        {[customer.age ? `${customer.age} yrs` : null, customer.gender].filter(Boolean).join(' · ') || '—'}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-ink-soft">{t('Allergies')}</dt>
                                    <dd className="mt-1">
                                        {customer.allergies ? (
                                            <Badge tone="danger">⚠ {customer.allergies}</Badge>
                                        ) : (
                                            <span className="text-xs text-ink-soft">{t('None recorded')}</span>
                                        )}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-ink-soft">{t('Chronic Conditions')}</dt>
                                    <dd className="mt-0.5 font-medium">{customer.chronic_conditions || '—'}</dd>
                                </div>
                                <div className="flex justify-between border-t border-line pt-2">
                                    <dt className="text-ink-soft">{t('Next Refill')}</dt>
                                    <dd className="font-semibold text-brand-700">
                                        {customer.next_refill_date ? String(customer.next_refill_date).slice(0, 10) : '—'}
                                    </dd>
                                </div>
                            </dl>
                        </Card>
                    )}

                    <Card>
                        <div className="text-xs text-ink-soft">{t('Balance owed')}</div>
                        <div className="tabular text-3xl font-bold">{money(customer.balance, tenant?.currency)}</div>
                        <div className="mt-2 text-sm text-ink-soft">
                            {t('Credit limit')}: {Number(customer.credit_limit) > 0 ? money(customer.credit_limit, tenant?.currency) : t('No limit')}
                        </div>
                        {tenant?.features?.includes('loyalty') && (
                            <div className="mt-1 text-sm text-ink-soft">
                                {t('Points')}: {customer.loyalty_points}
                            </div>
                        )}
                    </Card>

                    <Card title={t('Record repayment')}>
                        <form
                            className="space-y-3"
                            onSubmit={(event) => {
                                event.preventDefault();
                                repayForm.post(`/pos/customers/${customer.id}/repay`, { onSuccess: () => repayForm.reset() });
                            }}
                        >
                            <Field label={t('Amount')} error={repayForm.errors.amount}>
                                <Input type="number" min="0" step="any" value={repayForm.data.amount} onChange={(e) => repayForm.setData('amount', e.target.value)} />
                            </Field>
                            <Field label={t('Note')}>
                                <Input value={repayForm.data.note} onChange={(e) => repayForm.setData('note', e.target.value)} />
                            </Field>
                            <Button type="submit" className="w-full" disabled={repayForm.processing}>
                                {t('Save repayment')}
                            </Button>
                        </form>
                    </Card>
                </div>

                <div className="space-y-4">
                    {isPharmacy && (
                        <Card title={t('Prescription (Rx) History')} padded={false}>
                            <Table
                                head={[t('Date'), t('Doctor & SLMC'), t('Notes'), t('Invoices'), t('Rx Image')]}
                                empty={prescriptions.length === 0 && <Empty>{t('No prescriptions recorded for this patient yet.')}</Empty>}
                            >
                                {prescriptions.map((rx) => (
                                    <tr key={rx.id}>
                                        <td className="px-4 py-2.5 text-xs text-ink-soft">{new Date(rx.created_at).toLocaleDateString('en-GB')}</td>
                                        <td className="px-4 py-2.5 text-xs">
                                            <div className="font-semibold">{rx.doctor?.name || rx.doctor_name_manual || '—'}</div>
                                            <div className="text-ink-soft">{rx.slmc_no || rx.doctor?.slmc_reg_no || ''}</div>
                                        </td>
                                        <td className="px-4 py-2.5 text-xs text-ink-soft">{rx.notes || '—'}</td>
                                        <td className="px-4 py-2.5 text-xs">
                                            {rx.sales?.length > 0
                                                ? rx.sales.map((s) => (
                                                      <Link key={s.id} href={`/pos/sales/${s.id}`} className="mr-2 font-semibold text-brand-600 hover:underline">
                                                          {s.invoice_no}
                                                      </Link>
                                                  ))
                                                : '—'}
                                        </td>
                                        <td className="px-4 py-2.5 text-xs">
                                            {rx.image_path ? (
                                                <button type="button" onClick={() => setRxPreview(rx.image_path)} className="font-semibold text-brand-600 hover:underline">
                                                    {t('View')}
                                                </button>
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        </Card>
                    )}

                    <Card title={t('Khata ledger')} padded={false}>
                        <Table
                            head={[t('Date'), t('Note'), t('Type'), { label: t('Amount'), right: true }, { label: t('Balance'), right: true }]}
                            empty={ledger.length === 0 && <Empty>{t('No ledger entries.')}</Empty>}
                        >
                            {ledger.map((entry) => (
                                <tr key={entry.id}>
                                    <td className="px-4 py-2.5 text-ink-soft">{new Date(entry.created_at).toLocaleString('en-GB')}</td>
                                    <td className="px-4 py-2.5">{entry.note}</td>
                                    <td className="px-4 py-2.5">
                                        <Badge tone={entry.type === 'debit' ? 'warn' : 'brand'}>{entry.type === 'debit' ? t('Credit sale') : t('Payment')}</Badge>
                                    </td>
                                    <td className="tabular px-4 py-2.5 text-right">{money(entry.amount, '')}</td>
                                    <td className="tabular px-4 py-2.5 text-right font-semibold">{money(entry.balance_after, '')}</td>
                                </tr>
                            ))}
                        </Table>
                    </Card>
                </div>
            </div>

            <Modal open={editing} title={isPharmacy ? t('Edit Patient Profile') : t('Edit customer')} onClose={() => setEditing(false)}>
                <form
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        editForm.put(`/pos/customers/${customer.id}`, { onSuccess: () => setEditing(false) });
                    }}
                >
                    <Field label={t('Name')} error={editForm.errors.name}>
                        <Input value={editForm.data.name} onChange={(e) => editForm.setData('name', e.target.value)} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Phone')} error={editForm.errors.phone}>
                            <Input value={editForm.data.phone} onChange={(e) => editForm.setData('phone', e.target.value)} />
                        </Field>
                        <Field label={t('Credit limit')} error={editForm.errors.credit_limit}>
                            <Input type="number" min="0" value={editForm.data.credit_limit} onChange={(e) => editForm.setData('credit_limit', e.target.value)} />
                        </Field>
                    </div>
                    {isPharmacy && (
                        <>
                            <div className="grid grid-cols-3 gap-2">
                                <Field label={t('Age')}>
                                    <Input type="number" min="0" max="130" value={editForm.data.age} onChange={(e) => editForm.setData('age', e.target.value)} />
                                </Field>
                                <Field label={t('Gender')}>
                                    <Select value={editForm.data.gender} onChange={(e) => editForm.setData('gender', e.target.value)}>
                                        <option value="">—</option>
                                        <option value="male">{t('Male')}</option>
                                        <option value="female">{t('Female')}</option>
                                        <option value="other">{t('Other')}</option>
                                    </Select>
                                </Field>
                                <Field label={t('NIC No')}>
                                    <Input value={editForm.data.nic_no} onChange={(e) => editForm.setData('nic_no', e.target.value)} />
                                </Field>
                            </div>
                            <Field label={t('Allergies')}>
                                <Input value={editForm.data.allergies} onChange={(e) => editForm.setData('allergies', e.target.value)} />
                            </Field>
                            <Field label={t('Chronic Conditions')}>
                                <Input value={editForm.data.chronic_conditions} onChange={(e) => editForm.setData('chronic_conditions', e.target.value)} />
                            </Field>
                            <Field label={t('Next Refill Date')}>
                                <Input type="date" value={editForm.data.next_refill_date} onChange={(e) => editForm.setData('next_refill_date', e.target.value)} />
                            </Field>
                        </>
                    )}
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setEditing(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={editForm.processing}>{t('Save')}</Button>
                    </div>
                </form>
            </Modal>

            <Modal open={Boolean(rxPreview)} title={t('Prescription Image')} onClose={() => setRxPreview(null)} wide>
                {rxPreview && <img src={rxPreview} alt="Prescription" className="mx-auto max-h-[70vh] rounded-lg object-contain" />}
            </Modal>
        </>
    );
}
