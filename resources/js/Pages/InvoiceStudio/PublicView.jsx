import { Head } from '@inertiajs/react';
import { useRef, useState } from 'react';
import InvoiceCanvas from '../../Components/InvoiceCanvas';
import PrintPortal from '../../Components/PrintPortal';
import { downloadElementAsPdf, downloadElementAsPng } from '../../lib/downloadInvoice';

export default function PublicView({ invoice, branding }) {
    const invoiceRef = useRef(null);
    const [downloading, setDownloading] = useState(null);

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
        template: invoice.template || branding.template,
        primary_color: invoice.primary_color || branding.primary_color,
        header_style: invoice.header_style || branding.header_style,
        heading: invoice.heading || branding.heading,
    };

    return (
        <div className="min-h-screen bg-slate-100 px-4 py-8">
            <Head title={`${invoice.invoice_no} · ${mergedBranding.business_name || 'Invoice'}`} />

            <div className="mx-auto mb-5 flex max-w-[794px] flex-wrap items-center justify-between gap-3 print:hidden">
                <div>
                    <div className="text-sm font-black text-slate-900">{mergedBranding.business_name}</div>
                    <div className="text-xs text-slate-500">Invoice {invoice.invoice_no}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        disabled={Boolean(downloading)}
                        onClick={() => handleDownload('png')}
                        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 text-xs font-bold text-slate-900 shadow-xs hover:bg-slate-50 disabled:opacity-50"
                    >
                        {downloading === 'png' ? 'Preparing…' : '🖼 Download PNG'}
                    </button>
                    <button
                        type="button"
                        disabled={Boolean(downloading)}
                        onClick={() => handleDownload('pdf')}
                        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-bold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50"
                    >
                        {downloading === 'pdf' ? 'Preparing…' : '⬇ Download PDF'}
                    </button>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-900 px-5 text-xs font-bold text-white shadow-md hover:bg-slate-800"
                    >
                        🖨 Print / Save as PDF
                    </button>
                </div>
            </div>

            <div className="mx-auto max-w-[794px] overflow-hidden rounded-2xl shadow-lg">
                <div ref={invoiceRef} className="bg-white">
                    <InvoiceCanvas
                        forPrint
                        invoice={mappedInvoice}
                        branding={mergedBranding}
                        locale={invoice.locale || 'en'}
                        watermarkText={invoice.status === 'cancelled' ? 'CANCELLED' : null}
                    />
                </div>
            </div>

            <PrintPortal>
                <InvoiceCanvas
                    forPrint
                    invoice={mappedInvoice}
                    branding={mergedBranding}
                    locale={invoice.locale || 'en'}
                    watermarkText={invoice.status === 'cancelled' ? 'CANCELLED' : null}
                />
            </PrintPortal>

            <div className="mt-6 text-center text-[11px] text-slate-500 print:hidden">
                Powered by <strong>ALTRIX Invoice Studio</strong>
            </div>
        </div>
    );
}

PublicView.layout = (page) => page;
