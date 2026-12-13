import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Button, Card, Checkbox, Field, Input, PageHeader, Select, TrilingualInput } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';

const TYPE_FEATURE = { batch: 'batches', serial: 'serials', variant: 'variants', weighed: 'weighed_items', recipe: 'recipes' };

export default function ProductForm({ product, categories, ingredients, productTypes }) {
    const { t, tr } = useT();
    const { tenant } = usePage().props;
    const features = tenant?.features ?? [];
    const editing = Boolean(product);

    const isPharmacy = features.includes('pharmacy');
    const isComputer = features.includes('computer');

    const form = useForm({
        name: product?.name ?? { en: '', si: '', ta: '' },
        brand_name: product?.brand_name ?? '',
        generic_name: product?.generic_name ?? '',
        strength: product?.strength ?? '',
        dosage_form: product?.dosage_form ?? 'tablet',
        rack_location: product?.rack_location ?? '',
        drug_schedule: product?.drug_schedule ?? 'otc',
        requires_prescription: product?.requires_prescription ?? false,
        base_unit_name: product?.base_unit_name ?? (isPharmacy ? 'tablet' : 'pcs'),
        units_per_card: product?.units_per_card ?? 10,
        cards_per_box: product?.cards_per_box ?? 10,
        allow_loose_selling: product?.allow_loose_selling ?? true,
        category_id: product?.category_id ?? '',
        sku: product?.sku ?? '',
        barcode: product?.barcode ?? '',
        type: product?.type ?? (isPharmacy ? 'batch' : 'standard'),
        base_unit: product?.base_unit ?? (isPharmacy ? 'tablet' : 'pcs'),
        cost_price: product?.cost_price ?? '',
        sell_price: product?.sell_price ?? '',
        wholesale_price: product?.wholesale_price ?? '',
        track_stock: product?.track_stock ?? true,
        is_taxable: product?.is_taxable ?? true,
        send_to_kitchen: product?.send_to_kitchen ?? features.includes('kitchen'),
        is_active: product?.is_active ?? true,
        reorder_level: product?.reorder_level ?? '',
        warranty_months: product?.warranty_months ?? '',
        opening_stock: '',
        meta: {
            pc_slot: product?.meta?.pc_slot ?? '',
            socket: product?.meta?.socket ?? '',
            ram_type: product?.meta?.ram_type ?? '',
            wattage: product?.meta?.wattage ?? '',
        },
        units: product?.units?.map(({ name, factor, barcode, sell_price }) => ({ name, factor, barcode: barcode ?? '', sell_price })) ?? [],
        variants: product?.variants?.map(({ id, options, sku, barcode, cost_price, sell_price }) => ({ id, options, sku: sku ?? '', barcode: barcode ?? '', cost_price, sell_price })) ?? [],
        recipe: product?.recipe_items?.map(({ ingredient_id, quantity }) => ({ ingredient_id, quantity })) ?? [],
    });
    const { data, setData, errors } = form;
    const [matrix, setMatrix] = useState({ sizes: 'S, M, L, XL', colors: 'Black, White' });

    const availableTypes = productTypes.filter((type) => !TYPE_FEATURE[type] || features.includes(TYPE_FEATURE[type]) || data.type === type);

    const submit = (event) => {
        event.preventDefault();
        if (editing) form.put(`/inventory/products/${product.id}`);
        else form.post('/inventory/products');
    };

    const generateVariants = () => {
        const sizes = matrix.sizes.split(',').map((s) => s.trim()).filter(Boolean);
        const colors = matrix.colors.split(',').map((c) => c.trim()).filter(Boolean);
        const existing = new Set(data.variants.map((v) => `${v.options.size}|${v.options.color}`));
        const base = (data.sku || 'SKU').toUpperCase();
        const created = sizes.flatMap((size) =>
            colors
                .filter((color) => !existing.has(`${size}|${color}`))
                .map((color) => ({
                    options: { size, color },
                    sku: `${base}-${size}-${color.slice(0, 3)}`.toUpperCase(),
                    barcode: '',
                    cost_price: data.cost_price,
                    sell_price: data.sell_price,
                })),
        );
        setData('variants', [...data.variants, ...created]);
    };

    const updateList = (key, index, changes) => setData(key, data[key].map((row, i) => (i === index ? { ...row, ...changes } : row)));
    const removeFromList = (key, index) => setData(key, data[key].filter((_, i) => i !== index));

    return (
        <>
            <Head title={editing ? tr(product.name) : t('New product')} />
            <PageHeader
                title={editing ? tr(product.name) : t('New product')}
                actions={
                    <>
                        <Button variant="secondary" href="/inventory/products">
                            {t('Cancel')}
                        </Button>
                        {editing && (
                            <Button
                                variant="ghost"
                                className="text-danger-600"
                                onClick={() => router.delete(`/inventory/products/${product.id}`)}
                            >
                                {t('Delete')}
                            </Button>
                        )}
                    </>
                }
            />

            <form onSubmit={submit} className="space-y-4">
                <Card title={t('Name (trilingual)')}>
                    <TrilingualInput value={data.name} onChange={(name) => setData('name', name)} errors={errors} placeholder={isPharmacy ? 'Panadol 500mg' : 'Red Rice 1kg'} />
                </Card>

                {isPharmacy && (
                    <Card title={t('Clinical & Pharmacy Packaging')}>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Field label={t('Brand Name')} error={errors.brand_name}>
                                <Input placeholder="Panadol" value={data.brand_name} onChange={(e) => setData('brand_name', e.target.value)} />
                            </Field>
                            <Field label={t('Generic Name')} error={errors.generic_name}>
                                <Input placeholder="Paracetamol" value={data.generic_name} onChange={(e) => setData('generic_name', e.target.value)} />
                            </Field>
                            <Field label={t('Strength')} error={errors.strength}>
                                <Input placeholder="500mg / 250mg/5ml" value={data.strength} onChange={(e) => setData('strength', e.target.value)} />
                            </Field>
                            <Field label={t('Dosage Form')} error={errors.dosage_form}>
                                <Select value={data.dosage_form} onChange={(e) => setData('dosage_form', e.target.value)}>
                                    {['tablet', 'capsule', 'syrup', 'cream', 'injection', 'drops', 'inhaler', 'other'].map((f) => (
                                        <option key={f} value={f}>{t(f)}</option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label={t('Rack / Shelf Location')} error={errors.rack_location}>
                                <Input placeholder="A-01 / FRIDGE-2" value={data.rack_location} onChange={(e) => setData('rack_location', e.target.value)} />
                            </Field>
                            <Field label={t('Drug Schedule')} error={errors.drug_schedule}>
                                <Select
                                    value={data.drug_schedule}
                                    onChange={(e) => {
                                        const sched = e.target.value;
                                        setData((prev) => ({ ...prev, drug_schedule: sched, requires_prescription: sched !== 'otc' }));
                                    }}
                                >
                                    <option value="otc">OTC (Over the Counter)</option>
                                    <option value="rx">Rx (Prescription Required)</option>
                                    <option value="controlled">Controlled (Schedule II-B)</option>
                                </Select>
                            </Field>
                            <Field label={t('Base Unit Name')} error={errors.base_unit_name}>
                                <Input placeholder="tablet / capsule / ml" value={data.base_unit_name} onChange={(e) => setData('base_unit_name', e.target.value)} />
                            </Field>
                            <div className="grid grid-cols-2 gap-2">
                                <Field label={t('Units / Card')} error={errors.units_per_card}>
                                    <Input type="number" min="1" value={data.units_per_card} onChange={(e) => setData('units_per_card', e.target.value)} />
                                </Field>
                                <Field label={t('Cards / Box')} error={errors.cards_per_box}>
                                    <Input type="number" min="1" value={data.cards_per_box} onChange={(e) => setData('cards_per_box', e.target.value)} />
                                </Field>
                            </div>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-3">
                            <div className="flex flex-wrap gap-6">
                                <Checkbox label={t('Requires Prescription (Rx)')} checked={data.requires_prescription} onChange={(e) => setData('requires_prescription', e.target.checked)} />
                                <Checkbox label={t('Allow Loose Selling')} checked={data.allow_loose_selling} onChange={(e) => setData('allow_loose_selling', e.target.checked)} />
                            </div>
                            <span className="rounded-lg bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                                1 Box = {data.cards_per_box || 1} Cards = {(Number(data.cards_per_box) || 1) * (Number(data.units_per_card) || 1)} {data.base_unit_name || 'units'}
                            </span>
                        </div>
                    </Card>
                )}

                <Card title={t('Details')}>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Field label={t('Product type')} error={errors.type}>
                            <Select value={data.type} onChange={(e) => setData('type', e.target.value)}>
                                {availableTypes.map((type) => (
                                    <option key={type} value={type}>
                                        {t(type)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Category')} error={errors.category_id}>
                            <Select value={data.category_id ?? ''} onChange={(e) => setData('category_id', e.target.value)}>
                                <option value="">—</option>
                                {categories.map((category) => (
                                    <option key={category.id} value={category.id}>
                                        {tr(category.name)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('SKU')} error={errors.sku}>
                            <Input value={data.sku} onChange={(e) => setData('sku', e.target.value)} />
                        </Field>
                        <Field label={data.type === 'weighed' ? t('Scale PLU (5 digits)') : t('Barcode')} error={errors.barcode}>
                            <Input value={data.barcode} onChange={(e) => setData('barcode', e.target.value)} />
                        </Field>
                        <Field label={t('Base unit')} hint={t('pcs, kg, tablet, ft, bag…')} error={errors.base_unit}>
                            <Input value={data.base_unit} onChange={(e) => setData('base_unit', e.target.value)} />
                        </Field>
                        <Field label={t('Cost price')} error={errors.cost_price}>
                            <Input type="number" min="0" step="any" value={data.cost_price} onChange={(e) => setData('cost_price', e.target.value)} />
                        </Field>
                        <Field label={t('Selling price')} error={errors.sell_price}>
                            <Input type="number" min="0" step="any" value={data.sell_price} onChange={(e) => setData('sell_price', e.target.value)} />
                        </Field>
                        {features.includes('wholesale_price') && (
                            <Field label={t('Wholesale price')} error={errors.wholesale_price}>
                                <Input type="number" min="0" step="any" value={data.wholesale_price ?? ''} onChange={(e) => setData('wholesale_price', e.target.value)} />
                            </Field>
                        )}
                        <Field label={t('Reorder level')} error={errors.reorder_level}>
                            <Input type="number" min="0" step="any" value={data.reorder_level} onChange={(e) => setData('reorder_level', e.target.value)} />
                        </Field>
                        {(data.type === 'serial' || features.includes('serials') || isComputer) && (
                            <Field label={t('Warranty (months)')} error={errors.warranty_months}>
                                <Input type="number" min="0" value={data.warranty_months} onChange={(e) => setData('warranty_months', e.target.value)} />
                            </Field>
                        )}
                        {!editing && ['standard', 'weighed'].includes(data.type) && (
                            <Field label={t('Opening stock')} error={errors.opening_stock}>
                                <Input type="number" min="0" step="any" value={data.opening_stock} onChange={(e) => setData('opening_stock', e.target.value)} />
                            </Field>
                        )}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-6">
                        {!['service', 'recipe'].includes(data.type) && <Checkbox label={t('Track stock')} checked={data.track_stock} onChange={(e) => setData('track_stock', e.target.checked)} />}
                        <Checkbox label={t('Taxable (VAT)')} checked={data.is_taxable} onChange={(e) => setData('is_taxable', e.target.checked)} />
                        {features.includes('kitchen') && <Checkbox label={t('Send to kitchen (KOT)')} checked={data.send_to_kitchen} onChange={(e) => setData('send_to_kitchen', e.target.checked)} />}
                        <Checkbox label={t('Active')} checked={data.is_active} onChange={(e) => setData('is_active', e.target.checked)} />
                    </div>
                    {data.type === 'batch' && <p className="mt-3 text-sm text-ink-soft">{t('Batch numbers and expiry dates are captured when you receive stock (GRN). Sales use First-Expiry-First-Out.')}</p>}
                    {data.type === 'serial' && <p className="mt-3 text-sm text-ink-soft">{t('IMEI / serial numbers are scanned when you receive stock (GRN) and again at checkout.')}</p>}
                </Card>

                {features.includes('multi_unit') && !['variant', 'serial'].includes(data.type) && (
                    <Card title={t('Pack sizes / unit conversions')} actions={<Button size="sm" variant="secondary" onClick={() => setData('units', [...data.units, { name: '', factor: '', barcode: '', sell_price: '' }])}>+ {t('Add unit')}</Button>}>
                        {data.units.length === 0 && <p className="text-sm text-ink-soft">{t('e.g. 1 strip = 10 tablets, 1 box = 100 tablets, 1 bag = 50 kg')}</p>}
                        {data.units.map((unit, index) => (
                            <div key={index} className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                                <Input placeholder={t('Unit name')} value={unit.name} onChange={(e) => updateList('units', index, { name: e.target.value })} />
                                <Input type="number" step="any" placeholder={`= ${data.base_unit}`} value={unit.factor} onChange={(e) => updateList('units', index, { factor: e.target.value })} />
                                <Input type="number" step="any" placeholder={t('Selling price')} value={unit.sell_price} onChange={(e) => updateList('units', index, { sell_price: e.target.value })} />
                                <Input placeholder={t('Barcode')} value={unit.barcode} onChange={(e) => updateList('units', index, { barcode: e.target.value })} />
                                <Button variant="ghost" onClick={() => removeFromList('units', index)}>
                                    {t('Remove')}
                                </Button>
                            </div>
                        ))}
                        {Object.keys(errors).some((key) => key.startsWith('units')) && <p className="text-xs text-danger-600">{t('Check the unit rows.')}</p>}
                    </Card>
                )}

                {data.type === 'variant' && (
                    <Card title={t('Variant matrix (size × colour)')}>
                        <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                            <Field label={t('Sizes')}>
                                <Input value={matrix.sizes} onChange={(e) => setMatrix({ ...matrix, sizes: e.target.value })} />
                            </Field>
                            <Field label={t('Colours')}>
                                <Input value={matrix.colors} onChange={(e) => setMatrix({ ...matrix, colors: e.target.value })} />
                            </Field>
                            <Button variant="secondary" className="self-end" onClick={generateVariants}>
                                {t('Generate')}
                            </Button>
                        </div>
                        {errors.variants && <p className="mb-2 text-xs text-danger-600">{errors.variants}</p>}
                        {data.variants.map((variant, index) => (
                            <div key={index} className="mb-2 grid grid-cols-2 items-center gap-2 sm:grid-cols-6">
                                <span className="text-sm font-semibold">{Object.values(variant.options).join(' / ')}</span>
                                <Input placeholder="SKU" value={variant.sku} onChange={(e) => updateList('variants', index, { sku: e.target.value })} />
                                <Input placeholder={t('Barcode')} value={variant.barcode} onChange={(e) => updateList('variants', index, { barcode: e.target.value })} />
                                <Input type="number" step="any" placeholder={t('Cost price')} value={variant.cost_price} onChange={(e) => updateList('variants', index, { cost_price: e.target.value })} />
                                <Input type="number" step="any" placeholder={t('Selling price')} value={variant.sell_price} onChange={(e) => updateList('variants', index, { sell_price: e.target.value })} />
                                <Button variant="ghost" onClick={() => removeFromList('variants', index)}>
                                    {t('Remove')}
                                </Button>
                            </div>
                        ))}
                    </Card>
                )}

                {data.type === 'recipe' && (
                    <Card title={t('Recipe / bill of materials')} actions={<Button size="sm" variant="secondary" onClick={() => setData('recipe', [...data.recipe, { ingredient_id: '', quantity: '' }])}>+ {t('Add ingredient')}</Button>}>
                        {data.recipe.length === 0 && <p className="text-sm text-ink-soft">{t('Ingredients are deducted from stock each time this dish is sold.')}</p>}
                        {data.recipe.map((line, index) => {
                            const ingredient = ingredients.find((i) => String(i.id) === String(line.ingredient_id));
                            return (
                                <div key={index} className="mb-2 grid grid-cols-[1fr_8rem_auto] gap-2">
                                    <Select value={line.ingredient_id} onChange={(e) => updateList('recipe', index, { ingredient_id: e.target.value })}>
                                        <option value="">{t('Choose ingredient')}</option>
                                        {ingredients.map((item) => (
                                            <option key={item.id} value={item.id}>
                                                {tr(item.name)} ({item.base_unit})
                                            </option>
                                        ))}
                                    </Select>
                                    <Input type="number" step="any" placeholder={ingredient?.base_unit ?? t('qty')} value={line.quantity} onChange={(e) => updateList('recipe', index, { quantity: e.target.value })} />
                                    <Button variant="ghost" onClick={() => removeFromList('recipe', index)}>
                                        {t('Remove')}
                                    </Button>
                                </div>
                            );
                        })}
                    </Card>
                )}

                {isComputer && (
                    <Card title={t('PC Component Specs (for Custom PC Builder)')}>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Field label={t('Component Slot')}>
                                <Select value={data.meta.pc_slot} onChange={(e) => setData('meta', { ...data.meta, pc_slot: e.target.value })}>
                                    <option value="">— {t('Not a PC part')} —</option>
                                    {['cpu', 'motherboard', 'ram', 'gpu', 'storage', 'psu', 'casing', 'cooler', 'monitor', 'peripheral'].map((s) => (
                                        <option key={s} value={s}>
                                            {s.toUpperCase()}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label={t('CPU / Board Socket')} hint="AM5 · AM4 · LGA1700">
                                <Input value={data.meta.socket} onChange={(e) => setData('meta', { ...data.meta, socket: e.target.value })} />
                            </Field>
                            <Field label={t('Memory Type')} hint="DDR4 · DDR5">
                                <Input value={data.meta.ram_type} onChange={(e) => setData('meta', { ...data.meta, ram_type: e.target.value })} />
                            </Field>
                            <Field label={t('TDP / PSU Wattage (W)')} hint={t('PSU: rated output · others: power draw')}>
                                <Input type="number" min="0" value={data.meta.wattage} onChange={(e) => setData('meta', { ...data.meta, wattage: e.target.value === '' ? '' : Number(e.target.value) })} />
                            </Field>
                        </div>
                    </Card>
                )}

                <div className="flex justify-end">
                    <Button type="submit" size="lg" disabled={form.processing}>
                        {t('Save product')}
                    </Button>
                </div>
            </form>
        </>
    );
}
