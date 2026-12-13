import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Pagination, Select, Table } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money } from '../../../lib/util';

export default function CustomersIndex({ customers, filters }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const isPharmacy = Boolean(tenant?.features?.includes('pharmacy'));
    const loyalty = Boolean(tenant?.features?.includes('loyalty'));
    const [search, setSearch] = useState(filters.search ?? '');
    const [adding, setAdding] = useState(false);

    const form = useForm({
        name: '',
        phone: '',
        age: '',
        gender: '',
        nic_no: '',
        allergies: '',
        chronic_conditions: '',
        next_refill_date: '',
        credit_limit: '',
    });

    return (
        <>
            <Head title={isPharmacy ? t('Patients / Customers') : t('Customers')} />
            <PageHeader
                title={isPharmacy ? t('Patients / Customers') : t('Customers')}
                subtitle={isPharmacy ? t('Patient medical profiles, allergy alerts, refill tracking, and credit accounts.') : undefined}
                actions={<Button onClick={() => setAdding(true)}>+ {isPharmacy ? t('Add Patient') : t('Add customer')}</Button>}
            />
            <Card padded={false}>
                <form
                    className="border-b border-line p-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        router.get('/pos/customers', { search }, { preserveState: true });
                    }}
                >
                    <Input className="max-w-xs" placeholder={t('Name, phone, or NIC')} value={search} onChange={(e) => setSearch(e.target.value)} />
                </form>
                <Table
                    head={[
                        t('Name'),
                        t('Phone'),
                        ...(isPharmacy ? [t('Allergies / Conditions'), t('Next Refill')] : []),
                        ...(loyalty ? [{ label: t('Points'), right: true }] : []),
                        { label: t('Credit limit'), right: true },
                        { label: t('Balance owed'), right: true },
                    ]}
                    empty={customers.data.length === 0 && <Empty>{t('No customers yet.')}</Empty>}
                >
                    {customers.data.map((customer) => (
                        <tr key={customer.id} className="hover:bg-paper">
                            <td className="px-4 py-2.5">
                                <Link href={`/pos/customers/${customer.id}`} className="font-semibold text-brand-700 hover:underline">
                                    {customer.name}
                                </Link>
                                {isPharmacy && (customer.age || customer.gender) && (
                                    <div className="text-xs capitalize text-ink-soft">
                                        {customer.age ? `${customer.age} yrs` : ''} {customer.gender || ''}
                                    </div>
                                )}
                            </td>
                            <td className="px-4 py-2.5 text-xs">
                                <div>{customer.phone || '—'}</div>
                                {customer.nic_no && <div className="text-ink-soft">{customer.nic_no}</div>}
                            </td>
                            {isPharmacy && (
                                <>
                                    <td className="px-4 py-2.5 text-xs">
                                        {customer.allergies && (
                                            <div className="mb-1">
                                                <Badge tone="danger">{t('Allergy')}: {customer.allergies}</Badge>
                                            </div>
                                        )}
                                        <div className="text-ink-soft">{customer.chronic_conditions || '—'}</div>
                                    </td>
                                    <td className="px-4 py-2.5 text-xs">{customer.next_refill_date?.slice(0, 10) || '—'}</td>
                                </>
                            )}
                            {loyalty && <td className="tabular px-4 py-2.5 text-right">{customer.loyalty_points}</td>}
                            <td className="tabular px-4 py-2.5 text-right">{money(customer.credit_limit, tenant?.currency)}</td>
                            <td className="tabular px-4 py-2.5 text-right">
                                {Number(customer.balance) > 0 ? <Badge tone="warn">{money(customer.balance, tenant?.currency)}</Badge> : money(0, tenant?.currency)}
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={customers.links} />

            <Modal open={adding} title={isPharmacy ? t('Add Patient') : t('Add customer')} onClose={() => setAdding(false)}>
                <form
                    className="space-y-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post('/pos/customers', { onSuccess: () => (setAdding(false), form.reset()) });
                    }}
                >
                    <Field label={t('Name')} error={form.errors.name}>
                        <Input autoFocus value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Phone')} error={form.errors.phone}>
                            <Input value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                        </Field>
                        <Field label={t('Credit limit')} error={form.errors.credit_limit}>
                            <Input type="number" min="0" value={form.data.credit_limit} onChange={(e) => form.setData('credit_limit', e.target.value)} />
                        </Field>
                    </div>
                    {isPharmacy && (
                        <>
                            <div className="grid grid-cols-3 gap-2">
                                <Field label={t('Age')}>
                                    <Input type="number" min="0" max="130" value={form.data.age} onChange={(e) => form.setData('age', e.target.value)} />
                                </Field>
                                <Field label={t('Gender')}>
                                    <Select value={form.data.gender} onChange={(e) => form.setData('gender', e.target.value)}>
                                        <option value="">—</option>
                                        <option value="male">{t('Male')}</option>
                                        <option value="female">{t('Female')}</option>
                                        <option value="other">{t('Other')}</option>
                                    </Select>
                                </Field>
                                <Field label={t('NIC No')}>
                                    <Input value={form.data.nic_no} onChange={(e) => form.setData('nic_no', e.target.value)} />
                                </Field>
                            </div>
                            <Field label={t('Allergies')} hint={t('e.g. Penicillin, Sulfa drugs')}>
                                <Input value={form.data.allergies} onChange={(e) => form.setData('allergies', e.target.value)} />
                            </Field>
                            <Field label={t('Chronic Conditions')} hint={t('e.g. Diabetes, Hypertension')}>
                                <Input value={form.data.chronic_conditions} onChange={(e) => form.setData('chronic_conditions', e.target.value)} />
                            </Field>
                            <Field label={t('Next Refill Date')}>
                                <Input type="date" value={form.data.next_refill_date} onChange={(e) => form.setData('next_refill_date', e.target.value)} />
                            </Field>
                        </>
                    )}
                    <Button type="submit" className="w-full" disabled={form.processing}>
                        {t('Save')}
                    </Button>
                </form>
            </Modal>
        </>
    );
}
