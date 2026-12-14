import { Head, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import BarcodeSvg from '../../Components/BarcodeSvg';
import { Badge, Button, Card, Checkbox, Empty, Field, Input, PageHeader, Select } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

const STICKER_PRESETS = [
    { key: '38x25', label: '38 × 25 mm (Small Thermal)', widthMm: 38, heightMm: 25, rollWidth: '38mm', barHeight: 24, a4: false },
    { key: '50x25', label: '50 × 25 mm (Standard Retail / PC)', widthMm: 50, heightMm: 25, rollWidth: '50mm', barHeight: 28, a4: false },
    { key: '50x30', label: '50 × 30 mm (Warranty / Pharmacy)', widthMm: 50, heightMm: 30, rollWidth: '50mm', barHeight: 34, a4: false },
    { key: 'a4', label: 'A4 Sheet (3-Column Grid)', widthMm: 62, heightMm: 32, rollWidth: '210mm', barHeight: 34, a4: true },
];

export default function Barcodes({ products = [], categories = [] }) {
    const { t, tr } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency ?? 'LKR';

    const [search, setSearch] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [presetKey, setPresetKey] = useState('50x25');
    const [opts, setOpts] = useState({
        showShop: true,
        showPrice: true,
        showWarranty: true,
        showRack: false,
    });
    const [queue, setQueue] = useState([]);
    const [custom, setCustom] = useState({ name: '', code: '', price: '', warranty_months: '', copies: 1 });

    const preset = STICKER_PRESETS.find((p) => p.key === presetKey) ?? STICKER_PRESETS[1];

    const filteredProducts = useMemo(() => {
        const term = search.trim().toLowerCase();
        return products
            .filter((p) => !categoryId || String(p.category_id) === String(categoryId))
            .filter((p) => !term || p.name.toLowerCase().includes(term) || p.sku?.toLowerCase().includes(term) || p.barcode?.toLowerCase().includes(term))
            .slice(0, 40);
    }, [products, search, categoryId]);

    const addToQueue = (product, copies = 1) => {
        setQueue((prev) => {
            const existing = prev.find((item) => item.key === `p-${product.id}`);
            if (existing) {
                return prev.map((item) => (item.key === existing.key ? { ...item, copies: item.copies + copies } : item));
            }
            return [
                ...prev,
                {
                    key: `p-${product.id}`,
                    name: product.name,
                    code: product.barcode,
                    price: product.sell_price,
                    warranty_months: product.warranty_months,
                    rack_location: product.rack_location,
                    copies,
                },
            ];
        });
    };

    const addCustomSticker = (e) => {
        e.preventDefault();
        if (!custom.code.trim()) return;
        setQueue((prev) => [
            ...prev,
            {
                key: `c-${Date.now()}`,
                name: custom.name.trim() || custom.code.trim(),
                code: custom.code.trim(),
                price: custom.price ? Number(custom.price) : 0,
                warranty_months: custom.warranty_months ? Number(custom.warranty_months) : 0,
                rack_location: '',
                copies: Math.max(1, Number(custom.copies) || 1),
            },
        ]);
        setCustom({ name: '', code: '', price: '', warranty_months: '', copies: 1 });
    };

    const updateCopies = (key, copies) => {
        const qty = Math.max(1, Math.min(200, Number(copies) || 1));
        setQueue((prev) => prev.map((item) => (item.key === key ? { ...item, copies: qty } : item)));
    };

    const removeQueued = (key) => setQueue((prev) => prev.filter((item) => item.key !== key));

    const expandedLabels = useMemo(() => {
        const out = [];
        for (const item of queue) {
            for (let i = 0; i < item.copies; i++) {
                out.push({ ...item, instanceKey: `${item.key}-${i}` });
            }
        }
        return out;
    }, [queue]);

    const printStickers = () => {
        document.documentElement.style.setProperty('--receipt-width', preset.rollWidth);
        setTimeout(() => {
            window.print();
            setTimeout(() => document.documentElement.style.removeProperty('--receipt-width'), 400);
        }, 80);
    };

    return (
        <>
            <Head title={t('Barcode Stickers')} />
            <PageHeader
                title={t('Barcode & Price Tag Sticker Generator')}
                subtitle={t('Print scannable Code-128 thermal stickers (38×25mm / 50×25mm / A4) with price, SKU, and warranty badge.')}
                actions={
                    <>
                        {queue.length > 0 && (
                            <Button variant="ghost" onClick={() => setQueue([])}>
                                {t('Clear Queue')}
                            </Button>
                        )}
                        <Button variant="accent" size="lg" disabled={expandedLabels.length === 0} onClick={printStickers}>
                            🖨 {t('Print Stickers')} ({expandedLabels.length})
                        </Button>
                    </>
                }
            />

            <div className="grid gap-5 lg:grid-cols-12">
                {/* Left 5 cols: Product Picker + Custom S/N Tag */}
                <div className="space-y-4 lg:col-span-5">
                    <Card title={t('Pick Products from Catalog')}>
                        <div className="mb-3 flex gap-2">
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t('Search name, SKU or barcode…')}
                                className="flex-1"
                            />
                            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-36 text-xs">
                                <option value="">{t('All')}</option>
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {tr(c.name)}
                                    </option>
                                ))}
                            </Select>
                        </div>

                        <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
                            {filteredProducts.length === 0 && <Empty>{t('No products match.')}</Empty>}
                            {filteredProducts.map((p) => (
                                <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-paper/60">
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-bold text-ink">{p.name}</div>
                                        <div className="font-mono text-[10px] text-ink-soft">
                                            {p.barcode} · {money(p.sell_price, currency)}
                                            {p.warranty_months > 0 && ` · ${p.warranty_months}M`}
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 gap-1">
                                        <Button size="sm" variant="secondary" onClick={() => addToQueue(p, 1)}>
                                            +1
                                        </Button>
                                        <Button size="sm" variant="ghost" onClick={() => addToQueue(p, 5)}>
                                            +5
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </Card>

                    <Card title={t('Custom Barcode / Serial Tag')}>
                        <form className="grid grid-cols-2 gap-2.5" onSubmit={addCustomSticker}>
                            <Field label={t('Label Title')} className="col-span-2">
                                <Input
                                    placeholder="e.g. Custom Gaming Rig / Serial Tag"
                                    value={custom.name}
                                    onChange={(e) => setCustom({ ...custom, name: e.target.value })}
                                />
                            </Field>
                            <Field label={t('Barcode / S/N')}>
                                <Input
                                    className="font-mono"
                                    placeholder="SN-RTX4060-001"
                                    value={custom.code}
                                    onChange={(e) => setCustom({ ...custom, code: e.target.value })}
                                />
                            </Field>
                            <Field label={t('Price (Optional)')}>
                                <Input
                                    type="number"
                                    min="0"
                                    placeholder="0"
                                    value={custom.price}
                                    onChange={(e) => setCustom({ ...custom, price: e.target.value })}
                                />
                            </Field>
                            <Field label={t('Warranty (Months)')}>
                                <Input
                                    type="number"
                                    min="0"
                                    placeholder="36"
                                    value={custom.warranty_months}
                                    onChange={(e) => setCustom({ ...custom, warranty_months: e.target.value })}
                                />
                            </Field>
                            <Field label={t('Copies')}>
                                <Input
                                    type="number"
                                    min="1"
                                    value={custom.copies}
                                    onChange={(e) => setCustom({ ...custom, copies: e.target.value })}
                                />
                            </Field>
                            <Button type="submit" variant="secondary" className="col-span-2">
                                + {t('Add Custom Tag')}
                            </Button>
                        </form>
                    </Card>
                </div>

                {/* Right 7 cols: Label Settings + Queue + Live Print Sheet */}
                <div className="space-y-4 lg:col-span-7">
                    <Card title={t('Thermal Sticker Layout & Options')}>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label={t('Sticker Roll / Paper Size')}>
                                <Select value={presetKey} onChange={(e) => setPresetKey(e.target.value)}>
                                    {STICKER_PRESETS.map((p) => (
                                        <option key={p.key} value={p.key}>
                                            {p.label}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-4">
                                <Checkbox label={t('Shop Name')} checked={opts.showShop} onChange={(e) => setOpts({ ...opts, showShop: e.target.checked })} />
                                <Checkbox label={t('Price')} checked={opts.showPrice} onChange={(e) => setOpts({ ...opts, showPrice: e.target.checked })} />
                                <Checkbox label={t('Warranty')} checked={opts.showWarranty} onChange={(e) => setOpts({ ...opts, showWarranty: e.target.checked })} />
                                <Checkbox label={t('Rack')} checked={opts.showRack} onChange={(e) => setOpts({ ...opts, showRack: e.target.checked })} />
                            </div>
                        </div>

                        {queue.length > 0 && (
                            <div className="mt-4 border-t border-line pt-3">
                                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">{t('Print Queue')}</div>
                                <div className="space-y-1.5">
                                    {queue.map((item) => (
                                        <div key={item.key} className="flex items-center justify-between gap-2 rounded-xl bg-paper px-3 py-1.5 text-xs">
                                            <span className="truncate font-semibold">
                                                {item.name} <span className="font-mono text-ink-soft">({item.code})</span>
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[11px] text-ink-soft">{t('Copies')}:</span>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    max="200"
                                                    value={item.copies}
                                                    onChange={(e) => updateCopies(item.key, e.target.value)}
                                                    className="tabular h-7 w-14 rounded-lg border border-line bg-white text-center text-xs font-bold"
                                                />
                                                <button type="button" onClick={() => removeQueued(item.key)} className="text-ink-soft hover:text-danger-600">
                                                    ✕
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </Card>

                    <Card
                        title={t('Live Print Preview')}
                        actions={<Badge tone="brand">{preset.label}</Badge>}
                    >
                        {expandedLabels.length === 0 ? (
                            <Empty>{t('Click +1 or +5 on any product on the left to preview printable barcode stickers.')}</Empty>
                        ) : (
                            <div
                                className={`print-area ${
                                    preset.a4
                                        ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3 print:gap-2 print:p-3'
                                        : 'flex flex-wrap gap-3 print:block print:gap-0'
                                }`}
                            >
                                {expandedLabels.map((lbl) => (
                                    <div
                                        key={lbl.instanceKey}
                                        style={{ width: `${preset.widthMm}mm`, minHeight: `${preset.heightMm}mm` }}
                                        className={`flex flex-col justify-between overflow-hidden rounded-lg border border-dashed border-ink/35 bg-white p-1.5 text-center text-black shadow-xs print:rounded-none print:border-0 print:shadow-none ${
                                            preset.a4 ? 'print:border print:border-black/20' : 'dosage-sticker mx-auto'
                                        }`}
                                    >
                                        <div>
                                            {opts.showShop && (
                                                <div className="truncate text-[7.5px] font-extrabold uppercase tracking-wider">
                                                    {tenant?.name ?? 'ALTRIX POS'}
                                                </div>
                                            )}
                                            <div className="truncate text-[8.5px] font-bold leading-tight">{lbl.name}</div>
                                        </div>

                                        <BarcodeSvg value={lbl.code} height={preset.barHeight} className="my-0.5 px-0.5" />

                                        <div className="flex items-center justify-between gap-1 text-[8px] font-extrabold leading-none">
                                            {opts.showPrice && Number(lbl.price) > 0 ? (
                                                <span className="tabular">{money(lbl.price, currency)}</span>
                                            ) : (
                                                <span />
                                            )}
                                            <div className="flex items-center gap-1">
                                                {opts.showRack && lbl.rack_location && <span className="font-mono text-[7px]">{lbl.rack_location}</span>}
                                                {opts.showWarranty && Number(lbl.warranty_months) > 0 && (
                                                    <span className="rounded bg-black px-1 py-0.5 text-[6.5px] font-bold text-white">
                                                        {lbl.warranty_months}M WARR
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>
                </div>
            </div>
        </>
    );
}
