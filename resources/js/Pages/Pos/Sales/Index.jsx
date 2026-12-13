import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Card, Empty, Input, PageHeader, Pagination, Table } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money } from '../../../lib/util';

export default function SalesIndex({ sales, filters }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [date, setDate] = useState(filters.date ?? '');

    const apply = (next) => router.get('/pos/sales', { search, date, ...next }, { preserveState: true, replace: true });

    return (
        <>
            <Head title={t('Sales')} />
            <PageHeader title={t('Sales')} />
            <Card padded={false}>
                <form
                    className="flex flex-wrap gap-2 border-b border-line p-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        apply({});
                    }}
                >
                    <Input className="max-w-xs" placeholder={t('Invoice number')} value={search} onChange={(e) => setSearch(e.target.value)} />
                    <Input
                        type="date"
                        className="max-w-[11rem]"
                        value={date}
                        onChange={(e) => {
                            setDate(e.target.value);
                            apply({ date: e.target.value });
                        }}
                    />
                </form>
                <Table
                    head={[t('Invoice'), t('Date'), t('Cashier'), t('Customer'), t('Type'), { label: t('Total'), right: true }]}
                    empty={sales.data.length === 0 && <Empty>{t('No sales found.')}</Empty>}
                >
                    {sales.data.map((sale) => (
                        <tr key={sale.id} className="hover:bg-paper">
                            <td className="px-4 py-2.5">
                                <Link href={`/pos/sales/${sale.id}`} className="font-semibold text-brand-700 hover:underline">
                                    {sale.invoice_no}
                                </Link>
                                {sale.status === 'voided' && (
                                    <span className="ml-2">
                                        <Badge tone="danger">{t('Voided')}</Badge>
                                    </span>
                                )}
                                {sale.offline_ref && (
                                    <span className="ml-2">
                                        <Badge tone="warn">{t('Offline')}</Badge>
                                    </span>
                                )}
                            </td>
                            <td className="px-4 py-2.5 text-ink-soft">{new Date(sale.created_at).toLocaleString('en-GB')}</td>
                            <td className="px-4 py-2.5">{sale.user?.name}</td>
                            <td className="px-4 py-2.5">{sale.customer?.name ?? '—'}</td>
                            <td className="px-4 py-2.5 capitalize">{t(sale.order_type)}</td>
                            <td className="tabular px-4 py-2.5 text-right font-semibold">{money(sale.total, tenant?.currency)}</td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={sales.links} />
        </>
    );
}
