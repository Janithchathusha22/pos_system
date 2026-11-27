import { Head, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import Receipt from '../../../Components/Receipt';
import { Badge, Button, Card, Field, Input, Modal, PageHeader } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money } from '../../../lib/util';

export default function SaleShow({ sale }) {
    const { t } = useT();
    const { tenant, translations, locales, locale } = usePage().props;
    const [printLocale, setPrintLocale] = useState(sale.locale || locale);
    const [voiding, setVoiding] = useState(false);
    const form = useForm({ pin: '', reason: '' });

    return (
        <>
            <Head title={sale.invoice_no} />
            <PageHeader
                title={sale.invoice_no}
                subtitle={new Date(sale.created_at).toLocaleString('en-GB')}
                actions={
                    <>
                        {sale.status === 'voided' && <Badge tone="danger">{t('Voided')}</Badge>}
                        <Button variant="secondary" href="/pos/sales">
                            ← {t('Sales')}
                        </Button>
                        <Button variant="secondary" onClick={() => window.print()}>
                            {t('Print receipt')}
                        </Button>
                        {sale.status === 'completed' && (
                            <Button variant="danger" onClick={() => setVoiding(true)}>
                                {t('Void sale')}
                            </Button>
                        )}
                    </>
                }
            />

            <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
                <Card title={t('Details')}>
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                        <Detail label={t('Cashier')} value={sale.cashier} />
                        <Detail label={t('Customer')} value={sale.customer?.name ?? t('Walk-in customer')} />
                        <Detail label={t('Type')} value={t(sale.order_type)} />
                        <Detail label={t('Total')} value={money(sale.total, tenant.currency)} />
                        <Detail label={t('Paid')} value={money(sale.paid, tenant.currency)} />
                        <Detail label={t('Payments')} value={sale.payments.map((p) => `${t(p.method)} ${money(p.amount, '')}`).join(', ')} />
                        {sale.offline_ref && <Detail label={t('Offline reference')} value={sale.offline_ref} />}
                        {sale.void_reason && <Detail label={t('Void reason')} value={sale.void_reason} />}
                    </dl>
                    <div className="mt-6">
                        <div className="mb-2 text-xs font-medium text-ink-soft">{t('Receipt language')}</div>
                        <div className="flex gap-2">
                            {Object.entries(locales).map(([code, label]) => (
                                <Button key={code} size="sm" variant={printLocale === code ? 'primary' : 'secondary'} onClick={() => setPrintLocale(code)}>
                                    <span lang={code}>{label}</span>
                                </Button>
                            ))}
                        </div>
                    </div>
                </Card>
                <div className="rounded-xl border border-line bg-white py-2 shadow-sm">
                    <Receipt sale={{ ...sale, locale: printLocale }} tenant={tenant} dictionary={translations} locale={printLocale} />
                </div>
            </div>

            <Modal open={voiding} title={t('Void sale')} onClose={() => setVoiding(false)}>
                <form
                    className="space-y-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post(`/pos/sales/${sale.id}/void`, { onSuccess: () => setVoiding(false) });
                    }}
                >
                    <p className="text-sm text-ink-soft">{t('Stock, credit and loyalty will be reversed. A manager PIN is required.')}</p>
                    <Field label={t('Reason')} error={form.errors.reason}>
                        <Input value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} autoFocus />
                    </Field>
                    <Field label={t('Manager PIN')} error={form.errors.pin || form.errors.sale}>
                        <Input type="password" inputMode="numeric" value={form.data.pin} onChange={(e) => form.setData('pin', e.target.value)} />
                    </Field>
                    <Button type="submit" variant="danger" className="w-full" disabled={form.processing}>
                        {t('Confirm void')}
                    </Button>
                </form>
            </Modal>
        </>
    );
}

function Detail({ label, value }) {
    return (
        <div>
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="font-medium">{value}</dd>
        </div>
    );
}
