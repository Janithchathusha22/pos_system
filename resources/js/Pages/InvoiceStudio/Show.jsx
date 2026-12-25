import { Head, Link, router, useForm } from '@inertiajs/react';
import { useRef, useState } from 'react';
import InvoiceCanvas from '../../Components/InvoiceCanvas';
import PrintPortal from '../../Components/PrintPortal';
import { Badge, Button, Card, Field, Input, Modal } from '../../Components/ui';
import InvoiceStudioLayout from '../../Layouts/InvoiceStudioLayout';
import { downloadElementAsPdf, downloadElementAsPng } from '../../lib/downloadInvoice';
import { money, num } from '../../lib/util';

export default function Show({ invoice, branding, quota, publicUrl }) {
    const [copied, setCopied] = useState(false);
    const [paymentModal, setPaymentModal] = useState(false);
    const [downloading, setDownloading] = useState(null);
    const invoiceRef = useRef(null);
    const payForm = useForm({ advance_paid: invoice.advance_paid });

    const handleDownload = async (type) => {
        if (!invoiceRef.current || downloading) return;
        setDownloading(type);
        try {
            if (type === 'pdf') {
                await downloadElementAsPdf(invoiceRef.current, invoice.invoice_no, 'a4');
            } else {
                await downloadElementAsPng(invoiceRef.current, invoice.invoice_no);
            }
        } finally {
            setDownloading(null);
        }
    };

    const isDraft = invoice.status === 'draft';
    const mappedInvoice = {
        ...invoice,
        items: (invoice.items ?? []).map((item) => ({
            title: item.title,
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            unit_price: item.unit_price,
            line_total: item.line_total,
        })),
        show_advance_box: true,
    };

    const mergedBranding = {
        ...branding,
        heading: invoice.heading || branding.heading,
        template: invoice.template || branding.template,
        primary_color: invoice.primary_color || branding.primary_color,
        header_style: invoice.header_style || branding.header_style,
    };

    const buildWaUrl = () => {
        const cleanPhone = (invoice.client_phone || '').replace(/\D/g, '');
        const waPhone = cleanPhone.startsWith('0') ? `94${cleanPhone.slice(1)}` : cleanPhone;
        const msg = [
            `*${mergedBranding.business_name}*`,
            `${mergedBranding.heading} — ${invoice.invoice_no}`,
            `Client: ${invoice.client_name}`,
            `Total: ${invoice.currency} ${num(invoice.total)}`,
            Number(invoice.advance_paid) > 0 ? `Paid/Advance: ${invoice.currency} ${num(invoice.advance_paid)}` : null,
            Number(invoice.balance_due) > 0 ? `Balance Due: ${invoice.currency} ${num(invoice.balance_due)}` : 'Status: PAID',
            '',
            `View & Download Invoice: ${publicUrl}`,
        ].filter(Boolean).join('\n');

        return waPhone
            ? `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`
            : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    };

    return (
        <>
            <Head title={`${invoice.invoice_no} · Invoice Studio`} />

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="font-mono text-2xl font-black text-ink">{invoice.invoice_no}</h1>
                        <Badge tone={invoice.status === 'paid' ? 'brand' : invoice.status === 'partial' ? 'warn' : invoice.status === 'draft' ? 'muted' : 'brand'}>
                            {invoice.status}
                        </Badge>
                    </div>
                    <p className="text-xs text-ink-soft">
                        {invoice.client_name} · Total: <strong>{money(invoice.total, invoice.currency)}</strong>
                        {Number(invoice.balance_due) > 0 && ` · Balance Due: ${money(invoice.balance_due, invoice.currency)}`}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" href="/invoice-studio">← All Invoices</Button>
                    <Button variant="secondary" href={`/invoice-studio/invoices/${invoice.id}/edit`}>✏️ Edit</Button>
                    <Button variant="secondary" href={`/invoice-studio/create?duplicate=${invoice.id}`}>⧉ Duplicate</Button>
                    {isDraft ? (
                        <Button
                            variant="accent"
                            onClick={() => router.post(`/invoice-studio/invoices/${invoice.id}/issue`)}
                        >
                            ✨ Issue Official Invoice {quota?.is_unlimited ? '' : `(${quota?.remaining ?? 0} left)`}
                        </Button>
                    ) : (
                        <>
                            <Button variant="secondary" onClick={() => setPaymentModal(true)}>
                                💰 Record Payment
                            </Button>
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    navigator.clipboard?.writeText(publicUrl);
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 2500);
                                }}
                            >
                                {copied ? '✓ Link Copied!' : '🔗 Copy Client Link'}
                            </Button>
                            <a
                                href={buildWaUrl()}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                            >
                                💬 WhatsApp
                            </a>
                            <Button variant="secondary" disabled={Boolean(downloading)} onClick={() => handleDownload('png')}>
                                {downloading === 'png' ? 'Preparing…' : '🖼 Download PNG'}
                            </Button>
                            <Button variant="accent" disabled={Boolean(downloading)} onClick={() => handleDownload('pdf')}>
                                {downloading === 'pdf' ? 'Preparing…' : '⬇ Download PDF'}
                            </Button>
                            <Button variant="primary" onClick={() => window.print()}>
                                🖨 Print / PDF
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {isDraft && (
                <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
                    📝 This is a <strong>DRAFT</strong>. Print, PDF &amp; public WhatsApp share link activate once you click <strong>Issue Official Invoice</strong> (uses 1 credit).
                </div>
            )}

            <div className="mx-auto max-w-[820px] overflow-hidden rounded-2xl border border-line bg-white shadow-md">
                <div ref={invoiceRef} className="bg-white">
                    <InvoiceCanvas
                        forPrint
                        invoice={mappedInvoice}
                        branding={mergedBranding}
                        locale={invoice.locale || 'en'}
                        watermarkText={isDraft ? 'DRAFT' : invoice.status === 'cancelled' ? 'CANCELLED' : null}
                    />
                </div>
            </div>

            {!isDraft && (
                <PrintPortal>
                    <InvoiceCanvas
                        forPrint
                        invoice={mappedInvoice}
                        branding={mergedBranding}
                        locale={invoice.locale || 'en'}
                        watermarkText={invoice.status === 'cancelled' ? 'CANCELLED' : null}
                    />
                </PrintPortal>
            )}

            <Modal open={paymentModal} onClose={() => setPaymentModal(false)} title="Record Payment / Mark Paid">
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        payForm.post(`/invoice-studio/invoices/${invoice.id}/payment`, {
                            onSuccess: () => setPaymentModal(false),
                        });
                    }}
                >
                    <div className="rounded-xl bg-paper p-3 text-xs">
                        <div>Invoice Total: <strong>{money(invoice.total, invoice.currency)}</strong></div>
                        <div>Current Paid: <strong>{money(invoice.advance_paid, invoice.currency)}</strong></div>
                    </div>
                    <Field label={`Total Amount Paid So Far (${invoice.currency})`} error={payForm.errors.advance_paid}>
                        <Input
                            type="number"
                            step="any"
                            min="0"
                            value={payForm.data.advance_paid}
                            onChange={(e) => payForm.setData('advance_paid', e.target.value)}
                        />
                    </Field>
                    <div className="flex flex-wrap justify-between gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => payForm.setData('advance_paid', invoice.total)}
                        >
                            Fill Full Amount (Paid)
                        </Button>
                        <Button type="submit" disabled={payForm.processing}>Update Payment</Button>
                    </div>
                </form>
            </Modal>

            <div className="mt-6 text-center">
                <Link href="/invoice-studio/plans" className="text-xs font-semibold text-ink-soft hover:text-brand-600">
                    Need more monthly invoices? View 30-day plans →
                </Link>
            </div>
        </>
    );
}

Show.layout = (page) => <InvoiceStudioLayout>{page}</InvoiceStudioLayout>;
