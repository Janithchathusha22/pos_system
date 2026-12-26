import { Head, router, useForm } from '@inertiajs/react';
import { useMemo } from 'react';
import InvoiceCanvas from '../../Components/InvoiceCanvas';
import { Button, Card, Checkbox, Field, Input, Select } from '../../Components/ui';
import InvoiceStudioLayout from '../../Layouts/InvoiceStudioLayout';
import { findDesign } from '../../lib/invoiceDesign';

export default function Branding({ profile, professions = [], templates = [], headerStyles = [], colorPalettes = [] }) {
    const form = useForm({
        business_name: profile.business_name || '',
        profession: profile.profession || 'general',
        heading: profile.heading || 'OFFICIAL INVOICE',
        subheading: profile.subheading || '',
        phone: profile.phone || '',
        email: profile.email || '',
        website: profile.website || '',
        address: profile.address || '',
        tax_no: profile.tax_no || '',
        template: profile.template || 'modern',
        primary_color: profile.primary_color || '#0f6a5c',
        secondary_color: profile.secondary_color || '#f0fdfa',
        header_style: profile.header_style || 'solid',
        bank_details: profile.bank_details || '',
        default_terms: profile.default_terms || '',
        default_footer: profile.default_footer || '',
        invoice_prefix: profile.invoice_prefix || 'INV',
        currency: profile.currency || 'LKR',
        default_locale: profile.default_locale || 'en',
        show_logo: profile.show_logo !== false,
        show_header_image: profile.show_header_image !== false,
        show_signature: profile.show_signature !== false,
    });

    const { data, setData, errors, processing } = form;

    const uploadImg = (type, file) => {
        if (!file) return;
        router.post('/invoice-studio/branding/image', { type, image: file }, { forceFormData: true, preserveScroll: true });
    };

    const removeImg = (type) => {
        router.delete('/invoice-studio/branding/image', { data: { type }, preserveScroll: true });
    };

    const previewBranding = useMemo(() => ({
        ...data,
        design: findDesign(templates, data.template),
        logo_path: profile.logo_path,
        header_image_path: profile.header_image_path,
        signature_image_path: profile.signature_image_path,
        terms: data.default_terms,
        footer: data.default_footer,
    }), [data, templates, profile.logo_path, profile.header_image_path, profile.signature_image_path]);

    return (
        <>
            <Head title="Branding & Theme Studio" />

            <div className="mb-5">
                <h1 className="text-2xl font-black text-ink">Branding, Images &amp; Color Theme</h1>
                <p className="text-xs text-ink-soft">
                    Upload your Studio/Business Logo, Cover Banner Image, and Signature PNG. Pick any color and template — applied automatically to every new invoice.
                </p>
            </div>

            <div className="grid gap-6 xl:grid-cols-12">
                <div className="space-y-4 xl:col-span-6">
                    {/* Image Uploads */}
                    <Card title="1. Upload Your Images (Logo, Banner & Signature)">
                        <div className="grid gap-3 sm:grid-cols-3">
                            {[
                                { key: 'logo', label: 'Business Logo', hint: 'PNG / JPG · Max 2MB', path: profile.logo_path },
                                { key: 'header', label: 'Header Banner', hint: 'Wide cover image', path: profile.header_image_path },
                                { key: 'signature', label: 'Signature / Stamp', hint: 'Transparent PNG best', path: profile.signature_image_path },
                            ].map((slot) => (
                                <div key={slot.key} className="rounded-2xl border border-line bg-paper/50 p-3">
                                    <div className="mb-2 flex h-16 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-white">
                                        {slot.path ? (
                                            <img src={slot.path} alt={slot.label} className={`h-full w-full ${slot.key === 'header' ? 'object-cover' : 'object-contain p-1'}`} />
                                        ) : (
                                            <span className="text-[10px] font-bold uppercase text-ink-soft">{slot.label}</span>
                                        )}
                                    </div>
                                    <div className="text-xs font-bold text-ink">{slot.label}</div>
                                    <div className="mb-2 text-[10px] text-ink-soft">{slot.hint}</div>
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        onChange={(e) => uploadImg(slot.key, e.target.files?.[0])}
                                        className="w-full text-[10px] text-ink-soft"
                                    />
                                    {slot.path && (
                                        <button
                                            type="button"
                                            onClick={() => removeImg(slot.key)}
                                            className="mt-1.5 text-[11px] font-semibold text-danger-600 hover:underline"
                                        >
                                            Remove
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </Card>

                    <form
                        className="space-y-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.put('/invoice-studio/branding', { preserveScroll: true });
                        }}
                    >
                        <Card title="2. Template & Color Palette">
                            <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                    {templates.map((tpl) => (
                                        <button
                                            key={tpl.key}
                                            type="button"
                                            onClick={() => setData('template', tpl.key)}
                                            className={`rounded-xl border p-2.5 text-left transition ${
                                                data.template === tpl.key
                                                    ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-500/20'
                                                    : 'border-line bg-white hover:border-brand-400'
                                            }`}
                                        >
                                            <div className="text-xs font-extrabold text-ink">{tpl.name}</div>
                                            <div className="mt-0.5 text-[10px] leading-snug text-ink-soft">{tpl.desc}</div>
                                        </button>
                                    ))}
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field label="Header Style" error={errors.header_style}>
                                        <Select value={data.header_style} onChange={(e) => setData('header_style', e.target.value)}>
                                            {headerStyles.map((hs) => (
                                                <option key={hs.key} value={hs.key}>{hs.name}</option>
                                            ))}
                                        </Select>
                                    </Field>
                                    <Field label="Custom Brand Color" error={errors.primary_color}>
                                        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-white p-2">
                                            {colorPalettes.map((c) => (
                                                <button
                                                    key={c.hex}
                                                    type="button"
                                                    onClick={() => setData('primary_color', c.hex)}
                                                    className={`size-5 rounded-full border-2 ${data.primary_color === c.hex ? 'scale-110 border-ink' : 'border-white'}`}
                                                    style={{ backgroundColor: c.hex }}
                                                    title={c.name}
                                                />
                                            ))}
                                            <input
                                                type="color"
                                                value={data.primary_color}
                                                onChange={(e) => setData('primary_color', e.target.value)}
                                                className="h-6 w-8 cursor-pointer rounded border border-line bg-white"
                                            />
                                        </div>
                                    </Field>
                                </div>

                                <div className="flex flex-wrap gap-4">
                                    <Checkbox label="Show Logo" checked={data.show_logo} onChange={(e) => setData('show_logo', e.target.checked)} />
                                    <Checkbox label="Show Header Banner" checked={data.show_header_image} onChange={(e) => setData('show_header_image', e.target.checked)} />
                                    <Checkbox label="Show Signature Line" checked={data.show_signature} onChange={(e) => setData('show_signature', e.target.checked)} />
                                </div>
                            </div>
                        </Card>

                        <Card title="3. Business Details & Defaults">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Business / Studio Name *" error={errors.business_name}>
                                    <Input value={data.business_name} onChange={(e) => setData('business_name', e.target.value)} />
                                </Field>
                                <Field label="Profession Preset" error={errors.profession}>
                                    <Select value={data.profession} onChange={(e) => setData('profession', e.target.value)}>
                                        {professions.map((p) => (
                                            <option key={p.key} value={p.key}>{p.icon} {p.label}</option>
                                        ))}
                                    </Select>
                                </Field>
                                <Field label="Default Invoice Heading" error={errors.heading}>
                                    <Input value={data.heading} onChange={(e) => setData('heading', e.target.value)} />
                                </Field>
                                <Field label="Tagline / Sub-heading" error={errors.subheading}>
                                    <Input value={data.subheading} onChange={(e) => setData('subheading', e.target.value)} placeholder="e.g. Wedding & Portrait Photography" />
                                </Field>
                                <Field label="Phone" error={errors.phone}>
                                    <Input value={data.phone} onChange={(e) => setData('phone', e.target.value)} />
                                </Field>
                                <Field label="Email" error={errors.email}>
                                    <Input value={data.email} onChange={(e) => setData('email', e.target.value)} />
                                </Field>
                                <Field label="Website / Instagram" error={errors.website}>
                                    <Input value={data.website} onChange={(e) => setData('website', e.target.value)} />
                                </Field>
                                <Field label="Invoice Prefix & Currency" error={errors.invoice_prefix}>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Input value={data.invoice_prefix} onChange={(e) => setData('invoice_prefix', e.target.value)} placeholder="INV" />
                                        <Input value={data.currency} onChange={(e) => setData('currency', e.target.value)} placeholder="LKR" />
                                    </div>
                                </Field>
                            </div>

                            <div className="mt-3 space-y-3">
                                <Field label="Business Address" error={errors.address}>
                                    <Input value={data.address} onChange={(e) => setData('address', e.target.value)} />
                                </Field>
                                <Field label="Bank / Payment Details" error={errors.bank_details}>
                                    <textarea
                                        rows={2}
                                        value={data.bank_details}
                                        onChange={(e) => setData('bank_details', e.target.value)}
                                        placeholder="Bank name, Account No, Branch & Account Name"
                                        className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs outline-none focus:border-brand-500"
                                    />
                                </Field>
                                <Field label="Default Terms & Conditions" error={errors.default_terms}>
                                    <textarea
                                        rows={2}
                                        value={data.default_terms}
                                        onChange={(e) => setData('default_terms', e.target.value)}
                                        className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs outline-none focus:border-brand-500"
                                    />
                                </Field>
                                <Field label="Default Footer Message" error={errors.default_footer}>
                                    <Input value={data.default_footer} onChange={(e) => setData('default_footer', e.target.value)} placeholder="Thank you for choosing us!" />
                                </Field>
                            </div>

                            <div className="mt-5 flex justify-end">
                                <Button type="submit" size="lg" disabled={processing}>
                                    {processing ? 'Saving…' : '💾 Save Branding & Theme'}
                                </Button>
                            </div>
                        </Card>
                    </form>
                </div>

                {/* Live Preview */}
                <div className="xl:col-span-6">
                    <div className="sticky top-20">
                        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">Live Brand Preview</div>
                        <div className="max-h-[780px] overflow-auto rounded-2xl border border-line bg-slate-200 p-3 shadow-inner">
                            <div className="origin-top-left w-[794px] scale-[0.68] lg:scale-[0.73]">
                                <InvoiceCanvas
                                    forPrint
                                    branding={previewBranding}
                                    locale={data.default_locale}
                                    invoice={{
                                        invoice_no: `${data.invoice_prefix || 'INV'}-2612-0001`,
                                        status: 'partial',
                                        currency: data.currency || 'LKR',
                                        issue_date: '2026-12-25',
                                        event_date: data.profession === 'photography' || data.profession === 'bridal' ? '2027-01-18' : '',
                                        event_venue: data.profession === 'photography' || data.profession === 'bridal' ? 'Galle Face Hotel' : '',
                                        client_name: 'Sample Client Name',
                                        client_phone: '077 123 4567',
                                        items: [
                                            { title: 'Signature Package / Service', description: 'Includes full delivery & support', quantity: 1, unit: 'pkg', unit_price: 45000, line_total: 45000 },
                                            { title: 'Additional Deliverable', description: 'Premium finish option', quantity: 2, unit: 'pcs', unit_price: 7500, line_total: 15000 },
                                        ],
                                        subtotal: 60000,
                                        total: 60000,
                                        advance_paid: 20000,
                                        balance_due: 40000,
                                        show_advance_box: true,
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}

Branding.layout = (page) => <InvoiceStudioLayout>{page}</InvoiceStudioLayout>;
