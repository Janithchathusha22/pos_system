import { Head, Link, usePage } from '@inertiajs/react';
import { Badge, Button, Card, Empty, PageHeader, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

export default function SupplierPayables({ suppliers, unpaidGrns, totalPayable }) {
    const { t } = useT();
    const { tenant } = usePage().props;

    return (
        <>
            <Head title={t('Supplier Payables')} />
            <PageHeader
                title={t('Supplier Payables')}
                subtitle={t('Outstanding distributor credit balances and unpaid GRN invoices.')}
                actions={
                    <>
                        <Button href="/inventory/suppliers" variant="secondary">{t('Manage Suppliers')}</Button>
                        <a
                            href="/reports/supplier-payables?export=csv"
                            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                        >
                            ⬇ {t('Export Excel (CSV)')}
                        </a>
                        <Button variant="secondary" onClick={() => window.print()}>{t('Print')}</Button>
                    </>
                }
            />

            <div className="mb-4 rounded-xl border border-line border-l-4 border-l-danger-600 bg-surface p-4">
                <div className="text-xs font-medium text-ink-soft">{t('Total Payable to Distributors')}</div>
                <div className="tabular mt-1 text-2xl font-bold text-danger-600">{money(totalPayable, tenant?.currency)}</div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card title={t('Balances by Supplier')} padded={false}>
                    <Table
                        head={[t('Supplier'), t('Credit Days'), { label: t('Balance Due'), right: true }]}
                        empty={suppliers.length === 0 && <Empty>{t('No suppliers found.')}</Empty>}
                    >
                        {suppliers.map((s) => (
                            <tr key={s.id}>
                                <td className="px-4 py-2.5">
                                    <div className="font-semibold">{s.name}</div>
                                    <div className="text-xs text-ink-soft">{s.company_name || ''}</div>
                                </td>
                                <td className="px-4 py-2.5 text-xs">{s.credit_days ?? 30}d</td>
                                <td className="tabular px-4 py-2.5 text-right font-semibold text-danger-600">
                                    {money(s.balance_due, tenant?.currency)}
                                </td>
                            </tr>
                        ))}
                    </Table>
                </Card>

                <Card title={t('Unpaid / Partial GRNs')} padded={false}>
                    <Table
                        head={[t('GRN No'), t('Supplier'), t('Due Date'), t('Status'), { label: t('Total'), right: true }]}
                        empty={unpaidGrns.length === 0 && <Empty>{t('All GRNs are paid.')}</Empty>}
                    >
                        {unpaidGrns.map((g) => (
                            <tr key={g.id}>
                                <td className="px-4 py-2.5 font-semibold">{g.grn_no}</td>
                                <td className="px-4 py-2.5 text-xs">{g.supplier?.name || '—'}</td>
                                <td className="px-4 py-2.5 text-xs">{g.due_date || '—'}</td>
                                <td className="px-4 py-2.5">
                                    <Badge tone={g.payment_status === 'partial' ? 'warn' : 'danger'}>{t(g.payment_status || 'unpaid')}</Badge>
                                </td>
                                <td className="tabular px-4 py-2.5 text-right font-semibold">{money(g.total, tenant?.currency)}</td>
                            </tr>
                        ))}
                    </Table>
                </Card>
            </div>
        </>
    );
}
