import { Head, usePage } from '@inertiajs/react';
import { Button, Card, Empty, PageHeader, Pagination, Table } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money } from '../../../lib/util';

export default function GrnIndex({ grns }) {
    const { t } = useT();
    const { tenant } = usePage().props;

    return (
        <>
            <Head title={t('Goods Received')} />
            <PageHeader title={t('Goods Received')} actions={<Button href="/inventory/grns/create">+ {t('Receive stock')}</Button>} />
            <Card padded={false}>
                <Table
                    head={[t('GRN'), t('Date'), t('Supplier'), t('Supplier invoice'), { label: t('Items'), right: true }, { label: t('Total'), right: true }]}
                    empty={grns.data.length === 0 && <Empty>{t('No GRNs yet.')}</Empty>}
                >
                    {grns.data.map((grn) => (
                        <tr key={grn.id}>
                            <td className="px-4 py-2.5 font-semibold">{grn.grn_no}</td>
                            <td className="px-4 py-2.5 text-ink-soft">{new Date(grn.created_at).toLocaleString('en-GB')}</td>
                            <td className="px-4 py-2.5">{grn.supplier?.name ?? '—'}</td>
                            <td className="px-4 py-2.5">{grn.supplier_invoice ?? '—'}</td>
                            <td className="tabular px-4 py-2.5 text-right">{grn.items_count}</td>
                            <td className="tabular px-4 py-2.5 text-right">{money(grn.total, tenant.currency)}</td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={grns.links} />
        </>
    );
}
