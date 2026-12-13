import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { Button, Card, Empty, Field, Input, PageHeader, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

export function ReportLines({ report, currency, t }) {
    const rows = [
        [t('Sales count'), report.sales_count, false],
        [t('Voided'), report.voided_count, false],
        [t('Gross sales'), report.gross],
        [t('Discounts'), report.discount],
        [t('Service Charge'), report.service_charge],
        [t('VAT'), report.vat],
        ['SSCL', report.sscl],
        ...Object.entries(report.by_method ?? {}).map(([method, total]) => [`${t('Payments')} · ${t(method)}`, total]),
        [t('Opening float'), report.opening_float],
        [t('Cash in'), report.cash_in],
        [t('Cash out'), report.cash_out],
    ];
    return (
        <dl className="tabular divide-y divide-line text-sm">
            {rows.map(([label, value, isMoney = true]) => (
                <div key={label} className="flex justify-between py-2">
                    <dt className="text-ink-soft">{label}</dt>
                    <dd>{isMoney ? money(value, currency) : value}</dd>
                </div>
            ))}
            <div className="flex justify-between py-2 text-base font-bold">
                <dt>{t('Expected cash in drawer')}</dt>
                <dd>{money(report.expected_cash, currency)}</dd>
            </div>
            {report.variance !== undefined && (
                <div className={`flex justify-between py-2 font-semibold ${report.variance < 0 ? 'text-danger-600' : 'text-brand-700'}`}>
                    <dt>{t('Variance')}</dt>
                    <dd>{money(report.variance, currency)}</dd>
                </div>
            )}
        </dl>
    );
}

export default function Shift({ shift, report, history }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const openForm = useForm({ opening_float: '' });
    const cashForm = useForm({ direction: 'out', amount: '' });
    const closeForm = useForm({ counted_cash: '' });

    return (
        <>
            <Head title={t('Shift')} />
            <PageHeader title={t('Shift')} subtitle={shift ? `${t('Opened')} ${new Date(shift.opened_at).toLocaleString('en-GB')}` : t('No open shift')} />

            {!shift ? (
                <Card title={t('Open shift')} className="max-w-md">
                    <form
                        className="space-y-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            openForm.post('/pos/shift');
                        }}
                    >
                        <Field label={t('Opening cash float')} error={openForm.errors.opening_float || openForm.errors.shift}>
                            <Input type="number" min="0" step="any" autoFocus value={openForm.data.opening_float} onChange={(e) => openForm.setData('opening_float', e.target.value)} />
                        </Field>
                        <Button type="submit" className="w-full" disabled={openForm.processing}>
                            {t('Open shift')}
                        </Button>
                    </form>
                </Card>
            ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                    <Card title={t('X report (live)')}>
                        <ReportLines report={report} currency={tenant?.currency} t={t} />
                    </Card>
                    <div className="space-y-4">
                        <Card title={t('Cash drop / payout')}>
                            <form
                                className="flex gap-2"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    cashForm.post('/pos/shift/cash', { onSuccess: () => cashForm.reset('amount') });
                                }}
                            >
                                <Select className="w-32" value={cashForm.data.direction} onChange={(e) => cashForm.setData('direction', e.target.value)}>
                                    <option value="out">{t('Cash out')}</option>
                                    <option value="in">{t('Cash in')}</option>
                                </Select>
                                <Input type="number" min="0" step="any" value={cashForm.data.amount} onChange={(e) => cashForm.setData('amount', e.target.value)} />
                                <Button type="submit" variant="secondary" disabled={cashForm.processing}>
                                    {t('Record')}
                                </Button>
                            </form>
                        </Card>
                        <Card title={t('Close shift (Z report)')}>
                            <form
                                className="space-y-3"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    closeForm.post('/pos/shift/close');
                                }}
                            >
                                <Field label={t('Counted cash in drawer')} error={closeForm.errors.counted_cash}>
                                    <Input type="number" min="0" step="any" value={closeForm.data.counted_cash} onChange={(e) => closeForm.setData('counted_cash', e.target.value)} />
                                </Field>
                                <Button type="submit" variant="danger" className="w-full" disabled={closeForm.processing}>
                                    {t('Close shift')}
                                </Button>
                            </form>
                        </Card>
                    </div>
                </div>
            )}

            <Card title={t('Closed shifts')} padded={false} className="mt-6">
                <Table
                    head={[t('Cashier'), t('Closed'), { label: t('Expected'), right: true }, { label: t('Counted'), right: true }, '']}
                    empty={history.length === 0 && <Empty>{t('No closed shifts yet.')}</Empty>}
                >
                    {history.map((row) => (
                        <tr key={row.id}>
                            <td className="px-4 py-2.5">{row.user?.name}</td>
                            <td className="px-4 py-2.5 text-ink-soft">{new Date(row.closed_at).toLocaleString('en-GB')}</td>
                            <td className="tabular px-4 py-2.5 text-right">{money(row.expected_cash, tenant?.currency)}</td>
                            <td className="tabular px-4 py-2.5 text-right">{money(row.counted_cash, tenant?.currency)}</td>
                            <td className="px-4 py-2.5 text-right">
                                <Link href={`/pos/shifts/${row.id}`} className="font-semibold text-brand-700 hover:underline">
                                    {t('Z report')}
                                </Link>
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
        </>
    );
}
