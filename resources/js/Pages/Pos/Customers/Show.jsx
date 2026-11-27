import { Head, useForm, usePage } from '@inertiajs/react';
import { Badge, Button, Card, Empty, Field, Input, PageHeader, Table } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money } from '../../../lib/util';

export default function CustomerShow({ customer, ledger }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const form = useForm({ amount: '', note: '' });

    return (
        <>
            <Head title={customer.name} />
            <PageHeader
                title={customer.name}
                subtitle={customer.phone}
                actions={
                    <Button variant="secondary" href="/pos/customers">
                        ← {t('Customers')}
                    </Button>
                }
            />
            <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
                <div className="space-y-4">
                    <Card>
                        <div className="text-xs text-ink-soft">{t('Balance owed')}</div>
                        <div className="tabular text-3xl font-bold">{money(customer.balance, tenant.currency)}</div>
                        <div className="mt-2 text-sm text-ink-soft">
                            {t('Credit limit')}: {Number(customer.credit_limit) > 0 ? money(customer.credit_limit, tenant.currency) : t('No limit')}
                        </div>
                        {tenant.features.includes('loyalty') && (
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
                                form.post(`/pos/customers/${customer.id}/repay`, { onSuccess: () => form.reset() });
                            }}
                        >
                            <Field label={t('Amount')} error={form.errors.amount}>
                                <Input type="number" min="0" step="any" value={form.data.amount} onChange={(e) => form.setData('amount', e.target.value)} />
                            </Field>
                            <Field label={t('Note')}>
                                <Input value={form.data.note} onChange={(e) => form.setData('note', e.target.value)} />
                            </Field>
                            <Button type="submit" className="w-full" disabled={form.processing}>
                                {t('Save repayment')}
                            </Button>
                        </form>
                    </Card>
                </div>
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
        </>
    );
}
