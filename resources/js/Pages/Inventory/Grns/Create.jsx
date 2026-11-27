import { Head, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money, num } from '../../../lib/util';

export default function GrnCreate({ suppliers, products }) {
    const { t, tr } = useT();
    const { tenant } = usePage().props;
    const [lookup, setLookup] = useState('');
    const [supplierModal, setSupplierModal] = useState(false);
    const supplierForm = useForm({ name: '', phone: '' });
    const form = useForm({ supplier_id: '', supplier_invoice: '', items: [] });
    const { data, setData } = form;
    const productById = (id) => products.find((p) => p.id === Number(id));

    const addProduct = (product) => {
        setData('items', [
            ...data.items,
            { product_id: product.id, variant_id: null, quantity: product.type === 'serial' ? 0 : 1, cost_price: product.cost_price, batch_no: '', expiry_date: '', serials: [], serialText: '' },
        ]);
        setLookup('');
    };

    const findProduct = (event) => {
        event.preventDefault();
        const term = lookup.trim().toLowerCase();
        if (!term) return;
        const product = products.find((p) => p.barcode === term || p.sku?.toLowerCase() === term) ?? products.find((p) => Object.values(p.name).some((n) => n?.toLowerCase().includes(term)));
        if (product) addProduct(product);
    };

    const update = (index, changes) => setData('items', data.items.map((item, i) => (i === index ? { ...item, ...changes } : item)));
    const total = data.items.reduce((sum, item) => sum + (productById(item.product_id)?.type === 'serial' ? item.serials.length : Number(item.quantity || 0)) * Number(item.cost_price || 0), 0);

    const matches = lookup.trim()
        ? products.filter((p) => Object.values(p.name).some((n) => n?.toLowerCase().includes(lookup.toLowerCase())) || p.sku?.toLowerCase().includes(lookup.toLowerCase())).slice(0, 6)
        : [];

    return (
        <>
            <Head title={t('Receive stock')} />
            <PageHeader title={t('Receive stock (GRN)')} actions={<Button variant="secondary" href="/inventory/grns">{t('Cancel')}</Button>} />

            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    form.transform((payload) => ({ ...payload, items: payload.items.map(({ serialText, ...item }) => item) }));
                    form.post('/inventory/grns');
                }}
                className="space-y-4"
            >
                <Card>
                    <div className="grid gap-4 sm:grid-cols-3">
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
                                <Button variant="secondary" onClick={() => setSupplierModal(true)}>
                                    +
                                </Button>
                            </div>
                        </Field>
                        <Field label={t('Supplier invoice no.')}>
                            <Input value={data.supplier_invoice} onChange={(e) => setData('supplier_invoice', e.target.value)} />
                        </Field>
                        <div className="relative">
                            <Field label={t('Add product (scan or search)')}>
                                <Input value={lookup} onChange={(e) => setLookup(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && findProduct(e)} autoFocus />
                            </Field>
                            {matches.length > 0 && (
                                <ul className="absolute z-10 mt-1 w-full rounded-lg border border-line bg-surface shadow-lg">
                                    {matches.map((product) => (
                                        <li key={product.id}>
                                            <button type="button" onClick={() => addProduct(product)} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-paper">
                                                {tr(product.name)} <Badge>{t(product.type)}</Badge>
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
                            return (
                                <li key={index} className="grid gap-2 p-3 sm:grid-cols-[1.5fr_repeat(4,1fr)_auto] sm:items-end">
                                    <div>
                                        <div className="font-semibold">{tr(product?.name)}</div>
                                        <div className="text-xs text-ink-soft">
                                            {t(product?.type)} · {product?.base_unit}
                                        </div>
                                    </div>
                                    {product?.type === 'variant' && (
                                        <Field label={t('Variant')}>
                                            <Select value={item.variant_id ?? ''} onChange={(e) => update(index, { variant_id: e.target.value || null })}>
                                                <option value="">—</option>
                                                {product.variants.map((variant) => (
                                                    <option key={variant.id} value={variant.id}>
                                                        {Object.values(variant.options).join(' / ')}
                                                    </option>
                                                ))}
                                            </Select>
                                        </Field>
                                    )}
                                    {product?.type === 'serial' ? (
                                        <Field label={t('IMEI / serials (one per line)')} className="sm:col-span-2">
                                            <textarea
                                                rows={3}
                                                className="w-full rounded-lg border border-line p-2 text-sm"
                                                value={item.serialText}
                                                onChange={(e) => {
                                                    const serials = e.target.value.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
                                                    update(index, { serialText: e.target.value, serials });
                                                }}
                                            />
                                            <span className="text-xs text-ink-soft">
                                                {item.serials.length} {t('units')}
                                            </span>
                                        </Field>
                                    ) : (
                                        <Field label={`${t('Quantity')} (${product?.base_unit})`}>
                                            <Input type="number" min="0" step="any" value={item.quantity} onChange={(e) => update(index, { quantity: e.target.value })} />
                                        </Field>
                                    )}
                                    <Field label={t('Unit cost')}>
                                        <Input type="number" min="0" step="any" value={item.cost_price} onChange={(e) => update(index, { cost_price: e.target.value })} />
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
                                    <Button variant="ghost" onClick={() => setData('items', data.items.filter((_, i) => i !== index))}>
                                        ✕
                                    </Button>
                                </li>
                            );
                        })}
                    </ul>
                    {Object.entries(form.errors).length > 0 && (
                        <p className="px-4 pb-3 text-sm text-danger-600">{Object.values(form.errors)[0]}</p>
                    )}
                </Card>

                <div className="flex items-center justify-end gap-4">
                    <span className="tabular text-lg font-bold">
                        {t('Total')}: {money(total, tenant.currency)}
                    </span>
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
                    <Field label={t('Phone')}>
                        <Input value={supplierForm.data.phone} onChange={(e) => supplierForm.setData('phone', e.target.value)} />
                    </Field>
                    <Button type="submit" className="w-full">
                        {t('Save')}
                    </Button>
                </form>
            </Modal>
        </>
    );
}
