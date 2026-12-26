import { SAMPLE_BRANDING, SAMPLE_INVOICE } from '../lib/invoiceDesign';
import InvoiceCanvas from './InvoiceCanvas';

const PAGE_WIDTH = 794;

/** A full A4 invoice scaled down to `width` pixels. */
export default function DesignPreview({ design, branding, width = 280, watermarkText = null }) {
    const scale = width / PAGE_WIDTH;
    return (
        <div className="overflow-hidden rounded-xl border border-line bg-white text-left" style={{ width, height: Math.round(width * (297 / 210)) }} aria-hidden>
            <div className="pointer-events-none" style={{ width: PAGE_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <InvoiceCanvas
                    forPrint
                    watermarkText={watermarkText}
                    invoice={SAMPLE_INVOICE}
                    branding={{ ...SAMPLE_BRANDING, ...branding, logo_path: branding?.logo_path || SAMPLE_BRANDING.logo_path, template: 'design:preview', design }}
                />
            </div>
        </div>
    );
}
