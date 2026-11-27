import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Pagination, Table } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money } from '../../../lib/util';

export default function CustomersIndex({ customers, filters }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [adding, setAdding] = useState(false);
    const form = useForm({ name: '', phone: '', credit_limit: '' });
    const loyalty = tenant.features.includes('loyalty');

    return (
        <>
            <Head title={t('Customers')} />
            <PageHeader title={t('Customers')} actions={<Button onClick={() => setAdding(true)}>+ {t('Add customer')}</Button>} />
            <Card padded={false}>
                <form
                    className="border-b border-line p-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        router.get('/pos/customers', { search }, { preserveState: true });
                    }}
                >
                    <Input className="max-w-xs" placeholder={t('Name or phone')} value={search} onChange={(e) => setSearch(e.target.value)} />
                </form>
                <Table
                    head={[t('Name'), t('Phone'), ...(loyalty ? [{ label: t('Points'), right: true }] : []), { label: t('Credit limit'), right: true }, { label: t('Balance owed'), right: true }]}
                    empty={customers.data.length === 0 && <Empty>{t('No customers yet.')}</Empty>}
                >
                    {customers.data.map((customer) => (
                        <tr key={customer.id} className="hover:bg-paper">
                            <td className="px-4 py-2.5">
                                <Link href={`/pos/customers/${customer.id}`} className="font-semibold text-brand-700 hover:underline">
                                    {customer.name}
                                </Link>
                            </td>
                            <td className="px-4 py-2.5">{customer.phone}</td>
                            {loyalty && <td className="tabular px-4 py-2.5 text-right">{customer.loyalty_points}</td>}
                            <td className="tabular px-4 py-2.5 text-right">{money(customer.credit_limit, tenant.currency)}</td>
                            <td className="tabular px-4 py-2.5 text-right">
                                {Number(customer.balance) > 0 ? <Badge tone="warn">{money(customer.balance, tenant.currency)}</Badge> : money(0, tenant.currency)}
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={customers.links} />

            <Modal open={adding} title={t('Add customer')} onClose={() => setAdding(false)}>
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
                    <Field label={t('Phone')} error={form.errors.phone}>
                        <Input value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                    </Field>
                    <Field label={t('Credit limit')} hint={t('0 = no limit')} error={form.errors.credit_limit}>
                        <Input type="number" min="0" value={form.data.credit_limit} onChange={(e) => form.setData('credit_limit', e.target.value)} />
                    </Field>
                    <Button type="submit" className="w-full" disabled={form.processing}>
                        {t('Save')}
                    </Button>
                </form>
            </Modal>
        </>
    );
}
