import { Head, Link, useForm } from '@inertiajs/react';
import { useMemo } from 'react';
import InvoiceCanvas from '../../Components/InvoiceCanvas';
import { Button, Card, Field, Input, Select } from '../../Components/ui';
import InvoiceStudioLayout from '../../Layouts/InvoiceStudioLayout';
import { findDesign } from '../../lib/invoiceDesign';
import { num } from '../../lib/util';

export default function Builder({
    mode = 'create',
    invoiceId = null,
    invoiceStatus = 'draft',
    profile,
    quota,
    professions = [],
    templates = [],
    headerStyles = [],
    colorPalettes = [],
    initialInvoice,
}) {
    const form = useForm({
        ...initialInvoice,
        action: 'issue',
    });

    const { data, setData, errors, processing } = form;

    const selectedProf = professions.find((p) => p.key === data.profession);
    const showEventFields = Boolean(selectedProf?.show_event_fields || data.event_date || data.event_venue);

    const calc = useMemo(() => {
        const itemsWithTotal = (data.items || []).map((item) => {
            const qty = Number(item.quantity) || 0;
            const price = Number(item.unit_price) || 0;
            return { ...item, line_total: Math.round(qty * price * 100) / 100 };
        });
        const subtotal = itemsWithTotal.reduce((sum, i) => sum + i.line_total, 0);
        const discountVal = Number(data.discount_value) || 0;
        const discountAmount = data.discount_type === 'percent'
            ? Math.round(subtotal * Math.min(100, discountVal)) / 100
            : Math.min(subtotal, discountVal);
        const taxable = Math.max(0, subtotal - discountAmount);
        const taxRate = Number(data.tax_rate) || 0;
        const taxAmount = Math.round(taxable * taxRate) / 100;
        const total = Math.round((taxable + taxAmount) * 100) / 100;
        const advancePaid = Number(data.advance_paid) || 0;
        const balanceDue = Math.max(0, Math.round((total - advancePaid) * 100) / 100);

        return { itemsWithTotal, subtotal, discountAmount, taxAmount, total, advancePaid, balanceDue };
    }, [data.items, data.discount_type, data.discount_value, data.tax_rate, data.advance_paid]);

    const updateItem = (idx, field, value) => {
        const next = data.items.map((item, i) => (i === idx ? { ...item, [field]: value } : item));
        setData('items', next);
    };

    const addItem = () => {
        setData('items', [...data.items, { title: '', description: '', quantity: 1, unit: 'pcs', unit_price: 0 }]);
    };

    const removeItem = (idx) => {
        if (data.items.length <= 1) return;
        setData('items', data.items.filter((_, i) => i !== idx));
    };

    const applyProfessionPreset = (profKey) => {
        const preset = professions.find((p) => p.key === profKey);
        if (!preset) return;
        setData((prev) => ({
            ...prev,
            profession: profKey,
            heading: preset.default_heading || prev.heading,
            template: preset.default_template || prev.template,
            primary_color: preset.default_color || prev.primary_color,
        }));
    };

    const submitWithAction = (action) => {
        form.transform((payload) => ({ ...payload, action }));
        if (mode === 'edit' && invoiceId) {
            form.put(`/invoice-studio/invoices/${invoiceId}`, { preserveScroll: true });
        } else {
            form.post('/invoice-studio/invoices', { preserveScroll: true });
        }
    };

    const previewBranding = useMemo(() => ({
        business_name: profile?.business_name || 'Your Studio',
        heading: data.heading,
        subheading: profile?.subheading || '',
        phone: profile?.phone || '',
        email: profile?.email || '',
        website: profile?.website || '',
        address: profile?.address || '',
        tax_no: profile?.tax_no || '',
        logo_path: profile?.logo_path || null,
        header_image_path: profile?.header_image_path || null,
        signature_image_path: profile?.signature_image_path || null,
        template: data.template,
        design: findDesign(templates, data.template),
        primary_color: data.primary_color,
        header_style: data.header_style,
        bank_details: profile?.bank_details || '',
        terms: data.terms,
        footer: profile?.default_footer || '',
        show_logo: profile?.show_logo !== false,
        show_header_image: profile?.show_header_image !== false,
        show_signature: profile?.show_signature !== false,
    }), [profile, templates, data.heading, data.template, data.primary_color, data.header_style, data.terms]);

    const canIssue = quota?.is_unlimited || quota?.can_issue || (mode === 'edit' && invoiceStatus !== 'draft');

    return (
        <>
            <Head title={mode === 'edit' ? `Edit ${data.invoice_no}` : 'New Custom Invoice'} />

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-black text-ink">
                        {mode === 'edit' ? `Edit Invoice ${data.invoice_no}` : 'Create Custom Invoice'}
                    </h1>
                    <p className="text-xs text-ink-soft">
                        Live preview updates as you type. Drafts are free — credits apply only when issuing an official invoice.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Link href="/invoice-studio/branding" className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-bold text-ink hover:border-brand-400">
                        🎨 Logo &amp; Images
                    </Link>
                    <Button variant="secondary" href="/invoice-studio">← Back</Button>
                </div>
            </div>

            {errors.quota && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
                    <span>⚠️ {errors.quota}</span>
                    <Button size="sm" variant="danger" href="/invoice-studio/plans">Upgrade / Renew Plan →</Button>
                </div>
            )}

            <div className="grid gap-6 xl:grid-cols-12">
                {/* Left Editor */}
                <div className="space-y-4 xl:col-span-6">
                    {/* Style & Theme Quick Bar */}
                    <Card title="1. Design, Color & Profession Theme">
                        <div className="space-y-3">
                            <div className="flex flex-wrap gap-1.5">
                                {professions.map((p) => (
                                    <button
                                        key={p.key}
                                        type="button"
                                        onClick={() => applyProfessionPreset(p.key)}
                                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                                            data.profession === p.key
                                                ? 'bg-slate-900 text-white'
                                                : 'border border-line bg-paper text-ink-soft hover:border-brand-400'
                                        }`}
                                    >
                                        {p.icon} {p.label}
                                    </button>
                                ))}
                            </div>

                            <div className="grid gap-3 sm:grid-cols-3">
                                <Field label="Template" error={errors.template}>
                                    <Select value={data.template} onChange={(e) => setData('template', e.target.value)}>
                                        {templates.map((tpl) => (
                                            <option key={tpl.key} value={tpl.key}>{tpl.name}</option>
                                        ))}
                                    </Select>
                                </Field>
                                <Field label="Header Style" error={errors.header_style}>
                                    <Select value={data.header_style} onChange={(e) => setData('header_style', e.target.value)}>
                                        {headerStyles.map((hs) => (
                                            <option key={hs.key} value={hs.key}>{hs.name}</option>
                                        ))}
                                    </Select>
                                </Field>
                                <Field label="Language" error={errors.locale}>
                                    <Select value={data.locale} onChange={(e) => setData('locale', e.target.value)}>
                                        <option value="en">English</option>
                                        <option value="si">සිංහල</option>
                                        <option value="ta">தமிழ்</option>
                                    </Select>
                                </Field>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper/40 p-2.5">
                                <span className="mr-1 text-[11px] font-bold text-ink-soft">Color:</span>
                                {colorPalettes.map((c) => (
                                    <button
                                        key={c.hex}
                                        type="button"
                                        onClick={() => setData('primary_color', c.hex)}
                                        className={`size-5 rounded-full border-2 transition ${data.primary_color === c.hex ? 'scale-110 border-ink ring-2 ring-brand-500/30' : 'border-white'}`}
                                        style={{ backgroundColor: c.hex }}
                                        title={c.name}
                                    />
                                ))}
                                <input
                                    type="color"
                                    value={data.primary_color}
                                    onChange={(e) => setData('primary_color', e.target.value)}
                                    className="h-6 w-8 cursor-pointer rounded border border-line bg-white p-0.5"
                                />
                                <span className="font-mono text-[10px] text-ink-soft">{data.primary_color}</span>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Custom Invoice Heading" error={errors.heading}>
                                    <Input value={data.heading} onChange={(e) => setData('heading', e.target.value)} placeholder="e.g. PHOTOGRAPHY INVOICE" />
                                </Field>
                                <Field label="Invoice No." error={errors.invoice_no}>
                                    <Input value={data.invoice_no} onChange={(e) => setData('invoice_no', e.target.value)} />
                                </Field>
                            </div>
                        </div>
                    </Card>

                    {/* Client & Dates */}
                    <Card title="2. Client & Event Details">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Client / Customer Name *" error={errors.client_name}>
                                <Input value={data.client_name} onChange={(e) => setData('client_name', e.target.value)} placeholder="e.g. Nethmi & Kasun" />
                            </Field>
                            <Field label="Client Phone / WhatsApp" error={errors.client_phone}>
                                <Input value={data.client_phone} onChange={(e) => setData('client_phone', e.target.value)} placeholder="077 123 4567" />
                            </Field>
                            <Field label="Client Email" error={errors.client_email}>
                                <Input type="email" value={data.client_email} onChange={(e) => setData('client_email', e.target.value)} />
                            </Field>
                            <Field label="Client Address" error={errors.client_address}>
                                <Input value={data.client_address} onChange={(e) => setData('client_address', e.target.value)} />
                            </Field>
                            <Field label="Issue Date *" error={errors.issue_date}>
                                <Input type="date" value={data.issue_date} onChange={(e) => setData('issue_date', e.target.value)} />
                            </Field>
                            <Field label="Due Date" error={errors.due_date}>
                                <Input type="date" value={data.due_date} onChange={(e) => setData('due_date', e.target.value)} />
                            </Field>
                            {showEventFields && (
                                <>
                                    <Field label="Event / Shoot Date" error={errors.event_date}>
                                        <Input type="date" value={data.event_date} onChange={(e) => setData('event_date', e.target.value)} />
                                    </Field>
                                    <Field label="Venue / Location" error={errors.event_venue}>
                                        <Input value={data.event_venue} onChange={(e) => setData('event_venue', e.target.value)} placeholder="e.g. Shangri-La Colombo" />
                                    </Field>
                                </>
                            )}
                        </div>
                    </Card>

                    {/* Line Items */}
                    <Card
                        title="3. Packages, Services & Items"
                        actions={<Button size="sm" variant="secondary" onClick={addItem}>+ Add Row</Button>}
                    >
                        {errors.items && <p className="mb-2 text-xs text-danger-600">{errors.items}</p>}
                        <div className="space-y-3">
                            {data.items.map((item, idx) => (
                                <div key={idx} className="rounded-xl border border-line bg-paper/40 p-3">
                                    <div className="flex items-start gap-2">
                                        <div className="flex-1 space-y-2">
                                            <Input
                                                value={item.title}
                                                onChange={(e) => updateItem(idx, 'title', e.target.value)}
                                                placeholder="Package / Service / Product name"
                                            />
                                            <Input
                                                value={item.description}
                                                onChange={(e) => updateItem(idx, 'description', e.target.value)}
                                                placeholder="Optional details (e.g. 2 photographers, 40-page album)"
                                                className="text-xs"
                                            />
                                        </div>
                                        {data.items.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => removeItem(idx)}
                                                className="rounded-lg px-2 py-2 text-xs text-danger-600 hover:bg-danger-50"
                                                title="Remove row"
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>
                                    <div className="mt-2 grid grid-cols-4 gap-2">
                                        <Field label="Qty">
                                            <Input type="number" step="any" min="0.01" value={item.quantity} onChange={(e) => updateItem(idx, 'quantity', e.target.value)} />
                                        </Field>
                                        <Field label="Unit">
                                            <Input value={item.unit} onChange={(e) => updateItem(idx, 'unit', e.target.value)} placeholder="pcs/pkg" />
                                        </Field>
                                        <Field label={`Rate (${data.currency})`}>
                                            <Input type="number" step="any" min="0" value={item.unit_price} onChange={(e) => updateItem(idx, 'unit_price', e.target.value)} />
                                        </Field>
                                        <div className="flex flex-col justify-end text-right">
                                            <span className="text-[10px] font-bold uppercase text-ink-soft">Line Total</span>
                                            <span className="tabular py-2 text-xs font-black text-ink">
                                                {num((Number(item.quantity) || 0) * (Number(item.unit_price) || 0))}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    {/* Totals, Advance & Terms */}
                    <Card title="4. Discount, Tax, Advance Paid & Terms">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <Field label="Discount Type">
                                <Select value={data.discount_type} onChange={(e) => setData('discount_type', e.target.value)}>
                                    <option value="fixed">Fixed ({data.currency})</option>
                                    <option value="percent">Percent (%)</option>
                                </Select>
                            </Field>
                            <Field label="Discount Value">
                                <Input type="number" step="any" min="0" value={data.discount_value} onChange={(e) => setData('discount_value', e.target.value)} />
                            </Field>
                            <Field label="Tax / VAT %">
                                <Input type="number" step="any" min="0" max="100" value={data.tax_rate} onChange={(e) => setData('tax_rate', e.target.value)} />
                            </Field>
                            <Field label={`Advance Paid (${data.currency})`}>
                                <Input type="number" step="any" min="0" value={data.advance_paid} onChange={(e) => setData('advance_paid', e.target.value)} />
                            </Field>
                        </div>

                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <Field label="Notes (optional)">
                                <textarea
                                    rows={2}
                                    value={data.notes}
                                    onChange={(e) => setData('notes', e.target.value)}
                                    placeholder="e.g. Delivery within 4 weeks of wedding date."
                                    className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs outline-none focus:border-brand-500"
                                />
                            </Field>
                            <Field label="Terms & Conditions">
                                <textarea
                                    rows={2}
                                    value={data.terms}
                                    onChange={(e) => setData('terms', e.target.value)}
                                    placeholder="e.g. Advance non-refundable upon booking confirmation."
                                    className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs outline-none focus:border-brand-500"
                                />
                            </Field>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-white">
                            <div className="text-xs">
                                <span className="text-slate-300">Total:</span>{' '}
                                <strong className="tabular text-base">{data.currency} {num(calc.total)}</strong>
                                <span className="mx-2 text-slate-500">|</span>
                                <span className="text-amber-300">Balance Due: <strong className="tabular">{data.currency} {num(calc.balanceDue)}</strong></span>
                            </div>
                        </div>

                        <div className="mt-4 flex flex-wrap justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="secondary"
                                disabled={processing}
                                onClick={() => submitWithAction('draft')}
                            >
                                💾 Save Draft (Free)
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                disabled={processing || !canIssue}
                                onClick={() => submitWithAction('issue')}
                            >
                                {mode === 'edit' && invoiceStatus !== 'draft'
                                    ? '✓ Save Changes'
                                    : quota?.is_unlimited
                                        ? '✨ Issue Official Invoice'
                                        : `✨ Issue Official Invoice (${quota?.remaining ?? 0} left)`}
                            </Button>
                        </div>
                    </Card>
                </div>

                {/* Right Live Preview */}
                <div className="xl:col-span-6">
                    <div className="sticky top-20">
                        <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-ink-soft">Live A4 Invoice Preview</span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-ink-soft ring-1 ring-line">
                                {templates.find((tpl) => tpl.key === data.template)?.name ?? data.template} · {data.header_style}
                            </span>
                        </div>
                        <div className="max-h-[780px] overflow-auto rounded-2xl border border-line bg-slate-200 p-3 shadow-inner">
                            <div className="origin-top-left w-[794px] scale-[0.68] lg:scale-[0.73]">
                                <InvoiceCanvas
                                    forPrint
                                    locale={data.locale}
                                    branding={previewBranding}
                                    watermarkText={mode === 'create' || invoiceStatus === 'draft' ? 'PREVIEW' : null}
                                    invoice={{
                                        invoice_no: data.invoice_no,
                                        status: mode === 'edit' ? invoiceStatus : 'draft',
                                        currency: data.currency,
                                        issue_date: data.issue_date,
                                        due_date: data.due_date,
                                        event_date: data.event_date,
                                        event_venue: data.event_venue,
                                        client_name: data.client_name || 'Client Name',
                                        client_phone: data.client_phone,
                                        client_email: data.client_email,
                                        client_address: data.client_address,
                                        heading: data.heading,
                                        items: calc.itemsWithTotal,
                                        subtotal: calc.subtotal,
                                        discount_amount: calc.discountAmount,
                                        tax_rate: data.tax_rate,
                                        tax_amount: calc.taxAmount,
                                        total: calc.total,
                                        advance_paid: calc.advancePaid,
                                        balance_due: calc.balanceDue,
                                        notes: data.notes,
                                        terms: data.terms,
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

Builder.layout = (page) => <InvoiceStudioLayout>{page}</InvoiceStudioLayout>;
