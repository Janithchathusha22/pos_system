import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useMemo, useRef, useState } from 'react';
import PrintPortal from '../../Components/PrintPortal';
import Receipt, { defaultInvoiceHeading } from '../../Components/Receipt';
import { Button, Card, Checkbox, Field, Input, PageHeader, Select, TrilingualInput } from '../../Components/ui';
import { downloadElementAsPdf, downloadElementAsPng } from '../../lib/downloadInvoice';
import { useT } from '../../lib/i18n';
import { findDesign } from '../../lib/invoiceDesign';

const FALLBACK_SWATCHES = ['#0f6a5c', '#0f172a', '#1d4ed8', '#4338ca', '#7c3aed', '#be123c', '#9f1239', '#b45309', '#d97706', '#047857', '#0e7490', '#334155'];

export default function InvoiceCustomizer({
    settings,
    invoiceTemplates = [],
    invoiceHeaderStyles = [],
    invoiceColorPalettes = [],
}) {
    const { t } = useT();
    const { auth, translations, locale, branch } = usePage().props;
    const isOwner = Boolean(auth?.user?.is_owner || auth?.user?.roles?.includes?.('owner'));
    const previewRef = useRef(null);
    const [downloading, setDownloading] = useState(null);
    const savedInv = settings.invoice_settings ?? {};
    const defaultHeading = defaultInvoiceHeading(settings.industry, Number(settings.vat_rate) > 0);

    const form = useForm({
        receipt_width: settings.receipt_width ?? 80,
        receipt_header: settings.receipt_header ?? { en: '', si: '', ta: '' },
        receipt_footer: settings.receipt_footer ?? { en: '', si: '', ta: '' },
        invoice_settings: {
            heading: savedInv.heading ?? defaultHeading,
            subheading: savedInv.subheading ?? '',
            address: savedInv.address ?? (branch?.address ?? ''),
            email: savedInv.email ?? '',
            layout: savedInv.layout ?? (Number(settings.receipt_width) === 58 ? 'thermal_58' : 'a4'),
            template: savedInv.template ?? 'modern',
            header_style: savedInv.header_style ?? 'solid',
            accent_color: savedInv.accent_color ?? '#0f6a5c',
            secondary_color: savedInv.secondary_color ?? '#f0fdfa',
            bank_details: savedInv.bank_details ?? '',
            terms: savedInv.terms ?? '',
            show_logo: savedInv.show_logo ?? true,
            show_header_image: savedInv.show_header_image ?? true,
            show_bank_details: savedInv.show_bank_details ?? true,
            show_cashier: savedInv.show_cashier ?? true,
            show_customer: savedInv.show_customer ?? true,
            show_signature: savedInv.show_signature ?? true,
        },
    });

    const { data, setData, errors, processing } = form;
    const inv = data.invoice_settings;
    const setInv = (patch) => setData('invoice_settings', { ...inv, ...patch });

    const swatches = invoiceColorPalettes.length > 0 ? invoiceColorPalettes.map((p) => p.hex) : FALLBACK_SWATCHES;
    const templatesList = invoiceTemplates.length > 0
        ? invoiceTemplates
        : [
            { key: 'classic', name: 'Classic Pro', desc: 'Crisp bordered table & top accent bar.' },
            { key: 'modern', name: 'Modern Banner', desc: 'Colored header banner & rounded summary.' },
            { key: 'studio', name: 'Creative Studio', desc: 'Highlights wide cover banner photo.' },
            { key: 'minimal', name: 'Minimal Executive', desc: 'Clean editorial layout with subtle accents.' },
            { key: 'bold', name: 'Bold Corporate', desc: 'Strong left stripe & high-contrast block.' },
        ];
    const headerStylesList = invoiceHeaderStyles.length > 0
        ? invoiceHeaderStyles
        : [
            { key: 'solid', name: 'Solid Color' },
            { key: 'soft', name: 'Soft Tint' },
            { key: 'dark', name: 'Midnight Dark' },
            { key: 'minimal', name: 'Clean White' },
        ];

    const headingPresets = [
        defaultHeading,
        'TAX INVOICE',
        'SALES INVOICE',
        'CASH RECEIPT',
        'OFFICIAL INVOICE',
        'ESTIMATE / QUOTATION',
    ];

    const previewTenant = useMemo(() => ({
        ...settings,
        receipt_width: inv.layout === 'thermal_58' ? 58 : 80,
        receipt_header: data.receipt_header,
        receipt_footer: data.receipt_footer,
        invoice_settings: {
            ...inv,
            design: findDesign(invoiceTemplates, inv.template),
            header_image_path: settings.invoice_settings?.header_image_path ?? null,
            signature_image_path: settings.invoice_settings?.signature_image_path ?? null,
        },
    }), [settings, data.receipt_header, data.receipt_footer, inv, invoiceTemplates]);

    const sampleSale = useMemo(() => ({
        invoice_no: 'INV-2612-0042',
        created_at: new Date().toISOString(),
        locale: settings.default_locale || locale,
        cashier: auth?.user?.name || 'Cashier',
        branch: branch || { name: 'Main Branch', address: inv.address },
        customer: { name: 'Kasun Perera', phone: '077 123 4567' },
        status: 'completed',
        items: [
            { name: { en: 'Sample Product / Item' }, unit_name: 'pcs', quantity: 2, unit_price: 4500, discount: 0, line_total: 9000 },
            { name: { en: 'Setup & Warranty Service' }, unit_name: 'pcs', quantity: 1, unit_price: 2500, discount: 0, line_total: 2500 },
        ],
        subtotal: 11500,
        discount: 0,
        service_charge: 0,
        vat: 0,
        sscl: 0,
        total: 11500,
        payments: [{ method: 'cash', amount: 12000 }],
        change: 500,
    }), [settings.default_locale, locale, auth?.user?.name, branch, inv.address]);

    const uploadImage = (endpoint, payload) => {
        router.post(endpoint, payload, { forceFormData: true, preserveScroll: true });
    };

    const removeImage = (endpoint, payload = {}) => {
        router.delete(endpoint, { data: payload, preserveScroll: true });
    };

    const handleDownload = async (type) => {
        if (!previewRef.current || downloading) return;
        setDownloading(type);
        try {
            const name = `sample-${settings.name || 'invoice'}-${inv.layout}`;
            if (type === 'pdf') {
                await downloadElementAsPdf(previewRef.current, name, inv.layout);
            } else {
                await downloadElementAsPng(previewRef.current, name);
            }
        } finally {
            setDownloading(null);
        }
    };

    return (
        <>
            <Head title={t('Invoice Customizer')} />
            <PageHeader
                title={t('Shop Invoice Customizer')}
                subtitle={t('Customize your shop logo, header banner image, signature, header text, templates & colors.')}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" href="/invoice-designs">
                            {t('Get more designs')}
                        </Button>
                        <Button type="button" variant="secondary" href="/settings/shop">
                            {t('Shop Settings')}
                        </Button>
                        <Button type="button" variant="secondary" disabled={Boolean(downloading)} onClick={() => handleDownload('png')}>
                            {downloading === 'png' ? t('Preparing…') : `🖼 ${t('Download PNG')}`}
                        </Button>
                        <Button type="button" variant="accent" disabled={Boolean(downloading)} onClick={() => handleDownload('pdf')}>
                            {downloading === 'pdf' ? t('Preparing…') : `⬇ ${t('Download PDF')}`}
                        </Button>
                        <Button type="button" variant="primary" onClick={() => window.print()}>
                            🖨 {t('Test Print Sample')}
                        </Button>
                    </div>
                }
            />

            {!isOwner && (
                <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
                    {t('Only the shop owner can save changes or upload invoice images.')}
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-12">
                {/* Left Controls */}
                <div className="space-y-4 lg:col-span-7">
                    {/* 1. Images */}
                    <Card title={`1. ${t('Upload Invoice Images (Logo, Header Banner & Signature)')}`}>
                        <div className="grid gap-3 sm:grid-cols-3">
                            {/* Logo */}
                            <div className="rounded-2xl border border-line bg-paper/50 p-3.5">
                                <div className="mb-2 flex h-20 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-white">
                                    {settings.logo_path ? (
                                        <img src={settings.logo_path} alt={settings.name} className="max-h-full max-w-full object-contain p-1.5" />
                                    ) : (
                                        <span className="text-[10px] font-bold uppercase text-ink-soft">SHOP LOGO</span>
                                    )}
                                </div>
                                <div className="text-xs font-bold text-ink">{t('Shop Logo')}</div>
                                <div className="mb-2 text-[10.5px] text-ink-soft">{t('A4 & Thermal · Max 2MB')}</div>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    disabled={!isOwner}
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) uploadImage('/settings/shop/logo', { logo: file });
                                    }}
                                    className="w-full text-[11px] text-ink-soft"
                                />
                                {settings.logo_path && isOwner && (
                                    <Button size="sm" variant="ghost" className="mt-1.5" onClick={() => removeImage('/settings/shop/logo')}>
                                        {t('Remove')}
                                    </Button>
                                )}
                            </div>

                            {/* Header Banner */}
                            <div className="rounded-2xl border border-line bg-paper/50 p-3.5">
                                <div className="mb-2 flex h-20 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-white">
                                    {settings.invoice_settings?.header_image_path ? (
                                        <img src={settings.invoice_settings.header_image_path} alt="Header Banner" className="h-full w-full object-cover" />
                                    ) : (
                                        <span className="text-[10px] font-bold uppercase text-ink-soft">HEADER BANNER</span>
                                    )}
                                </div>
                                <div className="text-xs font-bold text-ink">{t('Header Banner Image')}</div>
                                <div className="mb-2 text-[10.5px] text-ink-soft">{t('Wide image for A4 header')}</div>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    disabled={!isOwner}
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) uploadImage('/settings/shop/invoice-image', { type: 'header', image: file });
                                    }}
                                    className="w-full text-[11px] text-ink-soft"
                                />
                                {settings.invoice_settings?.header_image_path && isOwner && (
                                    <Button size="sm" variant="ghost" className="mt-1.5" onClick={() => removeImage('/settings/shop/invoice-image', { type: 'header' })}>
                                        {t('Remove')}
                                    </Button>
                                )}
                            </div>

                            {/* Signature / Stamp */}
                            <div className="rounded-2xl border border-line bg-paper/50 p-3.5">
                                <div className="mb-2 flex h-20 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-white">
                                    {settings.invoice_settings?.signature_image_path ? (
                                        <img src={settings.invoice_settings.signature_image_path} alt="Signature" className="max-h-full max-w-full object-contain p-1.5" />
                                    ) : (
                                        <span className="text-[10px] font-bold uppercase text-ink-soft">SIGN / STAMP</span>
                                    )}
                                </div>
                                <div className="text-xs font-bold text-ink">{t('Signature / Stamp PNG')}</div>
                                <div className="mb-2 text-[10.5px] text-ink-soft">{t('Above signature line')}</div>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    disabled={!isOwner}
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) uploadImage('/settings/shop/invoice-image', { type: 'signature', image: file });
                                    }}
                                    className="w-full text-[11px] text-ink-soft"
                                />
                                {settings.invoice_settings?.signature_image_path && isOwner && (
                                    <Button size="sm" variant="ghost" className="mt-1.5" onClick={() => removeImage('/settings/shop/invoice-image', { type: 'signature' })}>
                                        {t('Remove')}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </Card>

                    <form
                        className="space-y-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.put('/settings/invoice-customizer', { preserveScroll: true });
                        }}
                    >
                        <fieldset disabled={!isOwner} className="space-y-4">
                            {/* 2. Header Customization */}
                            <Card title={`2. ${t('Header Text, Style & Branding')}`}>
                                <div className="space-y-4">
                                    <Field label={t('Custom Invoice Heading')} error={errors['invoice_settings.heading']}>
                                        <Input
                                            value={inv.heading}
                                            placeholder={defaultHeading}
                                            onChange={(e) => setInv({ heading: e.target.value })}
                                        />
                                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                                            {headingPresets.map((preset) => (
                                                <button
                                                    key={preset}
                                                    type="button"
                                                    onClick={() => setInv({ heading: preset })}
                                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                                        inv.heading === preset
                                                            ? 'border-brand-600 bg-brand-50 text-brand-700'
                                                            : 'border-line bg-paper text-ink-soft hover:border-brand-500'
                                                    }`}
                                                >
                                                    {preset}
                                                </button>
                                            ))}
                                        </div>
                                    </Field>

                                    <Field label={t('Shop Tagline / Sub-heading')} error={errors['invoice_settings.subheading']}>
                                        <Input
                                            value={inv.subheading}
                                            placeholder="e.g. Authorized Gaming PC & Laptop Specialists"
                                            onChange={(e) => setInv({ subheading: e.target.value })}
                                        />
                                    </Field>

                                    <div>
                                        <div className="mb-1 text-xs font-semibold text-ink-soft">{t('Header Title')} (EN / සිං / தமிழ்)</div>
                                        <TrilingualInput
                                            value={data.receipt_header}
                                            onChange={(value) => setData('receipt_header', value)}
                                            errors={errors}
                                            errorKey="receipt_header"
                                        />
                                    </div>

                                    <div>
                                        <div className="mb-1.5 text-xs font-semibold text-ink-soft">{t('Header Style')}</div>
                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                            {headerStylesList.map((hs) => (
                                                <button
                                                    key={hs.key}
                                                    type="button"
                                                    onClick={() => setInv({ header_style: hs.key })}
                                                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                                                        inv.header_style === hs.key
                                                            ? 'border-brand-600 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20'
                                                            : 'border-line bg-white text-ink-soft hover:border-brand-400'
                                                    }`}
                                                >
                                                    {hs.name}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-5 pt-1">
                                        <Checkbox label={t('Show Logo')} checked={inv.show_logo} onChange={(e) => setInv({ show_logo: e.target.checked })} />
                                        <Checkbox label={t('Show Header Banner')} checked={inv.show_header_image} onChange={(e) => setInv({ show_header_image: e.target.checked })} />
                                    </div>
                                </div>
                            </Card>

                            {/* 3. Layout, Templates & Colors */}
                            <Card title={`3. ${t('Layout, Template & Accent Color')}`}>
                                <div className="space-y-4">
                                    <div>
                                        <div className="mb-1.5 text-xs font-semibold text-ink-soft">{t('Default Print Layout')}</div>
                                        <div className="grid grid-cols-3 gap-2">
                                            {[
                                                { key: 'a4', label: t('A4 Invoice') },
                                                { key: 'thermal_80', label: `80mm ${t('Thermal')}` },
                                                { key: 'thermal_58', label: `58mm ${t('Thermal')}` },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.key}
                                                    type="button"
                                                    onClick={() => {
                                                        setData((prev) => ({
                                                            ...prev,
                                                            receipt_width: opt.key === 'thermal_58' ? 58 : 80,
                                                            invoice_settings: { ...prev.invoice_settings, layout: opt.key },
                                                        }));
                                                    }}
                                                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                                                        inv.layout === opt.key
                                                            ? 'border-slate-900 bg-slate-900 text-white'
                                                            : 'border-line bg-white text-ink-soft hover:border-brand-400'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <div className="mb-1.5 text-xs font-semibold text-ink-soft">{t('A4 Template Design')}</div>
                                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                            {templatesList.map((tpl) => (
                                                <button
                                                    key={tpl.key}
                                                    type="button"
                                                    onClick={() => setInv({ template: tpl.key })}
                                                    className={`rounded-xl border p-2.5 text-left transition ${
                                                        inv.template === tpl.key
                                                            ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-500/20'
                                                            : 'border-line bg-white hover:border-brand-400'
                                                    }`}
                                                >
                                                    <div className="text-xs font-extrabold text-ink">{tpl.name}</div>
                                                    {tpl.desc && <div className="mt-0.5 text-[10px] leading-snug text-ink-soft">{tpl.desc}</div>}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <Field label={t('Accent Color (Select Preset or Any Custom Hex)')}>
                                        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
                                            {swatches.map((hex) => (
                                                <button
                                                    key={hex}
                                                    type="button"
                                                    onClick={() => setInv({ accent_color: hex })}
                                                    className={`size-6 rounded-full border-2 transition ${
                                                        inv.accent_color === hex ? 'scale-110 border-ink ring-2 ring-brand-500/30' : 'border-white'
                                                    }`}
                                                    style={{ backgroundColor: hex }}
                                                    title={hex}
                                                />
                                            ))}
                                            <input
                                                type="color"
                                                value={inv.accent_color || '#0f6a5c'}
                                                onChange={(e) => setInv({ accent_color: e.target.value })}
                                                className="h-7 w-9 cursor-pointer rounded border border-line bg-white p-0.5"
                                            />
                                            <span className="font-mono text-xs font-bold text-ink-soft">{inv.accent_color}</span>
                                        </div>
                                    </Field>
                                </div>
                            </Card>

                            {/* 4. Contact, Bank, Terms & Footer */}
                            <Card title={`4. ${t('Contact Info, Bank Details, Terms & Footer')}`}>
                                <div className="space-y-3">
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <Field label={t('Invoice Shop Address')} error={errors['invoice_settings.address']}>
                                            <Input
                                                value={inv.address}
                                                placeholder="No. 42, Galle Road, Colombo 03"
                                                onChange={(e) => setInv({ address: e.target.value })}
                                            />
                                        </Field>
                                        <Field label={t('Email / Website')} error={errors['invoice_settings.email']}>
                                            <Input
                                                value={inv.email}
                                                placeholder="sales@yourshop.lk"
                                                onChange={(e) => setInv({ email: e.target.value })}
                                            />
                                        </Field>
                                    </div>

                                    <Field label={t('Bank / Payment Details (optional)')} error={errors['invoice_settings.bank_details']}>
                                        <textarea
                                            rows={2}
                                            value={inv.bank_details}
                                            onChange={(e) => setInv({ bank_details: e.target.value })}
                                            placeholder="e.g. Commercial Bank · Acc: 8001234567 · Branch: Colombo 03"
                                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                                        />
                                    </Field>

                                    <Field label={t('Terms & Conditions')} error={errors['invoice_settings.terms']}>
                                        <textarea
                                            rows={2}
                                            value={inv.terms}
                                            onChange={(e) => setInv({ terms: e.target.value })}
                                            placeholder="e.g. Warranty valid only with original invoice. No cash refunds."
                                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                                        />
                                    </Field>

                                    <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-line bg-paper/40 p-3 sm:grid-cols-4">
                                        <Checkbox label={t('Show Cashier')} checked={inv.show_cashier} onChange={(e) => setInv({ show_cashier: e.target.checked })} />
                                        <Checkbox label={t('Show Customer')} checked={inv.show_customer} onChange={(e) => setInv({ show_customer: e.target.checked })} />
                                        <Checkbox label={t('Show Bank Details')} checked={inv.show_bank_details} onChange={(e) => setInv({ show_bank_details: e.target.checked })} />
                                        <Checkbox label={t('Signature Lines')} checked={inv.show_signature} onChange={(e) => setInv({ show_signature: e.target.checked })} />
                                    </div>

                                    <div>
                                        <div className="mb-1 text-xs font-semibold text-ink-soft">{t('Footer')} (EN / සිං / தமிழ்)</div>
                                        <TrilingualInput
                                            value={data.receipt_footer}
                                            onChange={(value) => setData('receipt_footer', value)}
                                            errors={errors}
                                            errorKey="receipt_footer"
                                        />
                                    </div>
                                </div>
                            </Card>
                        </fieldset>

                        {isOwner && (
                            <div className="flex justify-end">
                                <Button type="submit" size="lg" disabled={processing}>
                                    {processing ? t('Saving…') : `💾 ${t('Save Invoice Design')}`}
                                </Button>
                            </div>
                        )}
                    </form>
                </div>

                {/* Right Sticky Live Preview */}
                <div className="lg:col-span-5">
                    <div className="sticky top-20">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-ink-soft">{t('Live Invoice Preview')}</span>
                            <div className="flex items-center gap-1.5">
                                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-ink-soft ring-1 ring-line">
                                    {inv.layout === 'a4' ? `A4 · ${templatesList.find((tpl) => tpl.key === inv.template)?.name ?? inv.template}` : inv.layout === 'thermal_58' ? '58mm Thermal' : '80mm Thermal'}
                                </span>
                                <Button size="sm" variant="secondary" disabled={Boolean(downloading)} onClick={() => handleDownload('png')}>
                                    {downloading === 'png' ? '…' : 'PNG'}
                                </Button>
                                <Button size="sm" variant="primary" disabled={Boolean(downloading)} onClick={() => handleDownload('pdf')}>
                                    {downloading === 'pdf' ? '…' : '⬇ PDF'}
                                </Button>
                            </div>
                        </div>
                        <div className="max-h-[760px] overflow-auto rounded-2xl border border-line bg-slate-200 p-3 shadow-inner">
                            <div className={inv.layout === 'a4' ? 'origin-top-left w-[794px] scale-[0.58]' : 'origin-top scale-[0.76]'}>
                                <div ref={previewRef} className="inline-block bg-white">
                                    <Receipt
                                        forPrint
                                        sale={sampleSale}
                                        tenant={previewTenant}
                                        dictionary={translations}
                                        locale={settings.default_locale || locale}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <PrintPortal>
                <Receipt
                    forPrint
                    sale={sampleSale}
                    tenant={previewTenant}
                    dictionary={translations}
                    locale={settings.default_locale || locale}
                />
            </PrintPortal>
        </>
    );
}
