import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import DesignPreview from '../../Components/DesignPreview';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader } from '../../Components/ui';
import AppLayout from '../../Layouts/AppLayout';
import InvoiceStudioLayout from '../../Layouts/InvoiceStudioLayout';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

function BuyForm({ design, bankPayment, onDone }) {
    const { t } = useT();
    const form = useForm({ reference_no: '', slip: null });
    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(`/invoice-designs/${design.id}/order`, { forceFormData: true, preserveScroll: true, onSuccess: onDone });
            }}
        >
            <div className="rounded-xl bg-paper p-4 text-sm">
                <div>
                    {t('Pay')} <b>{money(design.price_lkr)}</b> {t('to this account, then send the proof.')}
                </div>
                <div className="mt-2 text-xs">
                    {[bankPayment.bank_name, bankPayment.branch].filter(Boolean).join(' · ')}
                    <br />
                    {bankPayment.account_name} · <b className="tabular">{bankPayment.account_number}</b>
                </div>
            </div>
            <Field label={t('Upload the payment slip')} error={form.errors.slip}>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="w-full text-sm" onChange={(e) => form.setData('slip', e.target.files?.[0] ?? null)} />
            </Field>
            <Field label={t('Or type the payment reference number')} error={form.errors.reference_no}>
                <Input maxLength={80} value={form.data.reference_no} onChange={(e) => form.setData('reference_no', e.target.value)} />
            </Field>
            <div className="flex justify-end">
                <Button type="submit" disabled={form.processing || (!form.data.reference_no && !form.data.slip)}>
                    {t('Send payment proof')}
                </Button>
            </div>
        </form>
    );
}

export default function Store({ mine = [], forSale = [], branding = {}, current, canBuy = false, bankPayment = {} }) {
    const { t } = useT();
    const [buying, setBuying] = useState(null);
    const [viewing, setViewing] = useState(null);

    // Only the design in use shows the user's own colour; the others look the way they are sold.
    const brandingFor = (design) => (current === design.key ? branding : { ...branding, primary_color: null });

    const card = (design, owned) => (
        <div key={design.id} className="flex flex-col rounded-2xl border border-line bg-surface p-3">
            <button type="button" className="flex justify-center" onClick={() => setViewing({ ...design, owned })} aria-label={`${t('View')} ${design.name}`}>
                <DesignPreview design={design.design} branding={brandingFor(design)} width={230} watermarkText={owned ? null : t('PREVIEW')} />
            </button>
            <div className="mt-3 flex items-start justify-between gap-2">
                <div className="font-bold">{design.name}</div>
                {design.is_private ? <Badge tone="violet">{t('Made for you')}</Badge> : !owned && <b className="tabular text-sm">{design.price_lkr > 0 ? money(design.price_lkr) : t('Free')}</b>}
            </div>
            {design.description && <p className="mt-1 text-xs text-ink-soft">{design.description}</p>}
            {!owned && design.last_order?.status === 'rejected' && (
                <p className="mt-1 text-xs font-semibold text-danger-600">
                    {t('Payment not approved.')} {design.last_order.admin_note}
                </p>
            )}
            {canBuy && (
                <div className="mt-auto pt-3">
                    {owned ? (
                        <Button size="sm" className="w-full" disabled={current === design.key} onClick={() => router.post(`/invoice-designs/${design.id}/use`, {}, { preserveScroll: true })}>
                            {current === design.key ? `✓ ${t('In use')}` : t('Use this design')}
                        </Button>
                    ) : design.last_order?.status === 'pending' ? (
                        <Button size="sm" variant="secondary" className="w-full" disabled>
                            {t('Waiting for payment approval')}
                        </Button>
                    ) : design.price_lkr > 0 && !bankPayment.available ? (
                        <Button size="sm" variant="secondary" className="w-full" disabled>
                            {t('Payments are not open now')}
                        </Button>
                    ) : (
                        <Button
                            size="sm"
                            variant="accent"
                            className="w-full"
                            onClick={() => (design.price_lkr > 0 ? setBuying(design) : router.post(`/invoice-designs/${design.id}/order`, {}, { preserveScroll: true }))}
                        >
                            {design.price_lkr > 0 ? t('Buy') : t('Get for free')}
                        </Button>
                    )}
                </div>
            )}
        </div>
    );

    const grid = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-4';
    return (
        <>
            <Head title={t('Invoice Designs')} />
            <PageHeader title={t('Invoice Designs')} subtitle={t('Shown with your own logo and details. Designs are used for A4 invoices.')} />

            {mine.length > 0 && (
                <section className="mb-8">
                    <h2 className="mb-3 text-base font-extrabold">{t('My designs')}</h2>
                    <div className={grid}>{mine.map((design) => card(design, true))}</div>
                </section>
            )}
            <section>
                <h2 className="mb-3 text-base font-extrabold">{t('Design store')}</h2>
                {forSale.length > 0 ? (
                    <div className={grid}>{forSale.map((design) => card(design, false))}</div>
                ) : (
                    <Card>
                        <Empty>{t('No new designs right now.')}</Empty>
                    </Card>
                )}
            </section>

            <Modal open={buying !== null} onClose={() => setBuying(null)} title={`${t('Buy')} · ${buying?.name}`}>
                {buying && <BuyForm design={buying} bankPayment={bankPayment} onDone={() => setBuying(null)} />}
            </Modal>
            <Modal open={viewing !== null} onClose={() => setViewing(null)} title={viewing?.name} wide>
                {viewing && (
                    <div className="flex justify-center overflow-x-auto">
                        <DesignPreview design={viewing.design} branding={brandingFor(viewing)} width={680} watermarkText={viewing.owned ? null : t('PREVIEW')} />
                    </div>
                )}
            </Modal>
        </>
    );
}

// Shops keep the POS menu; Invoice Studio users keep theirs.
function StoreLayout({ children }) {
    const Layout = usePage().props.tenant ? AppLayout : InvoiceStudioLayout;
    return <Layout>{children}</Layout>;
}

Store.layout = (page) => <StoreLayout>{page}</StoreLayout>;
