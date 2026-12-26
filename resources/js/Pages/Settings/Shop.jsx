import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import PrintPortal from '../../Components/PrintPortal';
import Receipt, { defaultInvoiceHeading } from '../../Components/Receipt';
import { Button, Card, Checkbox, Field, Input, PageHeader, Select, TrilingualInput } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { findDesign } from '../../lib/invoiceDesign';

const DEFAULT_ACCENT_SWATCHES = ['#0f6a5c', '#0f172a', '#1d4ed8', '#4338ca', '#7c3aed', '#be123c', '#9f1239', '#b45309', '#d97706', '#047857', '#0e7490', '#334155'];

export default function ShopSettings({
    settings,
    featureLabels,
    dbDriver = 'sqlite',
    invoiceTemplates = [],
    invoiceHeaderStyles = [],
    invoiceColorPalettes = [],
}) {
    const { t } = useT();
    const { auth, locales, translations, locale, branch } = usePage().props;
    const [seeding, setSeeding] = useState(false);
    const [copiedPortal, setCopiedPortal] = useState(false);
    const shopPortalUrl = typeof window !== 'undefined' ? `${window.location.origin}/shop/${settings.id}/login` : `/shop/${settings.id}/login`;
    const isOwner = Boolean(auth?.user?.is_owner || auth?.user?.roles?.includes?.('owner'));
    const savedInv = settings.invoice_settings ?? {};
    const defaultHeading = defaultInvoiceHeading(settings.industry, Number(settings.vat_rate) > 0);
    const form = useForm({
        name: settings.name,
        phone: settings.phone ?? '',
        vat_number: settings.vat_number ?? '',
        pharmacy_license_no: settings.pharmacy_license_no ?? '',
        default_locale: settings.default_locale,
        vat_rate: settings.vat_rate,
        sscl_rate: settings.sscl_rate,
        service_charge_rate: settings.service_charge_rate,
        prices_include_tax: settings.prices_include_tax,
        receipt_width: settings.receipt_width,
        receipt_header: settings.receipt_header ?? { en: '', si: '', ta: '' },
        receipt_footer: settings.receipt_footer ?? { en: '', si: '', ta: '' },
        invoice_settings: {
            heading: savedInv.heading ?? defaultHeading,
            subheading: savedInv.subheading ?? '',
            address: savedInv.address ?? (branch?.address ?? ''),
            email: savedInv.email ?? '',
            layout: savedInv.layout ?? (Number(settings.receipt_width) === 58 ? 'thermal_58' : 'thermal_80'),
            template: savedInv.template ?? 'classic',
            header_style: savedInv.header_style ?? 'solid',
            accent_color: savedInv.accent_color ?? '#0f6a5c',
            bank_details: savedInv.bank_details ?? '',
            terms: savedInv.terms ?? '',
            show_logo: savedInv.show_logo ?? true,
            show_header_image: savedInv.show_header_image ?? true,
            show_bank_details: savedInv.show_bank_details ?? true,
            show_cashier: savedInv.show_cashier ?? true,
            show_customer: savedInv.show_customer ?? true,
            show_signature: savedInv.show_signature ?? false,
            header_image_path: savedInv.header_image_path ?? null,
            signature_image_path: savedInv.signature_image_path ?? null,
        },
        features: settings.features ?? [],
    });
    const { data, setData, errors } = form;
    const inv = data.invoice_settings;
    const setInv = (patch) => setData('invoice_settings', { ...inv, ...patch });

    const previewTenant = useMemo(() => ({
        ...settings,
        name: data.name || settings.name,
        phone: data.phone,
        vat_number: data.vat_number,
        pharmacy_license_no: data.pharmacy_license_no,
        vat_rate: data.vat_rate,
        sscl_rate: data.sscl_rate,
        service_charge_rate: data.service_charge_rate,
        prices_include_tax: data.prices_include_tax,
        receipt_width: inv.layout === 'thermal_58' ? 58 : 80,
        receipt_header: data.receipt_header,
        receipt_footer: data.receipt_footer,
        invoice_settings: {
            ...inv,
            design: findDesign(invoiceTemplates, inv.template),
            header_image_path: settings.invoice_settings?.header_image_path ?? inv.header_image_path,
            signature_image_path: settings.invoice_settings?.signature_image_path ?? inv.signature_image_path,
        },
    }), [settings, data, inv, invoiceTemplates]);

    const swatches = invoiceColorPalettes.length > 0 ? invoiceColorPalettes.map((p) => p.hex) : DEFAULT_ACCENT_SWATCHES;
    const templatesList = invoiceTemplates.length > 0
        ? invoiceTemplates
        : [
            { key: 'classic', name: 'Classic Pro' },
            { key: 'modern', name: 'Modern Banner' },
            { key: 'studio', name: 'Creative Studio' },
            { key: 'minimal', name: 'Minimal Executive' },
            { key: 'bold', name: 'Bold Corporate' },
        ];
    const headerStylesList = invoiceHeaderStyles.length > 0
        ? invoiceHeaderStyles
        : [
            { key: 'solid', name: 'Solid Color' },
            { key: 'soft', name: 'Soft Tint' },
            { key: 'dark', name: 'Midnight Dark' },
            { key: 'minimal', name: 'Clean White' },
        ];

    const sampleSale = useMemo(() => ({
        invoice_no: 'INV-2612-0042',
        created_at: new Date().toISOString(),
        locale: data.default_locale || locale,
        cashier: auth?.user?.name || 'Cashier',
        branch: branch || { name: 'Main Branch', address: inv.address },
        customer: { name: 'Kasun Perera', phone: '077 123 4567' },
        status: 'completed',
        items: [
            { name: { en: 'Sample Product / Service' }, unit_name: 'pcs', quantity: 2, unit_price: 2500, discount: 0, line_total: 5000 },
            { name: { en: 'Express Setup & Testing' }, unit_name: 'pcs', quantity: 1, unit_price: 1500, discount: 0, line_total: 1500 },
        ],
        subtotal: 6500,
        discount: 0,
        service_charge: 0,
        vat: 0,
        sscl: 0,
        total: 6500,
        payments: [{ method: 'cash', amount: 7000 }],
        change: 500,
    }), [data.default_locale, locale, auth?.user?.name, branch, inv.address]);

    const headingPresets = [defaultHeading, 'TAX INVOICE', 'SALES INVOICE', 'CASH RECEIPT', 'OFFICIAL INVOICE', 'ESTIMATE / QUOTATION'];

    const toggleFeature = (feature) =>
        setData('features', data.features.includes(feature) ? data.features.filter((f) => f !== feature) : [...data.features, feature]);

    return (
        <>
            <Head title={t('Shop Settings')} />
            <PageHeader title={t('Shop Settings')} subtitle={`${t('Industry preset')}: ${t(settings.industry)}`} />
            <form
                className="space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.put('/settings/shop', { preserveScroll: true });
                }}
            >
                <fieldset disabled={!isOwner} className="space-y-4">
                    <Card title={t('Shop profile')}>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Field label={t('Shop name')} error={errors.name}>
                                <Input value={data.name} onChange={(e) => setData('name', e.target.value)} />
                            </Field>
                            <Field label={t('Phone')}>
                                <Input value={data.phone} onChange={(e) => setData('phone', e.target.value)} />
                            </Field>
                            <Field label={t('VAT registration no.')}>
                                <Input value={data.vat_number} onChange={(e) => setData('vat_number', e.target.value)} />
                            </Field>
                            {data.features.includes('pharmacy') && (
                                <Field label={t('NMRA / Pharmacy License No.')}>
                                    <Input placeholder="NMRA/PH/2026/00142" value={data.pharmacy_license_no} onChange={(e) => setData('pharmacy_license_no', e.target.value)} />
                                </Field>
                            )}
                            <Field label={t('Default language')}>
                                <Select value={data.default_locale} onChange={(e) => setData('default_locale', e.target.value)}>
                                    {Object.entries(locales).map(([code, label]) => (
                                        <option key={code} value={code}>
                                            {label}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                        </div>
                    </Card>

                    <Card title={t('Taxes & charges (LKR)')}>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Field label={`${t('VAT')} %`} error={errors.vat_rate}>
                                <Input type="number" step="any" value={data.vat_rate} onChange={(e) => setData('vat_rate', e.target.value)} />
                            </Field>
                            <Field label="SSCL %" error={errors.sscl_rate}>
                                <Input type="number" step="any" value={data.sscl_rate} onChange={(e) => setData('sscl_rate', e.target.value)} />
                            </Field>
                            <Field label={`${t('Service Charge')} %`} error={errors.service_charge_rate}>
                                <Input type="number" step="any" value={data.service_charge_rate} onChange={(e) => setData('service_charge_rate', e.target.value)} />
                            </Field>
                        </div>
                        <div className="mt-4">
                            <Checkbox label={t('Selling prices already include taxes')} checked={data.prices_include_tax} onChange={(e) => setData('prices_include_tax', e.target.checked)} />
                        </div>
                    </Card>

                    <Card
                        title={t('Invoice & Receipt Designer (Custom Heading & Layout)')}
                        actions={
                            <div className="flex flex-wrap items-center gap-2">
                                <Button type="button" size="sm" variant="primary" href="/settings/invoice-customizer">
                                    ✨ {t('Open Full Invoice Customizer')} →
                                </Button>
                                <Button type="button" size="sm" variant="secondary" onClick={() => window.print()}>
                                    🖨 {t('Test Print Sample')}
                                </Button>
                            </div>
                        }
                    >
                        <div className="mb-5 grid gap-3 sm:grid-cols-3">
                            {/* Logo Upload */}
                            <div className="rounded-2xl border border-line bg-paper/50 p-3.5">
                                <div className="mb-2 flex items-center gap-3">
                                    {settings.logo_path ? (
                                        <img src={settings.logo_path} alt={settings.name} className="h-12 w-12 rounded-lg border border-line bg-white object-contain p-1" />
                                    ) : (
                                        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-dashed border-line bg-white text-[10px] font-bold text-ink-soft">
                                            LOGO
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-ink">{t('Shop Logo')}</div>
                                        <div className="text-[10.5px] text-ink-soft">{t('PNG / JPG · Max 2MB')}</div>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        disabled={!isOwner}
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            router.post('/settings/shop/logo', { logo: file }, { forceFormData: true, preserveScroll: true });
                                        }}
                                        className="w-full text-[11px] text-ink-soft"
                                    />
                                    {settings.logo_path && isOwner && (
                                        <Button size="sm" variant="ghost" onClick={() => router.delete('/settings/shop/logo', { preserveScroll: true })}>
                                            {t('Remove')}
                                        </Button>
                                    )}
                                </div>
                            </div>

                            {/* Header Banner Image Upload */}
                            <div className="rounded-2xl border border-line bg-paper/50 p-3.5">
                                <div className="mb-2 flex items-center gap-3">
                                    {settings.invoice_settings?.header_image_path ? (
                                        <img src={settings.invoice_settings.header_image_path} alt="Header Banner" className="h-12 w-16 rounded-lg border border-line bg-white object-cover" />
                                    ) : (
                                        <div className="grid h-12 w-16 shrink-0 place-items-center rounded-xl border border-dashed border-line bg-white text-[10px] font-bold text-ink-soft">
                                            BANNER
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-ink">{t('Header Banner Image')}</div>
                                        <div className="text-[10.5px] text-ink-soft">{t('Shown on A4 invoices')}</div>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        disabled={!isOwner}
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            router.post('/settings/shop/invoice-image', { type: 'header', image: file }, { forceFormData: true, preserveScroll: true });
                                        }}
                                        className="w-full text-[11px] text-ink-soft"
                                    />
                                    {settings.invoice_settings?.header_image_path && isOwner && (
                                        <Button size="sm" variant="ghost" onClick={() => router.delete('/settings/shop/invoice-image', { data: { type: 'header' }, preserveScroll: true })}>
                                            {t('Remove')}
                                        </Button>
                                    )}
                                </div>
                            </div>

                            {/* Signature / Stamp Upload */}
                            <div className="rounded-2xl border border-line bg-paper/50 p-3.5">
                                <div className="mb-2 flex items-center gap-3">
                                    {settings.invoice_settings?.signature_image_path ? (
                                        <img src={settings.invoice_settings.signature_image_path} alt="Signature" className="h-12 w-16 rounded-lg border border-line bg-white object-contain p-1" />
                                    ) : (
                                        <div className="grid h-12 w-16 shrink-0 place-items-center rounded-xl border border-dashed border-line bg-white text-[10px] font-bold text-ink-soft">
                                            SIGN
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-ink">{t('Signature / Stamp PNG')}</div>
                                        <div className="text-[10.5px] text-ink-soft">{t('Shown above signature line')}</div>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        disabled={!isOwner}
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            router.post('/settings/shop/invoice-image', { type: 'signature', image: file }, { forceFormData: true, preserveScroll: true });
                                        }}
                                        className="w-full text-[11px] text-ink-soft"
                                    />
                                    {settings.invoice_settings?.signature_image_path && isOwner && (
                                        <Button size="sm" variant="ghost" onClick={() => router.delete('/settings/shop/invoice-image', { data: { type: 'signature' }, preserveScroll: true })}>
                                            {t('Remove')}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="grid gap-6 lg:grid-cols-12">
                            <div className="space-y-4 lg:col-span-7">
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label={t('Default Print Layout')} error={errors['invoice_settings.layout']}>
                                        <Select
                                            value={inv.layout}
                                            onChange={(e) => {
                                                const nextLayout = e.target.value;
                                                setData((prev) => ({
                                                    ...prev,
                                                    receipt_width: nextLayout === 'thermal_58' ? 58 : 80,
                                                    invoice_settings: { ...prev.invoice_settings, layout: nextLayout },
                                                }));
                                            }}
                                        >
                                            <option value="thermal_80">80mm {t('Thermal Receipt')}</option>
                                            <option value="thermal_58">58mm {t('Thermal Receipt')}</option>
                                            <option value="a4">{t('A4 Invoice')}</option>
                                        </Select>
                                    </Field>

                                    <Field label={t('A4 Template Design')} error={errors['invoice_settings.template']}>
                                        <Select value={inv.template} onChange={(e) => setInv({ template: e.target.value })}>
                                            {templatesList.map((tpl) => (
                                                <option key={tpl.key} value={tpl.key}>{tpl.name}</option>
                                            ))}
                                        </Select>
                                    </Field>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label={t('Header Style')} error={errors['invoice_settings.header_style']}>
                                        <Select value={inv.header_style} onChange={(e) => setInv({ header_style: e.target.value })}>
                                            {headerStylesList.map((hs) => (
                                                <option key={hs.key} value={hs.key}>{hs.name}</option>
                                            ))}
                                        </Select>
                                    </Field>

                                    <Field label={t('Brand Accent Color (Any Color)')}>
                                        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-white px-2.5 py-1.5">
                                            {swatches.map((hex) => (
                                                <button
                                                    key={hex}
                                                    type="button"
                                                    onClick={() => setInv({ accent_color: hex })}
                                                    className={`size-5 rounded-full border-2 transition ${inv.accent_color === hex ? 'scale-110 border-ink ring-2 ring-brand-500/30' : 'border-white'}`}
                                                    style={{ backgroundColor: hex }}
                                                    title={hex}
                                                />
                                            ))}
                                            <input
                                                type="color"
                                                value={inv.accent_color || '#0f6a5c'}
                                                onChange={(e) => setInv({ accent_color: e.target.value })}
                                                title={t('Custom Color Picker')}
                                                className="h-6 w-8 cursor-pointer rounded border border-line bg-white p-0.5"
                                            />
                                        </div>
                                    </Field>
                                </div>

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

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label={t('Shop Tagline / Sub-heading')} error={errors['invoice_settings.subheading']}>
                                        <Input
                                            value={inv.subheading}
                                            placeholder="e.g. Authorized Gaming PC & Laptop Specialists"
                                            onChange={(e) => setInv({ subheading: e.target.value })}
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

                                <Field label={t('Invoice Shop Address')} error={errors['invoice_settings.address']}>
                                    <Input
                                        value={inv.address}
                                        placeholder="No. 42, Galle Road, Colombo 03"
                                        onChange={(e) => setInv({ address: e.target.value })}
                                    />
                                </Field>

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
                                        placeholder="e.g. Warranty valid only with original invoice & intact warranty seal. No cash refunds."
                                        className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                                    />
                                </Field>

                                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-line bg-paper/40 p-3 sm:grid-cols-3">
                                    <Checkbox label={t('Show Logo')} checked={inv.show_logo} onChange={(e) => setInv({ show_logo: e.target.checked })} />
                                    <Checkbox label={t('Show Banner')} checked={inv.show_header_image} onChange={(e) => setInv({ show_header_image: e.target.checked })} />
                                    <Checkbox label={t('Show Bank Details')} checked={inv.show_bank_details} onChange={(e) => setInv({ show_bank_details: e.target.checked })} />
                                    <Checkbox label={t('Show Cashier')} checked={inv.show_cashier} onChange={(e) => setInv({ show_cashier: e.target.checked })} />
                                    <Checkbox label={t('Show Customer')} checked={inv.show_customer} onChange={(e) => setInv({ show_customer: e.target.checked })} />
                                    <Checkbox label={t('Signature Lines')} checked={inv.show_signature} onChange={(e) => setInv({ show_signature: e.target.checked })} />
                                </div>

                                <div>
                                    <div className="mb-1 text-xs font-semibold text-ink-soft">{t('Header')} (EN / සිං / தமிழ்)</div>
                                    <TrilingualInput value={data.receipt_header} onChange={(value) => setData('receipt_header', value)} errors={errors} errorKey="receipt_header" />
                                </div>
                                <div>
                                    <div className="mb-1 text-xs font-semibold text-ink-soft">{t('Footer')} (EN / සිං / தமிழ்)</div>
                                    <TrilingualInput value={data.receipt_footer} onChange={(value) => setData('receipt_footer', value)} errors={errors} errorKey="receipt_footer" />
                                </div>
                            </div>

                            <div className="lg:col-span-5">
                                <div className="mb-2 flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase tracking-wider text-ink-soft">{t('Live Invoice Preview')}</span>
                                    <span className="rounded-full bg-paper px-2 py-0.5 text-[10.5px] font-semibold text-ink-soft ring-1 ring-line">
                                        {inv.layout === 'a4' ? 'A4 Invoice' : inv.layout === 'thermal_58' ? '58mm Thermal' : '80mm Thermal'}
                                    </span>
                                </div>
                                <div className="max-h-[600px] overflow-auto rounded-2xl border border-line bg-slate-100 p-3 shadow-inner">
                                    <div className={inv.layout === 'a4' ? 'origin-top-left scale-[0.55] w-[794px]' : 'origin-top scale-[0.72]'}>
                                        <Receipt
                                            forPrint
                                            sale={sampleSale}
                                            tenant={previewTenant}
                                            dictionary={translations}
                                            locale={data.default_locale || locale}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </Card>

                    <PrintPortal>
                        <Receipt
                            forPrint
                            sale={sampleSale}
                            tenant={previewTenant}
                            dictionary={translations}
                            locale={data.default_locale || locale}
                        />
                    </PrintPortal>

                    <Card title={t('Modules (feature flags)')}>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {Object.entries(featureLabels).map(([key, label]) => (
                                <Checkbox key={key} label={t(label)} checked={data.features.includes(key)} onChange={() => toggleFeature(key)} />
                            ))}
                        </div>
                    </Card>
                </fieldset>

                {isOwner ? (
                    <div className="flex justify-end">
                        <Button type="submit" size="lg" disabled={form.processing}>
                            {t('Save settings')}
                        </Button>
                    </div>
                ) : (
                    <p className="text-sm text-ink-soft">{t('Only the owner can change shop settings.')}</p>
                )}
            </form>

            {isOwner && (
                <Card title={t('Direct Shop Login Portal (Counter Deployment Link)')} className="mt-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="max-w-2xl text-sm text-ink-soft">
                            <p className="font-semibold text-ink">{t('Bookmark or Install This Shop URL on Client Counters')}</p>
                            <p className="mt-0.5 text-xs">
                                {t('Opening this link locks the login screen to this exact shop so cashiers never log into another shop by mistake.')}
                            </p>
                            <div className="mt-2 inline-flex max-w-full items-center gap-2 rounded-xl border border-line bg-paper px-3 py-1.5 font-mono text-xs font-semibold text-ink">
                                <span className="truncate">{shopPortalUrl}</span>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    navigator.clipboard?.writeText(shopPortalUrl);
                                    setCopiedPortal(true);
                                    setTimeout(() => setCopiedPortal(false), 2500);
                                }}
                            >
                                {copiedPortal ? `✓ ${t('Copied!')}` : t('Copy Link')}
                            </Button>
                            <a
                                href={`/shop/${settings.id}/login`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-brand-500 to-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
                            >
                                {t('Open Portal')} ↗
                            </a>
                        </div>
                    </div>
                </Card>
            )}

            {isOwner && (
                <Card title={t('Data Backup & Security (Owner Only)')} className="mt-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="max-w-xl text-sm text-ink-soft">
                            <p className="font-semibold text-ink">{t('1-Click Shop Database Backup')}</p>
                            <p className="mt-0.5 text-xs">
                                {t('Download a complete timestamped backup of your products, batches, serial numbers, sales, customers, expenses, repairs, and audit logs.')}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <a
                                href="/settings/backup?format=json"
                                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-brand-500 to-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
                            >
                                ⬇ {t('Download Shop Backup (JSON)')}
                            </a>
                            <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-brand-500/40 bg-brand-50 px-4 text-sm font-semibold text-brand-700 shadow-xs transition hover:bg-brand-100">
                                <span>♻ {t('Restore Backup (JSON)')}</span>
                                <input
                                    type="file"
                                    accept=".json,application/json"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        router.post('/settings/backup/restore', { backup_file: file }, { forceFormData: true, preserveScroll: true });
                                        e.target.value = '';
                                    }}
                                />
                            </label>
                            {dbDriver === 'sqlite' && (
                                <a
                                    href="/settings/backup?format=sqlite"
                                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                                >
                                    💾 {t('SQLite DB Snapshot')}
                                </a>
                            )}
                            <Button variant="secondary" href="/settings/audit-log">
                                🛡 {t('Owner Audit Trail')}
                            </Button>
                            <Button
                                variant="secondary"
                                disabled={seeding}
                                onClick={() => {
                                    setSeeding(true);
                                    router.post('/settings/sample-data', {}, { preserveScroll: true, onFinish: () => setSeeding(false) });
                                }}
                            >
                                ✨ {seeding ? t('Loading…') : t('Load Sample Demo Data')}
                            </Button>
                        </div>
                    </div>
                </Card>
            )}
        </>
    );
}
