import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Pagination, Select, Table, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

function daysUntil(date) {
    if (!date) return null;
    return Math.round((new Date(date) - new Date(new Date().toDateString())) / 86400000);
}

export default function Stock({
    movements,
    batches,
    pharmacyBatches = [],
    serials = null,
    serialSummary = null,
    serialProducts = [],
    serialFilters = {},
    products,
}) {
    const { t, tr } = useT();
    const { tenant } = usePage().props;
    const isPharmacy = Boolean(tenant?.features?.includes('pharmacy'));
    const isComputer = Boolean(tenant?.features?.includes('computer'));
    const hasSerials = Boolean(serials !== null);
    const currency = tenant?.currency ?? 'LKR';

    const [tab, setTab] = useState('all');
    const [serialSearch, setSerialSearch] = useState(serialFilters.serial_search ?? '');
    const [bulkOpen, setBulkOpen] = useState(false);

    const form = useForm({ product_id: '', quantity: '', note: '' });
    const bulkForm = useForm({ product_id: '', cost_price: '', serials_text: '', note: '' });

    const parsedBulkSerials = useMemo(() => {
        const list = (bulkForm.data.serials_text || '')
            .split(/[\r\n,;]+/)
            .map((s) => s.trim())
            .filter(Boolean);
        return [...new Set(list)];
    }, [bulkForm.data.serials_text]);

    const applySerialFilter = (overrides = {}) => {
        router.get(
            '/inventory/stock',
            {
                serial_search: serialSearch,
                serial_status: serialFilters.serial_status ?? 'all',
                serial_product_id: serialFilters.serial_product_id ?? '',
                ...overrides,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleCsvFile = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const text = String(e.target?.result ?? '');
            const merged = bulkForm.data.serials_text ? `${bulkForm.data.serials_text}\n${text}` : text;
            bulkForm.setData('serials_text', merged);
        };
        reader.readAsText(file);
    };

    const filteredPharmacyBatches = pharmacyBatches.filter((b) => {
        if (tab === 'expired') return b.days !== null && b.days <= 0;
        if (tab === '30') return b.days !== null && b.days > 0 && b.days <= 30;
        if (tab === '90') return b.days !== null && b.days > 30 && b.days <= 90;
        return true;
    });

    return (
        <>
            <Head title={isPharmacy ? t('Batch & Expiry') : hasSerials ? t('Serials & Stock') : t('Stock & Expiry')} />

            {hasSerials ? (
                <TechHero
                    eyebrow={t('Serial & IMEI Inventory')}
                    accent="sky"
                    title={t('Serial Numbers & Stock Control')}
                    subtitle={t('Track every serialized hardware unit from shelf to invoice, filter in-stock vs sold S/Ns, or bulk scan/import via CSV.')}
                    stats={[
                        { label: t('In Stock S/Ns'), value: num(serialSummary?.in_stock ?? 0, 0), tone: 'text-emerald-300' },
                        { label: t('Sold S/Ns'), value: num(serialSummary?.sold ?? 0, 0), tone: 'text-sky-300' },
                        { label: t('Total Tracked'), value: num((serialSummary?.in_stock ?? 0) + (serialSummary?.sold ?? 0), 0) },
                        { label: t('In-Stock Value'), value: money(serialSummary?.in_stock_value ?? 0, currency), tone: 'text-amber-300' },
                    ]}
                >
                    <Button variant="secondary" href="/inventory/grns/create" className="border-white/15 bg-white/10 text-white hover:bg-white/20">
                        + {t('Receive GRN')}
                    </Button>
                    <Button variant="accent" onClick={() => setBulkOpen(true)}>
                        + {t('Bulk Scan / CSV S/Ns')}
                    </Button>
                </TechHero>
            ) : (
                <PageHeader
                    title={isPharmacy ? t('Batch & Expiry') : t('Stock & Expiry')}
                    actions={
                        isPharmacy && (
                            <>
                                <Button variant="secondary" href="/inventory/returns">
                                    {t('Supplier Returns')}
                                </Button>
                                <Button href="/inventory/grns/create">+ {t('Receive GRN')}</Button>
                            </>
                        )
                    }
                />
            )}

            <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
                <div className="space-y-4">
                    {/* Serial Numbers Explorer for Computer & Phone Shops */}
                    {hasSerials && (
                        <Card
                            title={t('Serial Numbers Inventory Explorer')}
                            padded={false}
                            actions={
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {[
                                        ['all', t('All')],
                                        ['in_stock', t('In Stock')],
                                        ['sold', t('Sold')],
                                    ].map(([code, label]) => (
                                        <button
                                            key={code}
                                            type="button"
                                            onClick={() => applySerialFilter({ serial_status: code })}
                                            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                                                (serialFilters.serial_status ?? 'all') === code
                                                    ? 'bg-slate-900 text-white'
                                                    : 'bg-paper text-ink-soft hover:text-ink'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            }
                        >
                            <div className="flex flex-wrap items-center gap-2 border-b border-line/70 bg-paper/40 px-4 py-3">
                                <form
                                    className="flex flex-1 gap-2"
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        applySerialFilter();
                                    }}
                                >
                                    <Input
                                        value={serialSearch}
                                        onChange={(e) => setSerialSearch(e.target.value)}
                                        placeholder={t('Search S/N, IMEI, SKU, or Invoice No…')}
                                        className="h-9 flex-1 font-mono text-xs"
                                    />
                                    <Button type="submit" size="sm" variant="secondary">
                                        {t('Search')}
                                    </Button>
                                </form>
                                <Select
                                    className="h-9 w-56 text-xs"
                                    value={serialFilters.serial_product_id ?? ''}
                                    onChange={(e) => applySerialFilter({ serial_product_id: e.target.value })}
                                >
                                    <option value="">{t('All Serialized Products')}</option>
                                    {serialProducts.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </Select>
                            </div>

                            <Table
                                head={[
                                    t('Serial / IMEI'),
                                    t('Hardware Product'),
                                    t('Status'),
                                    t('Invoice / Customer'),
                                    { label: t('Cost'), right: true },
                                    { label: '', right: true },
                                ]}
                                empty={(serials?.data?.length ?? 0) === 0 && <Empty>{t('No matching serial numbers found.')}</Empty>}
                            >
                                {(serials?.data ?? []).map((sn) => (
                                    <tr key={sn.id} className="hover:bg-paper/60">
                                        <td className="px-4 py-2.5">
                                            <span className="rounded-lg bg-paper px-2 py-0.5 font-mono text-xs font-bold text-ink ring-1 ring-line">
                                                {sn.serial}
                                            </span>
                                            {sn.serial_2 && <div className="mt-0.5 font-mono text-[10px] text-ink-soft">IMEI2: {sn.serial_2}</div>}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <div className="font-semibold text-ink">{sn.product_name}</div>
                                            <div className="text-[11px] text-ink-soft">
                                                {sn.sku || '—'} {sn.warranty_months > 0 ? `· ${sn.warranty_months}M warranty` : ''}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <Badge tone={sn.status === 'in_stock' ? 'brand' : 'neutral'}>
                                                {sn.status === 'in_stock' ? t('In Stock') : t('Sold')}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-2.5 text-xs">
                                            {sn.sale_id ? (
                                                <div>
                                                    <Link href={`/pos/sales/${sn.sale_id}`} className="font-mono font-bold text-brand-700 hover:underline">
                                                        {sn.invoice_no}
                                                    </Link>
                                                    <div className="text-[11px] text-ink-soft">
                                                        {sn.customer_name || t('Walk-in')} · {sn.sold_at}
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-ink-soft">{t('Added')} {sn.created_at}</span>
                                            )}
                                        </td>
                                        <td className="tabular px-4 py-2.5 text-right text-xs font-semibold">
                                            {money(sn.cost_price, currency)}
                                        </td>
                                        <td className="px-4 py-2.5 text-right">
                                            {isComputer && (
                                                <Link
                                                    href={`/computer/warranties?lookup=${encodeURIComponent(sn.serial)}`}
                                                    className="text-xs font-semibold text-brand-600 hover:underline"
                                                >
                                                    {t('Warranty')} →
                                                </Link>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                            <div className="px-4 pb-3">
                                <Pagination links={serials?.links} />
                            </div>
                        </Card>
                    )}

                    {isPharmacy ? (
                        <Card
                            title={t('Medicine Batches (FEFO)')}
                            padded={false}
                            actions={
                                <div className="flex gap-1">
                                    {[
                                        ['all', t('All')],
                                        ['expired', t('Expired')],
                                        ['30', '≤ 30d'],
                                        ['90', '31–90d'],
                                    ].map(([k, label]) => (
                                        <button
                                            key={k}
                                            type="button"
                                            onClick={() => setTab(k)}
                                            className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                                                tab === k ? 'bg-brand-600 text-white' : 'bg-paper text-ink-soft hover:text-ink'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            }
                        >
                            <Table
                                head={[t('Medicine'), t('Batch / Rack'), t('Expiry'), t('Stock'), { label: t('MRP/Unit'), right: true }, '']}
                                empty={filteredPharmacyBatches.length === 0 && <Empty>{t('No batches in this view.')}</Empty>}
                            >
                                {filteredPharmacyBatches.map((b) => (
                                    <tr key={b.id} className="hover:bg-paper/60">
                                        <td className="px-4 py-2.5">
                                            <div className="font-semibold">
                                                {b.product_name} {b.strength || ''}
                                            </div>
                                            <div className="text-xs text-ink-soft">{b.generic_name || ''}</div>
                                        </td>
                                        <td className="px-4 py-2.5 text-xs">
                                            <div className="font-mono font-semibold">{b.batch_no}</div>
                                            {b.rack_location && (
                                                <div className="text-ink-soft">
                                                    {t('Rack')}: {b.rack_location}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-xs">
                                            <div>{b.expiry_date || '—'}</div>
                                            {b.days !== null && (
                                                <Badge tone={b.days <= 0 ? 'danger' : b.days <= 30 ? 'warn' : b.days <= 90 ? 'neutral' : 'brand'}>
                                                    {b.days <= 0 ? t('Expired') : t(':days days', { days: b.days })}
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-xs font-semibold">{b.stock_formatted}</td>
                                        <td className="tabular px-4 py-2.5 text-right">{money(b.mrp_per_unit, currency)}</td>
                                        <td className="px-4 py-2.5 text-right">
                                            <Link href={`/inventory/returns?batch_id=${b.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
                                                {t('Return')}
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        </Card>
                    ) : (
                        tenant?.features?.includes('batches') && (
                            <Card title={t('Batches by expiry (FEFO)')} padded={false}>
                                <Table head={[t('Product'), t('Batch'), t('Expiry'), { label: t('Quantity'), right: true }]} empty={batches.length === 0 && <Empty>{t('No batch stock.')}</Empty>}>
                                    {batches.map((batch) => {
                                        const days = daysUntil(batch.expiry_date);
                                        return (
                                            <tr key={batch.id}>
                                                <td className="px-4 py-2.5">{tr(batch.product?.name)}</td>
                                                <td className="px-4 py-2.5">{batch.batch_no}</td>
                                                <td className="px-4 py-2.5">
                                                    {batch.expiry_date ? (
                                                        <span className="flex items-center gap-2">
                                                            {batch.expiry_date.slice(0, 10)}
                                                            {days !== null && days <= 90 && (
                                                                <Badge tone={days <= 30 ? 'danger' : days <= 60 ? 'warn' : 'neutral'}>
                                                                    {days < 0 ? t('Expired') : t(':days days', { days })}
                                                                </Badge>
                                                            )}
                                                        </span>
                                                    ) : (
                                                        '—'
                                                    )}
                                                </td>
                                                <td className="tabular px-4 py-2.5 text-right">
                                                    {num(batch.quantity, 3)} {batch.product?.base_unit}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </Table>
                            </Card>
                        )
                    )}

                    <Card title={t('Stock ledger (latest 50)')} padded={false}>
                        <Table
                            head={[t('Date'), t('Product'), t('Type'), { label: t('Change'), right: true }, { label: t('Balance'), right: true }, t('Reference')]}
                            empty={movements.length === 0 && <Empty>{t('No movements.')}</Empty>}
                        >
                            {movements.map((movement) => (
                                <tr key={movement.id}>
                                    <td className="px-4 py-2.5 text-xs text-ink-soft">{new Date(movement.created_at).toLocaleString('en-GB')}</td>
                                    <td className="px-4 py-2.5">{tr(movement.product?.name)}</td>
                                    <td className="px-4 py-2.5">
                                        <Badge tone={movement.type === 'IN' || movement.type === 'RETURN' ? 'brand' : movement.type === 'OUT' ? 'neutral' : 'warn'}>
                                            {movement.type}
                                        </Badge>
                                    </td>
                                    <td className={`tabular px-4 py-2.5 text-right ${Number(movement.quantity) < 0 ? 'text-danger-600' : 'text-brand-700'}`}>
                                        {Number(movement.quantity) > 0 ? '+' : ''}
                                        {num(movement.quantity, 1)}
                                    </td>
                                    <td className="tabular px-4 py-2.5 text-right">{num(movement.balance_after, 1)}</td>
                                    <td className="px-4 py-2.5 text-xs text-ink-soft">
                                        {movement.note || (movement.reference_type ? `${movement.reference_type} #${movement.reference_id}` : '—')}
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    </Card>
                </div>

                <Card title={t('Stock adjustment')}>
                    <form
                        className="space-y-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.post('/inventory/stock/adjust', { preserveScroll: true, onSuccess: () => form.reset() });
                        }}
                    >
                        <Field label={t('Product')} error={form.errors.product_id}>
                            <Select value={form.data.product_id} onChange={(e) => form.setData('product_id', e.target.value)}>
                                <option value="">—</option>
                                {products.map((product) => (
                                    <option key={product.id} value={product.id}>
                                        {tr(product.name)} ({product.base_unit})
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Quantity (+ add / − remove)')} error={form.errors.quantity}>
                            <Input type="number" step="any" value={form.data.quantity} onChange={(e) => form.setData('quantity', e.target.value)} />
                        </Field>
                        <Field label={t('Reason')} error={form.errors.note}>
                            <Input value={form.data.note} onChange={(e) => form.setData('note', e.target.value)} placeholder={t('e.g. damaged, stock count')} />
                        </Field>
                        <Button type="submit" className="w-full" disabled={form.processing}>
                            {t('Adjust stock')}
                        </Button>
                        <p className="text-xs text-ink-soft">
                            {hasSerials
                                ? t('Use “Bulk Scan / CSV S/Ns” or GRNs to add serialized hardware units.')
                                : t('Batch medicines are received via GRNs and returned via Supplier Returns.')}
                        </p>
                    </form>
                </Card>
            </div>

            {/* Bulk Serial Scanner / CSV Import Modal */}
            <Modal open={bulkOpen} wide title={t('Bulk Scan / CSV Import Serial Numbers')} onClose={() => setBulkOpen(false)}>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        bulkForm.post('/inventory/stock/serials', {
                            preserveScroll: true,
                            onSuccess: () => {
                                bulkForm.reset();
                                setBulkOpen(false);
                            },
                        });
                    }}
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Serialized Hardware Product')} error={bulkForm.errors.product_id}>
                            <Select
                                value={bulkForm.data.product_id}
                                onChange={(e) => {
                                    const id = e.target.value;
                                    const prod = serialProducts.find((p) => String(p.id) === id);
                                    bulkForm.setData((prev) => ({
                                        ...prev,
                                        product_id: id,
                                        cost_price: prod ? prod.cost_price : prev.cost_price,
                                    }));
                                }}
                            >
                                <option value="">— {t('Select product')} —</option>
                                {serialProducts.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name} ({p.sku})
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Unit Cost Price')} error={bulkForm.errors.cost_price}>
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={bulkForm.data.cost_price}
                                onChange={(e) => bulkForm.setData('cost_price', e.target.value)}
                            />
                        </Field>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-paper px-3.5 py-2.5 text-xs">
                        <span className="font-semibold text-ink-soft">
                            {t('Scan barcodes one-by-one, paste from Excel, or load a .csv / .txt file:')}
                        </span>
                        <label className="cursor-pointer rounded-full bg-surface px-3 py-1 font-bold text-brand-700 ring-1 ring-line hover:bg-brand-50">
                            📄 {t('Import CSV / TXT')}
                            <input type="file" accept=".csv,.txt" className="hidden" onChange={handleCsvFile} />
                        </label>
                    </div>

                    <Field label={`${t('Serial Numbers')} (${parsedBulkSerials.length} ${t('unique detected')})`} error={bulkForm.errors.serials_text}>
                        <textarea
                            rows={6}
                            autoFocus
                            value={bulkForm.data.serials_text}
                            onChange={(e) => bulkForm.setData('serials_text', e.target.value)}
                            placeholder="SN-RTX4060-101&#10;SN-RTX4060-102&#10;SN-RTX4060-103"
                            className="w-full rounded-2xl border border-line bg-surface px-3.5 py-2.5 font-mono text-xs outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                        />
                    </Field>

                    <Field label={t('Note (Optional)')}>
                        <Input
                            placeholder="e.g. Nanotek Opening Stock / Shipment #42"
                            value={bulkForm.data.note}
                            onChange={(e) => bulkForm.setData('note', e.target.value)}
                        />
                    </Field>

                    <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => setBulkOpen(false)}>
                            {t('Cancel')}
                        </Button>
                        <Button type="submit" disabled={bulkForm.processing || parsedBulkSerials.length === 0 || !bulkForm.data.product_id}>
                            {t('Add :count Serials to Stock', { count: parsedBulkSerials.length })}
                        </Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
