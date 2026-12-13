import { usePage } from '@inertiajs/react';
import { money } from '../lib/util';

function addMonthsToDate(dateStr, months) {
    if (!dateStr || !months || Number(months) <= 0) return null;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    d.setMonth(d.getMonth() + Number(months));
    return d.toISOString().slice(0, 10);
}

function extractSerials(item) {
    if (Array.isArray(item.serials) && item.serials.length > 0) {
        return item.serials;
    }
    if (Array.isArray(item.allocations)) {
        return item.allocations.map((a) => a.serial).filter(Boolean);
    }
    return [];
}

/**
 * Official Hardware Warranty Certificate & Serial Number Slip.
 * Works cleanly on both A4/A5 laser printers and 80mm thermal printers.
 */
export default function WarrantyCertificate({ sale }) {
    const { tenant } = usePage().props;
    if (!sale) return null;

    const currency = tenant?.currency ?? 'LKR';
    const saleDate = sale.created_at ? new Date(sale.created_at) : new Date();
    const saleDateFormatted = saleDate.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });

    const items = sale.items ?? [];

    return (
        <div className="mx-auto w-full max-w-[185mm] rounded-xl border border-ink/25 bg-white p-5 text-xs text-ink shadow-xs print:max-w-none print:rounded-none print:border-0 print:p-4 print:shadow-none">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink pb-3">
                <div>
                    <div className="inline-flex items-center gap-1.5 rounded bg-brand-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-brand-700 print:border print:border-ink/30 print:bg-transparent print:text-ink">
                        Official Warranty Certificate
                    </div>
                    <h2 className="mt-1 text-lg font-extrabold tracking-tight">{tenant?.name ?? 'ALTRIX POS'}</h2>
                    {sale.branch?.address && <div className="text-[11px] text-ink-soft">{sale.branch.address}</div>}
                    {tenant?.phone && <div className="text-[11px] font-medium text-ink-soft">Tel: {tenant.phone}</div>}
                </div>

                <div className="text-right">
                    <div className="font-mono text-sm font-extrabold">{sale.invoice_no}</div>
                    <div className="text-[11px] text-ink-soft">Date: {saleDateFormatted}</div>
                    <div className="mt-1 text-[11px]">
                        Customer: <span className="font-bold">{sale.customer?.name || 'Walk-in Customer'}</span>
                    </div>
                    {sale.customer?.phone && <div className="text-[11px] text-ink-soft">Phone: {sale.customer.phone}</div>}
                </div>
            </div>

            {/* Hardware & Serial Table */}
            <div className="mt-3 overflow-hidden rounded-lg border border-ink/20">
                <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-ink/20 bg-paper text-[10px] font-bold uppercase text-ink-soft">
                        <tr>
                            <th className="px-2.5 py-2">Hardware Component & Serial No (S/N)</th>
                            <th className="px-2 py-2 text-center">Qty</th>
                            <th className="px-2 py-2 text-center">Warranty</th>
                            <th className="px-2.5 py-2 text-right">Valid Until</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/15">
                        {items.map((item, idx) => {
                            const serials = extractSerials(item);
                            const months = Number(item.warranty_months || 0);
                            const validUntil = addMonthsToDate(sale.created_at, months);
                            const itemName = typeof item.name === 'object' ? item.name?.en || Object.values(item.name)[0] : item.name;

                            return (
                                <tr key={item.id ?? idx}>
                                    <td className="px-2.5 py-2">
                                        <div className="font-bold text-ink">{itemName}</div>
                                        {item.sku && <div className="text-[10px] text-ink-soft">SKU: {item.sku}</div>}
                                        {serials.length > 0 ? (
                                            <div className="mt-1 flex flex-wrap gap-1">
                                                {serials.map((sn) => (
                                                    <span
                                                        key={sn}
                                                        className="rounded border border-ink/25 bg-paper px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink"
                                                    >
                                                        S/N: {sn}
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="mt-0.5 text-[10px] italic text-ink-soft">Standard retail item (no S/N required)</div>
                                        )}
                                    </td>
                                    <td className="tabular px-2 py-2 text-center font-semibold">{Number(item.quantity)}</td>
                                    <td className="px-2 py-2 text-center font-bold">
                                        {months > 0 ? `${months} Months` : 'No Warranty'}
                                    </td>
                                    <td className="tabular px-2.5 py-2 text-right font-mono font-bold text-brand-700 print:text-ink">
                                        {validUntil || '—'}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* Invoice Summary Strip */}
            <div className="mt-2.5 flex items-center justify-between rounded-lg bg-paper px-3 py-1.5 text-[11px]">
                <span className="text-ink-soft">Billed by: {sale.cashier || 'Authorized Staff'}</span>
                <span className="tabular font-extrabold">Invoice Total: {money(sale.total, currency)}</span>
            </div>

            {/* Sri Lankan Computer Hardware Warranty Terms */}
            <div className="mt-3 rounded-lg border border-dashed border-ink/25 p-2.5 text-[9.5px] leading-relaxed text-ink-soft">
                <div className="font-bold uppercase text-ink">Warranty Terms & Conditions</div>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                    <li>Original Warranty Certificate / Invoice and original product packaging with intact serial stickers must be presented for any RMA claim.</li>
                    <li>Warranty covers manufacturer hardware defects only. Physical damage, burn marks, bent CPU socket pins, liquid damage, rust/corrosion, lightning, or power-surge damage void warranty immediately.</li>
                    <li>RMA turnaround depends on authorized Sri Lankan distributor inspection and stock availability (typically 7–21 working days).</li>
                </ol>
            </div>

            {/* Signatures */}
            <div className="mt-6 grid grid-cols-2 gap-8 pt-2 text-center text-[10px] text-ink-soft">
                <div className="border-t border-ink/30 pt-1">Customer Signature (Goods Checked & Received)</div>
                <div className="border-t border-ink/30 pt-1">Authorized Dealer Stamp & Signature</div>
            </div>
        </div>
    );
}
