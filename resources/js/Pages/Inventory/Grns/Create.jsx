import { Head, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money, num } from '../../../lib/util';

export default function GrnCreate({ suppliers, products }) {
    const { t, tr } = useT();
    const { tenant } = usePage().props;
    const isPharmacy = Boolean(tenant?.features?.includes('pharmacy'));
    const [lookup, setLookup] = useState('');
    const [supplierModal, setSupplierModal] = useState(false);
    const supplierForm = useForm({ name: '', company_name: '', phone: '', credit_days: 30 });
    const form = useForm({ supplier_id: '', supplier_invoice: '', discount: 0, paid_amount: 0, notes: '', items: [] });
    const { data, setData } = form;
    const productById = (id) => products.find((p) => p.id === Number(id));

    const addProduct = (product) => {
        const basePerBox = Math.max(1, (product.units_per_card || 1) * (product.cards_per_box || 1));
        const estBoxCost = Number(product.cost_price || 0) * (isPharmacy ? basePerBox : 1);
        const estBoxMrp = Number(product.sell_price || 0) * (isPharmacy ? basePerBox : 1);

        setData('items', [
            ...data.items,
            isPharmacy
                ? {
                      product_id: product.id,
                      unit_type: 'box',
                      paid_qty: 1,
                      free_bonus_qty: 0,
                      unit_cost: estBoxCost.toFixed(2),
                      mrp_per_box: estBoxMrp.toFixed(2),
                      mrp_per_card: (estBoxMrp / Math.max(1, product.cards_per_box || 1)).toFixed(2),
                      mrp_per_unit: Number(product.sell_price || 0).toFixed(2),
                      batch_no: '',
                      expiry_date: '',
                  }
                : {
                      product_id: product.id,
                      variant_id: null,
                      quantity: product.type === 'serial' ? 0 : 1,
                      free_bonus_qty: 0,
                      cost_price: product.cost_price,
                      new_sell_price: product.sell_price,
                      batch_no: '',
                      expiry_date: '',
                      serials: [],
                      serialText: '',
                  },
        ]);
        setLookup('');
    };

    const findProduct = (event) => {
        event.preventDefault();
        const term = lookup.trim().toLowerCase();
        if (!term) return;
        const product =
            products.find((p) => p.barcode === term || p.sku?.toLowerCase() === term) ??
            products.find(
                (p) =>
                    p.brand_name?.toLowerCase().includes(term) ||
                    p.generic_name?.toLowerCase().includes(term) ||
                    Object.values(p.name).some((n) => n?.toLowerCase().includes(term)),
            );
        if (product) addProduct(product);
    };

    const update = (index, changes) => setData('items', data.items.map((item, i) => (i === index ? { ...item, ...changes } : item)));

    const subtotal = data.items.reduce((sum, item) => {
        if (isPharmacy) {
            return sum + Number(item.paid_qty || 0) * Number(item.unit_cost || 0);
        }
        return sum + (productById(item.product_id)?.type === 'serial' ? item.serials.length : Number(item.quantity || 0)) * Number(item.cost_price || 0);
    }, 0);
    const total = Math.max(0, subtotal - Number(data.discount || 0));

    const matches = lookup.trim()
        ? products
              .filter(
                  (p) =>
                      p.brand_name?.toLowerCase().includes(lookup.toLowerCase()) ||
                      p.generic_name?.toLowerCase().includes(lookup.toLowerCase()) ||
                      Object.values(p.name).some((n) => n?.toLowerCase().includes(lookup.toLowerCase())) ||
                      p.sku?.toLowerCase().includes(lookup.toLowerCase()),
              )
              .slice(0, 6)
        : [];

    return (
        <>
            <Head title={t('Receive stock')} />
            <PageHeader
                title={t('Receive stock (GRN)')}
                subtitle={isPharmacy ? t('Capture Batch No, Expiry Date, Paid Qty + Free Bonus Stock, and Box/Card/Unit MRP.') : undefined}
                actions={<Button variant="secondary" href="/inventory/grns">{t('Cancel')}</Button>}
            />

            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    form.transform((payload) => ({ ...payload, items: payload.items.map(({ serialText, ...item }) => item) }));
                    form.post('/inventory/grns');
                }}
                className="space-y-4"
            >
                <Card>
                    <div className="grid gap-4 sm:grid-cols-4">
                        <Field label={t('Supplier')} error={form.errors.supplier_id}>
                            <div className="flex gap-2">
                                <Select value={data.supplier_id} onChange={(e) => setData('supplier_id', e.target.value)}>
                                    <option value="">—</option>
                                    {suppliers.map((supplier) => (
                                        <option key={supplier.id} value={supplier.id}>
                                            {supplier.name}
                                        </option>
                                    ))}
                                </Select>
                                <Button variant="secondary" onClick={() => setSupplierModal(true)}>+</Button>
                            </div>
                        </Field>
                        <Field label={t('Supplier invoice no.')}>
                            <Input value={data.supplier_invoice} onChange={(e) => setData('supplier_invoice', e.target.value)} />
                        </Field>
                        {!isPharmacy && (
                            <Field label={t('Vendor Discount (LKR)')} error={form.errors.discount}>
                                <Input type="number" min="0" step="0.01" value={data.discount} onChange={(e) => setData('discount', e.target.value)} />
                            </Field>
                        )}
                        <Field label={t('Paid Now (LKR)')} error={form.errors.paid_amount}>
                            <Input type="number" min="0" step="0.01" value={data.paid_amount} onChange={(e) => setData('paid_amount', e.target.value)} />
                        </Field>
                        <div className="relative">
                            <Field label={isPharmacy ? t('Add medicine (brand, generic, barcode)') : t('Add product (scan or search)')}>
                                <Input value={lookup} onChange={(e) => setLookup(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && findProduct(e)} autoFocus />
                            </Field>
                            {matches.length > 0 && (
                                <ul className="absolute z-10 mt-1 w-full rounded-lg border border-line bg-surface shadow-lg">
                                    {matches.map((product) => (
                                        <li key={product.id}>
                                            <button type="button" onClick={() => addProduct(product)} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-paper">
                                                <span>
                                                    <span className="font-semibold">{product.brand_name || tr(product.name)} {product.strength || ''}</span>
                                                    {product.generic_name && <span className="block text-xs text-ink-soft">{product.generic_name}</span>}
                                                </span>
                                                <Badge>{t(product.type)}</Badge>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </Card>

                <Card title={t('Items')} padded={false}>
                    {data.items.length === 0 && <p className="p-6 text-center text-sm text-ink-soft">{t('Scan or search products to add them.')}</p>}
                    <ul className="divide-y divide-line">
                        {data.items.map((item, index) => {
                            const product = productById(item.product_id);
                            if (isPharmacy) {
                                return (
                                    <li key={index} className="space-y-2 p-3">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <span className="font-semibold">{product?.brand_name || tr(product?.name)} {product?.strength || ''}</span>
                                                <span className="ml-2 text-xs text-ink-soft">
                                                    {product?.generic_name} · 1 Box = {product?.cards_per_box}×{product?.units_per_card} {product?.base_unit_name}
                                                </span>
                                            </div>
                                            <Button variant="ghost" size="sm" onClick={() => setData('items', data.items.filter((_, i) => i !== index))}>✕</Button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                                            <Field label={t('Unit')}>
                                                <Select value={item.unit_type} onChange={(e) => update(index, { unit_type: e.target.value })}>
                                                    <option value="box">Box</option>
                                                    <option value="card">Card</option>
                                                    <option value="unit">{product?.base_unit_name || 'Unit'}</option>
                                                </Select>
                                            </Field>
                                            <Field label={t('Paid Qty')}>
                                                <Input type="number" min="0" step="any" value={item.paid_qty} onChange={(e) => update(index, { paid_qty: e.target.value })} />
                                            </Field>
                                            <Field label={t('Free Bonus')}>
                                                <Input type="number" min="0" step="any" value={item.free_bonus_qty} onChange={(e) => update(index, { free_bonus_qty: e.target.value })} />
                                            </Field>
                                            <Field label={t('Batch No')}>
                                                <Input placeholder="B2608" value={item.batch_no} onChange={(e) => update(index, { batch_no: e.target.value })} />
                                            </Field>
                                            <Field label={t('Expiry Date')}>
                                                <Input type="date" value={item.expiry_date} onChange={(e) => update(index, { expiry_date: e.target.value })} />
                                            </Field>
                                            <Field label={t('Cost / Unit')}>
                                                <Input type="number" min="0" step="any" value={item.unit_cost} onChange={(e) => update(index, { unit_cost: e.target.value })} />
                                            </Field>
                                            <Field label={t('MRP / Box')}>
                                                <Input type="number" min="0" step="any" value={item.mrp_per_box} onChange={(e) => update(index, { mrp_per_box: e.target.value })} />
                                            </Field>
                                            <Field label={t('MRP / Unit')}>
                                                <Input type="number" min="0" step="any" value={item.mrp_per_unit} onChange={(e) => update(index, { mrp_per_unit: e.target.value })} />
                                            </Field>
                                        </div>
                                    </li>
                                );
                            }

                            const costNum = Number(item.cost_price || 0);
                            const sellNum = Number(item.new_sell_price ?? product?.sell_price ?? 0);
                            const marginPct = sellNum > 0 ? Math.round(((sellNum - costNum) / sellNum) * 100) : 0;

                            return (
                                <li key={index} className="space-y-2 p-3">
                                    <div className="grid gap-2 sm:grid-cols-[1.5fr_repeat(5,1fr)_auto] sm:items-end">
                                        <div>
                                            <div className="font-semibold">{tr(product?.name)}</div>
                                            <div className="text-xs text-ink-soft">
                                                {t(product?.type)} · {product?.base_unit}
                                                {sellNum > 0 && (
                                                    <span className={`ml-2 font-bold ${marginPct >= 15 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                                        Margin: {marginPct}%
                                                    </span>
                                                )}
                                                {product?.type === 'serial' && (
                                                    <Badge tone="brand" className="ml-1.5">
                                                        {item.serials.length} S/N
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                        {product?.type === 'serial' ? (
                                            <Field label={t('Qty (auto from S/N)')}>
                                                <Input type="number" disabled value={item.serials.length} />
                                            </Field>
                                        ) : (
                                            <>
                                                <Field label={`${t('Paid Qty')} (${product?.base_unit})`}>
                                                    <Input type="number" min="0" step="any" value={item.quantity} onChange={(e) => update(index, { quantity: e.target.value })} />
                                                </Field>
                                                <Field label={t('Free Qty (Bonus)')}>
                                                    <Input type="number" min="0" step="any" value={item.free_bonus_qty ?? 0} onChange={(e) => update(index, { free_bonus_qty: e.target.value })} />
                                                </Field>
                                            </>
                                        )}
                                        <Field label={t('Unit cost')}>
                                            <Input type="number" min="0" step="any" value={item.cost_price} onChange={(e) => update(index, { cost_price: e.target.value })} />
                                        </Field>
                                        <Field label={t('New Sell Price')}>
                                            <Input type="number" min="0" step="any" value={item.new_sell_price ?? ''} onChange={(e) => update(index, { new_sell_price: e.target.value })} />
                                        </Field>
                                        {product?.type === 'batch' && (
                                            <>
                                                <Field label={t('Batch no.')}>
                                                    <Input value={item.batch_no} onChange={(e) => update(index, { batch_no: e.target.value })} />
                                                </Field>
                                                <Field label={t('Expiry date')}>
                                                    <Input type="date" value={item.expiry_date} onChange={(e) => update(index, { expiry_date: e.target.value })} />
                                                </Field>
                                            </>
                                        )}
                                        <Button variant="ghost" onClick={() => setData('items', data.items.filter((_, i) => i !== index))}>✕</Button>
                                    </div>
                                    {product?.type === 'serial' && (
                                        <Field label={t('IMEI / serials (one per line or comma-separated)')}>
                                            <textarea
                                                rows={3}
                                                value={item.serialText ?? ''}
                                                onChange={(e) => {
                                                    const text = e.target.value;
                                                    const parsed = text
                                                        .split(/[\r\n,]+/)
                                                        .map((s) => s.trim())
                                                        .filter(Boolean);
                                                    update(index, { serialText: text, serials: parsed, quantity: parsed.length });
                                                }}
                                                placeholder="SN-RTX4060-001&#10;SN-RTX4060-002"
                                                className="w-full rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                                            />
                                        </Field>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {Object.entries(form.errors).length > 0 && (
                        <p className="px-4 pb-3 text-sm text-danger-600">{Object.values(form.errors)[0]}</p>
                    )}
                </Card>

                <div className="flex flex-wrap items-center justify-end gap-4">
                    <div className="text-right">
                        <div className="tabular text-lg font-bold">
                            {t('Total')}: {money(total, tenant?.currency)}
                        </div>
                        {data.supplier_id && total > Number(data.paid_amount || 0) && (
                            <div className="tabular text-xs font-semibold text-amber-700">
                                {t('Credit Payable to Supplier')}: {money(Math.max(0, total - Number(data.paid_amount || 0)), tenant?.currency)}
                            </div>
                        )}
                    </div>
                    <Button type="submit" size="lg" disabled={form.processing || data.items.length === 0}>
                        {t('Post GRN')} ({num(data.items.length, 0)})
                    </Button>
                </div>
            </form>

            <Modal open={supplierModal} title={t('Add supplier')} onClose={() => setSupplierModal(false)}>
                <form
                    className="space-y-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        supplierForm.post('/inventory/suppliers', { preserveState: true, preserveScroll: true, onSuccess: () => (setSupplierModal(false), supplierForm.reset()) });
                    }}
                >
                    <Field label={t('Name')} error={supplierForm.errors.name}>
                        <Input autoFocus value={supplierForm.data.name} onChange={(e) => supplierForm.setData('name', e.target.value)} />
                    </Field>
                    <Field label={t('Company Name')}>
                        <Input value={supplierForm.data.company_name} onChange={(e) => supplierForm.setData('company_name', e.target.value)} />
                    </Field>
                    <Field label={t('Phone')}>
                        <Input value={supplierForm.data.phone} onChange={(e) => supplierForm.setData('phone', e.target.value)} />
                    </Field>
                    <Button type="submit" className="w-full">{t('Save')}</Button>
                </form>
            </Modal>
        </>
    );
}
