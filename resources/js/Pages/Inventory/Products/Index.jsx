import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Input, Modal, PageHeader, Pagination, Select, Table, TrilingualInput } from '../../../Components/ui';
import { useT } from '../../../lib/i18n';
import { money, num } from '../../../lib/util';

export default function ProductsIndex({ products, categories, filters }) {
    const { t, tr } = useT();
    const { tenant } = usePage().props;
    const isPharmacy = Boolean(tenant?.features?.includes('pharmacy'));
    const [search, setSearch] = useState(filters.search ?? '');
    const [categoryModal, setCategoryModal] = useState(false);
    const categoryForm = useForm({ name: { en: '', si: '', ta: '' } });

    const apply = (next = {}) =>
        router.get('/inventory/products', { search, category: filters.category, schedule: filters.schedule, ...next }, { preserveState: true, replace: true });

    return (
        <>
            <Head title={isPharmacy ? t('Medicines') : t('Products')} />
            <PageHeader
                title={isPharmacy ? t('Medicines') : t('Products')}
                subtitle={t(':count products', { count: products.total })}
                actions={
                    <>
                        <Button variant="secondary" onClick={() => setCategoryModal(true)}>
                            {t('Categories')}
                        </Button>
                        <Button href="/inventory/products/create">+ {isPharmacy ? t('New Medicine') : t('New product')}</Button>
                    </>
                }
            />
            <Card padded={false}>
                <form
                    className="flex flex-wrap gap-2 border-b border-line p-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        apply();
                    }}
                >
                    <Input
                        className="max-w-sm"
                        placeholder={isPharmacy ? t('Search Brand, Generic, Strength, Rack, or Barcode...') : t('Search in English, Sinhala or Tamil, SKU or barcode')}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <Select className="max-w-[12rem]" value={filters.category ?? ''} onChange={(e) => apply({ category: e.target.value })}>
                        <option value="">{t('All categories')}</option>
                        {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                                {tr(category.name)}
                            </option>
                        ))}
                    </Select>
                    {isPharmacy && (
                        <Select className="max-w-[11rem]" value={filters.schedule ?? ''} onChange={(e) => apply({ schedule: e.target.value })}>
                            <option value="">{t('All schedules')}</option>
                            <option value="otc">OTC</option>
                            <option value="rx">Rx (Prescription)</option>
                            <option value="controlled">Controlled (II-B)</option>
                        </Select>
                    )}
                </form>

                {isPharmacy ? (
                    <Table
                        head={[
                            t('Medicine (Brand)'),
                            t('Generic & Form'),
                            t('Schedule'),
                            t('Rack'),
                            { label: t('MRP / Unit'), right: true },
                            { label: t('Sellable Stock'), right: true },
                            '',
                        ]}
                        empty={products.data.length === 0 && <Empty>{t('No medicines yet.')}</Empty>}
                    >
                        {products.data.map((product) => (
                            <tr key={product.id} className={`hover:bg-paper ${product.is_active ? '' : 'opacity-50'}`}>
                                <td className="px-4 py-2.5">
                                    <div className="font-semibold">
                                        {product.brand_name ? `${product.brand_name} ${product.strength || ''}` : tr(product.name)}
                                    </div>
                                    <div className="text-xs text-ink-soft">
                                        {[product.sku, product.barcode, `1 Box = ${product.cards_per_box}×${product.units_per_card}`].filter(Boolean).join(' · ')}
                                    </div>
                                </td>
                                <td className="px-4 py-2.5 text-xs">
                                    <div className="font-medium text-ink">{product.generic_name || '—'}</div>
                                    <div className="capitalize text-ink-soft">{product.dosage_form || product.base_unit_name}</div>
                                </td>
                                <td className="px-4 py-2.5">
                                    <Badge tone={product.drug_schedule === 'controlled' ? 'danger' : product.drug_schedule === 'rx' ? 'warn' : 'brand'}>
                                        {(product.drug_schedule || 'otc').toUpperCase()}
                                    </Badge>
                                </td>
                                <td className="px-4 py-2.5 text-xs font-semibold text-ink-soft">{product.rack_location || '—'}</td>
                                <td className="tabular px-4 py-2.5 text-right">{money(product.sell_price, tenant?.currency)}</td>
                                <td className="tabular px-4 py-2.5 text-right">
                                    {product.track_stock ? (
                                        <div>
                                            <span className={product.stock <= product.reorder_level ? 'font-semibold text-danger-600' : 'font-semibold'}>
                                                {product.stock_formatted || `${num(product.stock, 0)} ${product.base_unit_name}`}
                                            </span>
                                            {product.expired_stock > 0 && (
                                                <div className="text-[11px] font-semibold text-danger-600">
                                                    +{num(product.expired_stock, 0)} {t('Expired')}
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        '—'
                                    )}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                    <Link href={`/inventory/products/${product.id}/edit`} className="font-semibold text-brand-700 hover:underline">
                                        {t('Edit')}
                                    </Link>
                                </td>
                            </tr>
                        ))}
                    </Table>
                ) : (
                    <Table
                        head={[t('Product'), t('Type'), t('Category'), { label: t('Price'), right: true }, { label: t('Stock'), right: true }, '']}
                        empty={products.data.length === 0 && <Empty>{t('No products yet.')}</Empty>}
                    >
                        {products.data.map((product) => (
                            <tr key={product.id} className={`hover:bg-paper ${product.is_active ? '' : 'opacity-50'}`}>
                                <td className="px-4 py-2.5">
                                    <div className="font-semibold">{tr(product.name)}</div>
                                    <div className="text-xs text-ink-soft">
                                        {[product.sku, product.barcode].filter(Boolean).join(' · ')}
                                    </div>
                                </td>
                                <td className="px-4 py-2.5">
                                    <Badge tone={product.type === 'standard' ? 'neutral' : 'brand'}>{t(product.type)}</Badge>
                                </td>
                                <td className="px-4 py-2.5">{tr(product.category)}</td>
                                <td className="tabular px-4 py-2.5 text-right">{money(product.sell_price, tenant?.currency)}</td>
                                <td className="tabular px-4 py-2.5 text-right">
                                    {product.track_stock ? (
                                        <span className={product.stock <= product.reorder_level ? 'font-semibold text-danger-600' : ''}>
                                            {num(product.stock, 3)} {product.base_unit}
                                        </span>
                                    ) : (
                                        '—'
                                    )}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                    <Link href={`/inventory/products/${product.id}/edit`} className="font-semibold text-brand-700 hover:underline">
                                        {t('Edit')}
                                    </Link>
                                </td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Card>
            <Pagination links={products.links} />

            <Modal open={categoryModal} wide title={t('Categories')} onClose={() => setCategoryModal(false)}>
                <ul className="mb-4 flex flex-wrap gap-2">
                    {categories.map((category) => (
                        <li key={category.id} className="flex items-center gap-2 rounded-lg bg-paper px-3 py-1.5 text-sm">
                            {tr(category.name)}
                            <button
                                type="button"
                                className="text-ink-soft hover:text-danger-600"
                                onClick={() => router.delete(`/inventory/categories/${category.id}`, { preserveScroll: true })}
                                aria-label={t('Delete')}
                            >
                                ✕
                            </button>
                        </li>
                    ))}
                </ul>
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        categoryForm.post('/inventory/categories', { preserveScroll: true, onSuccess: () => categoryForm.reset() });
                    }}
                >
                    <TrilingualInput value={categoryForm.data.name} onChange={(name) => categoryForm.setData('name', name)} errors={categoryForm.errors} />
                    <Button type="submit" className="mt-3" disabled={categoryForm.processing}>
                        + {t('Add category')}
                    </Button>
                </form>
            </Modal>
        </>
    );
}
