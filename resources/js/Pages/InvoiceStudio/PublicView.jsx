import { Head } from '@inertiajs/react';
import InvoiceCanvas from '../../Components/InvoiceCanvas';
import PrintPortal from '../../Components/PrintPortal';

export default function PublicView({ invoice, branding }) {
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
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-900 px-5 text-xs font-bold text-white shadow-md hover:bg-slate-800"
                >
                    🖨 Print / Save as PDF
                </button>
            </div>

            <div className="mx-auto max-w-[794px] overflow-hidden rounded-2xl shadow-lg">
                <InvoiceCanvas
                    forPrint
                    invoice={mappedInvoice}
                    branding={mergedBranding}
                    locale={invoice.locale || 'en'}
                    watermarkText={invoice.status === 'cancelled' ? 'CANCELLED' : null}
                />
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
