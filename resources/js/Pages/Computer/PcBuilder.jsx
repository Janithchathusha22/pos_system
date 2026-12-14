import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, Table, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';
import { buildQuoteWhatsAppUrl } from '../../lib/whatsapp';

const PC_SLOTS = [
    { key: 'cpu', label: 'Processor (CPU)', icon: 'CPU', hint: 'Ryzen / Intel Core' },
    { key: 'motherboard', label: 'Motherboard', icon: 'MB', hint: 'AM5 / AM4 / LGA1700' },
    { key: 'ram', label: 'Memory (RAM)', icon: 'RAM', hint: 'DDR4 / DDR5 Kit' },
    { key: 'gpu', label: 'Graphics Card (GPU)', icon: 'GPU', hint: 'GeForce RTX / Radeon' },
    { key: 'storage', label: 'Primary NVMe / SSD', icon: 'SSD', hint: 'OS & Boot Drive' },
    { key: 'storage_2', label: 'Secondary SSD / HDD', icon: 'HDD', hint: 'Extra Game / Media Storage', matchSlot: 'storage' },
    { key: 'psu', label: 'Power Supply (PSU)', icon: 'PSU', hint: '80+ Bronze / Gold' },
    { key: 'casing', label: 'PC Case / Chassis', icon: 'CASE', hint: 'ATX / mATX Airflow' },
    { key: 'cooler', label: 'CPU Cooler / AIO', icon: 'COOL', hint: 'Air Tower / Liquid AIO' },
    { key: 'monitor', label: 'Monitor & Peripherals', icon: 'MON', hint: 'IPS Gaming Display / KB+M' },
];

export default function PcBuilder({ products = [], customers = [], quotes }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency ?? 'LKR';

    const [slots, setSlots] = useState({});
    const [previewQuote, setPreviewQuote] = useState(null);

    const form = useForm({
        build_title: 'Custom Gaming & Workstation Rig',
        customer_id: '',
        customer_name: '',
        customer_phone: '',
        assembly_fee: 3500,
        discount: 0,
        valid_days: 7,
        notes: '',
        items: [],
    });

    const productsById = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products]);

    const pickSlot = (slotKey, productId) => {
        if (!productId) {
            setSlots((prev) => {
                const next = { ...prev };
                delete next[slotKey];
                return next;
            });
            return;
        }
        const product = productsById.get(String(productId));
        if (!product) return;
        setSlots((prev) => ({
            ...prev,
            [slotKey]: {
                product_id: product.id,
                quantity: prev[slotKey]?.quantity ?? 1,
                unit_price: product.sell_price,
            },
        }));
    };

    const updateSlotQty = (slotKey, qty) => {
        setSlots((prev) => ({
            ...prev,
            [slotKey]: { ...prev[slotKey], quantity: Math.max(1, Number(qty) || 1) },
        }));
    };

    // Live compatibility, wattage & pricing analysis (mirrors PcCompatibilityService)
    const analysis = useMemo(() => {
        let drawWatts = 0;
        let psuCapacity = 0;
        let subtotal = 0;
        const selected = {};

        for (const [slotKey, entry] of Object.entries(slots)) {
            const prod = productsById.get(String(entry.product_id));
            if (!prod) continue;
            const qty = Math.max(1, Number(entry.quantity || 1));
            const watts = Number(prod.meta?.wattage || 0);
            selected[slotKey] = { ...entry, product: prod, quantity: qty };
            subtotal += Number(prod.sell_price || 0) * qty;

            if (slotKey === 'psu') {
                psuCapacity = Math.max(psuCapacity, watts);
            } else {
                drawWatts += watts * qty;
            }
        }

        const hasCore = Boolean(selected.cpu || selected.motherboard || selected.gpu);
        const estimatedWattage = hasCore ? drawWatts + 40 : drawWatts;
        const recommendedPsu = estimatedWattage > 0 ? Math.ceil((estimatedWattage * 1.25) / 50) * 50 : 0;

        const warnings = [];
        const cpuSocket = (selected.cpu?.product?.meta?.socket || '').toUpperCase().trim();
        const mbSocket = (selected.motherboard?.product?.meta?.socket || '').toUpperCase().trim();
        if (cpuSocket && mbSocket && cpuSocket !== mbSocket) {
            warnings.push(`Socket mismatch: CPU is ${cpuSocket} while Motherboard is ${mbSocket}.`);
        }

        const ramType = (selected.ram?.product?.meta?.ram_type || '').toUpperCase().trim();
        const mbRam = (selected.motherboard?.product?.meta?.ram_type || '').toUpperCase().trim();
        if (ramType && mbRam && ramType !== mbRam) {
            warnings.push(`Memory mismatch: RAM is ${ramType} while Motherboard requires ${mbRam}.`);
        }

        if (psuCapacity > 0 && estimatedWattage > 0) {
            if (psuCapacity < estimatedWattage) {
                warnings.push(`PSU underpowered: ${psuCapacity}W PSU selected for ${estimatedWattage}W load (recommend ${recommendedPsu}W+).`);
            } else if (psuCapacity < recommendedPsu) {
                warnings.push(`Tight PSU headroom: ${psuCapacity}W selected; ${recommendedPsu}W+ recommended for 25% headroom.`);
            }
        }

        const assembly = Math.max(0, Number(form.data.assembly_fee || 0));
        const discount = Math.max(0, Number(form.data.discount || 0));
        const total = Math.max(0, subtotal + assembly - discount);

        return {
            selected,
            selectedCount: Object.keys(selected).length,
            estimatedWattage,
            psuCapacity,
            recommendedPsu,
            warnings,
            subtotal,
            total,
        };
    }, [slots, productsById, form.data.assembly_fee, form.data.discount]);

    const onCustomerSelect = (id) => {
        const cust = customers.find((c) => String(c.id) === String(id));
        form.setData((prev) => ({
            ...prev,
            customer_id: id,
            customer_name: cust ? cust.name : prev.customer_name,
            customer_phone: cust ? cust.phone || '' : prev.customer_phone,
        }));
    };

    const submitQuote = (e) => {
        e.preventDefault();
        const items = Object.entries(analysis.selected).map(([slot, row]) => ({
            slot,
            product_id: row.product.id,
            quantity: row.quantity,
            unit_price: row.product.sell_price,
        }));
        if (items.length === 0) return;

        router.post(
            '/computer/pc-builder',
            {
                ...form.data,
                items,
            },
            {
                preserveScroll: true,
            },
        );
    };

    const printA4Quote = (quote) => {
        setPreviewQuote(quote);
        setTimeout(() => {
            document.documentElement.style.setProperty('--receipt-width', '210mm');
            window.print();
            setTimeout(() => document.documentElement.style.removeProperty('--receipt-width'), 400);
        }, 100);
    };

    const psuLoadPct = analysis.psuCapacity > 0 ? Math.min(100, Math.round((analysis.estimatedWattage / analysis.psuCapacity) * 100)) : 0;

    return (
        <>
            <Head title={t('PC Builder & Quotes')} />
            <TechHero
                eyebrow={t('Custom Rig Studio')}
                title={t('Custom PC Builder & Quotations')}
                subtitle={t('Configure compatible rigs, check live TDP wattage & socket match, print A4 quotes, and load into POS in 1 click.')}
                stats={[
                    { label: t('Slots Filled'), value: `${analysis.selectedCount} / ${PC_SLOTS.length}` },
                    { label: t('System Load'), value: `${analysis.estimatedWattage} W`, tone: 'text-sky-300' },
                    {
                        label: t('Compatibility'),
                        value: analysis.selectedCount === 0 ? '—' : analysis.warnings.length === 0 ? '✓ PASS' : `${analysis.warnings.length} WARN`,
                        tone: analysis.warnings.length ? 'text-amber-300' : 'text-emerald-300',
                    },
                    { label: t('Rig Total'), value: money(analysis.total, currency), tone: 'text-emerald-300' },
                ]}
            >
                <Button href="/computer/repairs" variant="secondary" className="border-white/15 bg-white/10 text-white hover:bg-white/20">
                    {t('Repairs')}
                </Button>
                <Button href="/pos" variant="accent">
                    ⚡ {t('POS Terminal')}
                </Button>
            </TechHero>

            <div className="grid gap-5 lg:grid-cols-12">
                {/* Left: 10-Slot Rig Configurator */}
                <div className="space-y-3 lg:col-span-8">
                    <Card
                        title={t('Component Rig Slots')}
                        actions={
                            analysis.selectedCount > 0 && (
                                <Button size="sm" variant="ghost" onClick={() => setSlots({})}>
                                    {t('Clear All Slots')}
                                </Button>
                            )
                        }
                    >
                        <div className="space-y-2.5">
                            {PC_SLOTS.map((slot) => {
                                const targetSlot = slot.matchSlot || slot.key;
                                const matching = products.filter((p) => (p.meta?.pc_slot || '').toLowerCase() === targetSlot);
                                const others = products.filter((p) => (p.meta?.pc_slot || '').toLowerCase() !== targetSlot);
                                const current = analysis.selected[slot.key];
                                const prod = current?.product;

                                return (
                                    <div
                                        key={slot.key}
                                        className={`rounded-2xl border p-3 transition ${prod ? 'border-brand-500/40 bg-brand-50/35' : 'border-line bg-surface hover:border-ink/20'
                                            }`}
                                    >
                                        <div className="grid items-center gap-2.5 sm:grid-cols-12">
                                            <div className="flex items-center gap-2.5 sm:col-span-4">
                                                <div
                                                    className={`flex h-9 w-11 shrink-0 items-center justify-center rounded-xl text-[11px] font-extrabold tracking-wider ${prod ? 'bg-brand-600 text-white' : 'bg-paper text-ink-soft'
                                                        }`}
                                                >
                                                    {slot.icon}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="truncate text-sm font-bold text-ink">{t(slot.label)}</div>
                                                    <div className="truncate text-[11px] text-ink-soft">{slot.hint}</div>
                                                </div>
                                            </div>

                                            <div className="sm:col-span-5">
                                                <Select
                                                    value={slots[slot.key]?.product_id ?? ''}
                                                    onChange={(e) => pickSlot(slot.key, e.target.value)}
                                                    className="h-10 text-xs font-medium"
                                                >
                                                    <option value="">— {t('Select component')} —</option>
                                                    {matching.length > 0 && (
                                                        <optgroup label={`${slot.label} (${matching.length})`}>
                                                            {matching.map((p) => (
                                                                <option key={p.id} value={p.id}>
                                                                    {p.name} · {money(p.sell_price, currency)} ({p.stock > 0 ? `${p.stock} in stock` : 'Order'})
                                                                </option>
                                                            ))}
                                                        </optgroup>
                                                    )}
                                                    {others.length > 0 && (
                                                        <optgroup label={t('Other Catalog Hardware')}>
                                                            {others.map((p) => (
                                                                <option key={p.id} value={p.id}>
                                                                    {p.name} · {money(p.sell_price, currency)}
                                                                </option>
                                                            ))}
                                                        </optgroup>
                                                    )}
                                                </Select>
                                            </div>

                                            <div className="flex items-center justify-end gap-2 sm:col-span-3">
                                                {prod ? (
                                                    <>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            max="16"
                                                            value={current.quantity}
                                                            onChange={(e) => updateSlotQty(slot.key, e.target.value)}
                                                            className="tabular h-9 w-12 rounded-lg border border-line bg-white text-center text-xs font-bold"
                                                            title={t('Quantity')}
                                                        />
                                                        <div className="min-w-[5.5rem] text-right">
                                                            <div className="tabular text-xs font-extrabold text-brand-700">
                                                                {money(prod.sell_price * current.quantity, currency)}
                                                            </div>
                                                            <div className="flex justify-end gap-1 text-[10px] text-ink-soft">
                                                                {prod.warranty_months > 0 && <span>{prod.warranty_months}M</span>}
                                                                {prod.meta?.socket && <span>· {prod.meta.socket}</span>}
                                                                {prod.meta?.ram_type && <span>· {prod.meta.ram_type}</span>}
                                                                {prod.meta?.wattage > 0 && <span>· {prod.meta.wattage}W</span>}
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => pickSlot(slot.key, '')}
                                                            className="rounded-lg p-1 text-xs text-ink-soft hover:bg-danger-50 hover:text-danger-600"
                                                            title={t('Remove')}
                                                        >
                                                            ✕
                                                        </button>
                                                    </>
                                                ) : (
                                                    <span className="text-xs text-ink-soft">—</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>
                </div>

                {/* Right: Live Compatibility, PSU Meter & Save Quote */}
                <div className="space-y-4 lg:col-span-4">
                    <Card title={t('Compatibility & Power Analysis')}>
                        <div className="rounded-2xl border border-line bg-paper/70 p-3.5">
                            <div className="flex items-baseline justify-between">
                                <span className="text-xs font-semibold text-ink-soft">{t('Estimated System Draw')}</span>
                                <span className="tabular text-xl font-extrabold text-ink">{analysis.estimatedWattage} W</span>
                            </div>
                            <div className="mt-1 flex items-center justify-between text-[11px] text-ink-soft">
                                <span>
                                    {t('Recommended PSU')}: <b className="text-ink">{analysis.recommendedPsu > 0 ? `${analysis.recommendedPsu}W+` : '—'}</b>
                                </span>
                                {analysis.psuCapacity > 0 && (
                                    <span>
                                        {t('Selected PSU')}: <b className="text-brand-700">{analysis.psuCapacity}W ({psuLoadPct}%)</b>
                                    </span>
                                )}
                            </div>
                            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line">
                                <div
                                    className={`h-full rounded-full transition-all ${analysis.psuCapacity === 0
                                            ? 'bg-brand-500'
                                            : psuLoadPct > 90
                                                ? 'bg-danger-600'
                                                : psuLoadPct > 78
                                                    ? 'bg-saffron-500'
                                                    : 'bg-brand-600'
                                        }`}
                                    style={{
                                        width: `${analysis.psuCapacity > 0 ? psuLoadPct : Math.min(100, Math.round(analysis.estimatedWattage / 8))}%`,
                                    }}
                                />
                            </div>
                        </div>

                        <div className="mt-3 space-y-2">
                            {analysis.selectedCount === 0 ? (
                                <div className="rounded-xl border border-dashed border-line p-3 text-center text-xs text-ink-soft">
                                    {t('Pick CPU, Motherboard, RAM, GPU & PSU to validate hardware compatibility.')}
                                </div>
                            ) : analysis.warnings.length === 0 ? (
                                <div className="flex items-center gap-2 rounded-xl border border-brand-500/30 bg-brand-50 px-3 py-2.5 text-xs font-bold text-brand-700">
                                    <span>✓</span>
                                    <span>{t('All selected components pass socket, DDR & PSU headroom checks.')}</span>
                                </div>
                            ) : (
                                analysis.warnings.map((warn, idx) => (
                                    <div key={idx} className="rounded-xl border border-danger-600/30 bg-danger-50 px-3 py-2 text-xs font-semibold text-danger-600">
                                        ⚠ {warn}
                                    </div>
                                ))
                            )}
                        </div>

                        <form onSubmit={submitQuote} className="mt-4 space-y-3 border-t border-line pt-4">
                            <Field label={t('Build Title')} error={form.errors.build_title}>
                                <Input value={form.data.build_title} onChange={(e) => form.setData('build_title', e.target.value)} />
                            </Field>

                            <Field label={t('Existing Customer (Optional)')}>
                                <Select value={form.data.customer_id} onChange={(e) => onCustomerSelect(e.target.value)}>
                                    <option value="">{t('Walk-in / New Client')}</option>
                                    {customers.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name} {c.phone ? `(${c.phone})` : ''}
                                        </option>
                                    ))}
                                </Select>
                            </Field>

                            <div className="grid grid-cols-2 gap-2">
                                <Field label={t('Client Name')}>
                                    <Input placeholder="Kasun Perera" value={form.data.customer_name} onChange={(e) => form.setData('customer_name', e.target.value)} />
                                </Field>
                                <Field label={t('Phone / WhatsApp')}>
                                    <Input placeholder="0771234567" value={form.data.customer_phone} onChange={(e) => form.setData('customer_phone', e.target.value)} />
                                </Field>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <Field label={t('Assembly Fee')}>
                                    <Input
                                        type="number"
                                        min="0"
                                        value={form.data.assembly_fee}
                                        onChange={(e) => form.setData('assembly_fee', e.target.value)}
                                    />
                                </Field>
                                <Field label={t('Bundle Discount')}>
                                    <Input
                                        type="number"
                                        min="0"
                                        value={form.data.discount}
                                        onChange={(e) => form.setData('discount', e.target.value)}
                                    />
                                </Field>
                            </div>

                            <Field label={t('Notes / Cable Management / OS')}>
                                <Input
                                    placeholder="Includes BIOS update, XMP/EXPO profile & stress test"
                                    value={form.data.notes}
                                    onChange={(e) => form.setData('notes', e.target.value)}
                                />
                            </Field>

                            <div className="rounded-2xl bg-paper p-3.5 text-sm">
                                <div className="flex justify-between text-xs text-ink-soft">
                                    <span>
                                        {t('Hardware Subtotal')} ({analysis.selectedCount} {t('slots')})
                                    </span>
                                    <span className="tabular font-semibold text-ink">{money(analysis.subtotal, currency)}</span>
                                </div>
                                <div className="mt-1 flex justify-between text-xs text-ink-soft">
                                    <span>{t('Assembly & Testing')}</span>
                                    <span className="tabular font-semibold text-ink">+ {money(form.data.assembly_fee || 0, currency)}</span>
                                </div>
                                {Number(form.data.discount) > 0 && (
                                    <div className="mt-1 flex justify-between text-xs text-brand-700">
                                        <span>{t('Bundle Discount')}</span>
                                        <span className="tabular font-semibold">− {money(form.data.discount, currency)}</span>
                                    </div>
                                )}
                                <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2">
                                    <span className="font-bold">{t('Quotation Total')}</span>
                                    <span className="tabular text-xl font-extrabold text-brand-700">{money(analysis.total, currency)}</span>
                                </div>
                            </div>

                            <Button type="submit" size="lg" className="w-full rounded-xl" disabled={analysis.selectedCount === 0 || form.processing}>
                                {t('Save Official PC Quotation')}
                            </Button>
                        </form>
                    </Card>
                </div>
            </div>

            {/* Saved Quotations Table */}
            <Card title={t('Saved PC Build Quotations')} padded={false} className="mt-6">
                {(!quotes?.data || quotes.data.length === 0) ? (
                    <Empty>{t('No PC build quotations saved yet.')}</Empty>
                ) : (
                    <Table
                        head={[
                            t('Quote No'),
                            t('Build & Client'),
                            t('Wattage & Warnings'),
                            t('Valid Until'),
                            t('Status'),
                            { label: t('Total'), right: true },
                            { label: t('Actions'), right: true },
                        ]}
                    >
                        {quotes.data.map((q) => (
                            <tr key={q.id}>
                                <td className="px-4 py-3 font-mono text-xs font-bold">{q.quote_no}</td>
                                <td className="px-4 py-3">
                                    <div className="font-semibold text-ink">{q.build_title}</div>
                                    <div className="text-xs text-ink-soft">
                                        {q.customer_name || 'Walk-in'} {q.customer_phone ? `· ${q.customer_phone}` : ''} · {(q.items || []).length} parts
                                    </div>
                                </td>
                                <td className="px-4 py-3 text-xs">
                                    <span className="font-semibold">{q.estimated_wattage}W</span>
                                    {q.compatibility_notes?.length > 0 ? (
                                        <Badge tone="warn" className="ml-1.5">
                                            {q.compatibility_notes.length} warn
                                        </Badge>
                                    ) : (
                                        <Badge tone="brand" className="ml-1.5">
                                            Compatible
                                        </Badge>
                                    )}
                                </td>
                                <td className="px-4 py-3 text-xs text-ink-soft">{q.valid_until?.slice(0, 10) || '—'}</td>
                                <td className="px-4 py-3">
                                    <Badge tone={q.status === 'converted' ? 'brand' : q.status === 'expired' ? 'danger' : 'neutral'}>
                                        {q.status}
                                    </Badge>
                                </td>
                                <td className="tabular px-4 py-3 text-right font-bold">{money(q.total, currency)}</td>
                                <td className="px-4 py-3 text-right">
                                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                                        <Button size="sm" variant="secondary" onClick={() => setPreviewQuote(q)}>
                                            {t('Print A4')}
                                        </Button>
                                        <a
                                            href={buildQuoteWhatsAppUrl(q, tenant)}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                                        >
                                            💬 {t('WhatsApp')}
                                        </a>
                                        {q.converted_sale_id ? (
                                            <Button size="sm" variant="secondary" href={`/pos/sales/${q.converted_sale_id}`}>
                                                ✓ {t('Invoice')}
                                            </Button>
                                        ) : (
                                            <Button size="sm" variant="accent" href={`/pos?quote=${q.id}`}>
                                                ⚡ {t('Bill in POS')}
                                            </Button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Card>

            {/* Printable A4 Quotation Modal */}
            <Modal open={Boolean(previewQuote)} wide title={previewQuote ? `${previewQuote.quote_no} · ${previewQuote.build_title}` : ''} onClose={() => setPreviewQuote(null)}>
                {previewQuote && (
                    <div>
                        <div className="print-area rounded-xl border border-line bg-white p-6 text-xs text-ink print:border-0 print:p-4">
                            <div className="flex items-start justify-between border-b-2 border-ink pb-4">
                                <div>
                                    <div className="text-[10px] font-extrabold uppercase tracking-widest text-brand-700">Custom PC Build Quotation</div>
                                    <h2 className="mt-0.5 text-xl font-extrabold">{tenant?.name}</h2>
                                    {tenant?.phone && <div className="text-ink-soft">Tel: {tenant.phone}</div>}
                                </div>
                                <div className="text-right">
                                    <div className="font-mono text-base font-extrabold">{previewQuote.quote_no}</div>
                                    <div className="text-ink-soft">Valid Until: {previewQuote.valid_until?.slice(0, 10)}</div>
                                    <div className="mt-1 font-bold">{previewQuote.customer_name}</div>
                                    {previewQuote.customer_phone && <div className="text-ink-soft">{previewQuote.customer_phone}</div>}
                                </div>
                            </div>

                            <div className="mt-3 flex items-center justify-between rounded-lg bg-paper px-3 py-2">
                                <span className="font-bold">{previewQuote.build_title}</span>
                                <span className="font-semibold text-brand-700">Est. System Load: {previewQuote.estimated_wattage}W</span>
                            </div>

                            <table className="mt-3 w-full text-left">
                                <thead className="border-b border-line text-[10px] uppercase text-ink-soft">
                                    <tr>
                                        <th className="py-2">Slot</th>
                                        <th className="py-2">Component</th>
                                        <th className="py-2 text-center">Warranty</th>
                                        <th className="py-2 text-center">Qty</th>
                                        <th className="py-2 text-right">Unit Price</th>
                                        <th className="py-2 text-right">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {(previewQuote.items || []).map((item, i) => (
                                        <tr key={i}>
                                            <td className="py-2 font-bold uppercase text-ink-soft">{item.slot}</td>
                                            <td className="py-2 font-semibold">{item.name}</td>
                                            <td className="py-2 text-center">{item.warranty_months > 0 ? `${item.warranty_months}M` : '—'}</td>
                                            <td className="tabular py-2 text-center">{num(item.quantity, 0)}</td>
                                            <td className="tabular py-2 text-right">{money(item.unit_price, currency)}</td>
                                            <td className="tabular py-2 text-right font-bold">{money(item.line_total, currency)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="mt-4 flex justify-end">
                                <div className="w-64 space-y-1 border-t border-line pt-2 text-xs">
                                    <div className="flex justify-between">
                                        <span className="text-ink-soft">Subtotal</span>
                                        <span className="tabular font-semibold">{money(previewQuote.subtotal, currency)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-ink-soft">Assembly & Stress Test</span>
                                        <span className="tabular font-semibold">{money(previewQuote.assembly_fee, currency)}</span>
                                    </div>
                                    {Number(previewQuote.discount) > 0 && (
                                        <div className="flex justify-between text-brand-700">
                                            <span>Bundle Discount</span>
                                            <span className="tabular font-semibold">− {money(previewQuote.discount, currency)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between border-t border-ink pt-1.5 text-sm font-extrabold">
                                        <span>Grand Total</span>
                                        <span className="tabular">{money(previewQuote.total, currency)}</span>
                                    </div>
                                </div>
                            </div>

                            {previewQuote.notes && <p className="mt-3 rounded bg-paper p-2 text-[11px] text-ink-soft">Note: {previewQuote.notes}</p>}
                            <p className="mt-4 text-[10px] text-ink-soft">
                                * Prices & stock availability are subject to market fluctuations after the validity date. Authorized Sri Lankan agent warranties apply per component.
                            </p>
                        </div>

                            <div className="mt-4 flex flex-wrap justify-end gap-2">
                                <Button variant="secondary" onClick={() => setPreviewQuote(null)}>
                                    {t('Close')}
                                </Button>
                                <a
                                    href={buildQuoteWhatsAppUrl(previewQuote, tenant)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                                >
                                    💬 {t('Send Quote on WhatsApp')}
                                </a>
                                <Button onClick={() => printA4Quote(previewQuote)}>{t('Print Quotation')}</Button>
                            </div>
                        </div>
                )}
                    </Modal>
        </>
            );
}
