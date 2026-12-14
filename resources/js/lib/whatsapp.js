import { money, num } from './util';

export function normalizeSriLankanPhone(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('94')) return digits;
    if (digits.startsWith('0') && digits.length === 10) return `94${digits.slice(1)}`;
    if (digits.length === 9) return `94${digits}`;
    return digits;
}

function addMonthsIso(dateStr, months) {
    if (!dateStr || !months || Number(months) <= 0) return null;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    d.setMonth(d.getMonth() + Number(months));
    return d.toISOString().slice(0, 10);
}

function itemLabel(item) {
    if (item.brand_name) return `${item.brand_name}${item.strength ? ` ${item.strength}` : ''}`;
    if (typeof item.name === 'object' && item.name) return item.name.en || Object.values(item.name).find(Boolean) || 'Item';
    return item.name || 'Item';
}

function extractItemSerials(item) {
    if (Array.isArray(item.serials) && item.serials.length > 0) return item.serials;
    if (Array.isArray(item.allocations)) return item.allocations.map((a) => a.serial).filter(Boolean);
    return [];
}

export function buildSaleWhatsAppUrl(sale, tenant, phoneOverride = '') {
    const currency = tenant?.currency ?? 'LKR';
    const shopName = tenant?.name ?? 'ALTRIX POS';
    const dateStr = sale?.created_at ? new Date(sale.created_at).toLocaleString('en-GB') : new Date().toLocaleString('en-GB');

    const lines = [
        `*${shopName}*`,
        tenant?.phone ? `Tel: ${tenant.phone}` : null,
        `────────────────`,
        `Invoice: *${sale.invoice_no}*`,
        `Date: ${dateStr}`,
        sale.customer?.name ? `Customer: ${sale.customer.name}` : null,
        `────────────────`,
    ].filter(Boolean);

    const warrantySummary = [];

    for (const item of sale.items ?? []) {
        const qty = num(item.quantity, 2);
        const unit = item.unit_name ? ` ${item.unit_name}` : '';
        lines.push(`• ${itemLabel(item)} × ${qty}${unit} — ${money(item.line_total ?? Number(item.unit_price || 0) * Number(item.quantity || 1), currency)}`);

        const serials = extractItemSerials(item);
        if (serials.length > 0) {
            lines.push(`  _S/N: ${serials.join(', ')}_`);
        }

        const months = Number(item.warranty_months || 0);
        if (months > 0) {
            const until = addMonthsIso(sale.created_at, months);
            warrantySummary.push(`🛡 ${itemLabel(item)}: *${months} Months*${until ? ` (Valid till ${until})` : ''}`);
        }
    }

    lines.push(`────────────────`);
    if (Number(sale.discount) > 0) lines.push(`Discount: − ${money(sale.discount, currency)}`);
    if (Number(sale.service_charge) > 0) lines.push(`Service Charge: ${money(sale.service_charge, currency)}`);
    lines.push(`*TOTAL: ${money(sale.total, currency)}*`);
    if (Number(sale.paid) > 0) lines.push(`Paid: ${money(sale.paid, currency)}`);
    if (Number(sale.change) > 0) lines.push(`Change: ${money(sale.change, currency)}`);

    if (warrantySummary.length > 0) {
        lines.push(`────────────────`);
        lines.push(`*Warranty Summary:*`);
        lines.push(...warrantySummary);
    }

    lines.push(``);
    lines.push(`Thank you for your business! — _ALTRIX POS_`);

    const phone = normalizeSriLankanPhone(phoneOverride || sale.customer?.phone || '');
    const text = encodeURIComponent(lines.join('\n'));
    return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function buildQuoteWhatsAppUrl(quote, tenant, phoneOverride = '') {
    const currency = tenant?.currency ?? 'LKR';
    const shopName = tenant?.name ?? 'ALTRIX POS';

    const lines = [
        `*${shopName} — Custom PC Quotation*`,
        tenant?.phone ? `Tel: ${tenant.phone}` : null,
        `────────────────`,
        `Quote No: *${quote.quote_no}*`,
        `Build: *${quote.build_title}*`,
        quote.customer_name ? `Client: ${quote.customer_name}` : null,
        quote.valid_until ? `Valid Until: ${String(quote.valid_until).slice(0, 10)}` : null,
        quote.estimated_wattage ? `Est. System Load: ${quote.estimated_wattage}W` : null,
        `────────────────`,
    ].filter(Boolean);

    for (const item of quote.items ?? []) {
        const w = Number(item.warranty_months || 0) > 0 ? ` [${item.warranty_months}M]` : '';
        lines.push(`• *${String(item.slot || 'PART').toUpperCase()}:* ${item.name} × ${num(item.quantity, 0)}${w} — ${money(item.line_total, currency)}`);
    }

    lines.push(`────────────────`);
    lines.push(`Hardware Subtotal: ${money(quote.subtotal, currency)}`);
    if (Number(quote.assembly_fee) > 0) lines.push(`Assembly & Stress Test: ${money(quote.assembly_fee, currency)}`);
    if (Number(quote.discount) > 0) lines.push(`Bundle Discount: − ${money(quote.discount, currency)}`);
    lines.push(`*GRAND TOTAL: ${money(quote.total, currency)}*`);
    if (quote.notes) {
        lines.push(``);
        lines.push(`_Note: ${quote.notes}_`);
    }
    lines.push(``);
    lines.push(`Reply here to confirm your build! — _ALTRIX POS_`);

    const phone = normalizeSriLankanPhone(phoneOverride || quote.customer_phone || '');
    const text = encodeURIComponent(lines.join('\n'));
    return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}
