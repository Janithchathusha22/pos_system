import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Checkbox, Field, Input, Modal, PageHeader, Select } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function ManufacturingIndex({ catalog = [], assemblies = [], builds = [], filters = {}, stats = {} }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency || 'LKR';

    const [tab, setTab] = useState('assemblies'); // assemblies | build | report
    const [bomModal, setBomModal] = useState(false);

    const bomForm = useForm({
        product_id: '',
        overhead_cost: 0,
        auto_build: false,
        ingredients: [{ ingredient_id: '', quantity: 1 }],
    });

    const buildForm = useForm({
        product_id: assemblies[0]?.id ?? '',
        quantity: 1,
        overhead_cost: assemblies[0]?.overhead_cost ?? 0,
        is_auto_build: false,
        notes: '',
    });

    const openBomEditor = (asm = null) => {
        bomForm.clearErrors();
        if (asm) {
            bomForm.setData({
                product_id: asm.id,
                overhead_cost: asm.overhead_cost,
                auto_build: asm.auto_build,
                ingredients: asm.ingredients.map((i) => ({ ingredient_id: i.ingredient_id, quantity: i.quantity })),
            });
        } else {
            bomForm.setData({
                product_id: catalog[0]?.id ?? '',
                overhead_cost: 0,
                auto_build: true,
                ingredients: [{ ingredient_id: catalog[1]?.id ?? catalog[0]?.id ?? '', quantity: 1 }],
            });
        }
        setBomModal(true);
    };

    const selectedBuildAsm = assemblies.find((a) => Number(a.id) === Number(buildForm.data.product_id));

    return (
        <>
            <Head title={t('Manufacturing & Item Assembly')} />
            <PageHeader
                title={t('Manufacturing & Product Assembly')}
                subtitle={t('Assembly Items (BOM), Production Builds, Auto-Build on POS Checkout, and Build Cost Reports.')}
                actions={
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={() => openBomEditor(null)}>
                            + {t('Configure Assembly Item')}
                        </Button>
                        {assemblies.length > 0 && (
                            <Button variant="primary" onClick={() => setTab('build')}>
                                ⚙ {t('Build Items')}
                            </Button>
                        )}
                    </div>
                }
            />

            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Assembly Products (BOM)')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-ink">{stats.assemblies_count ?? 0}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Auto-Build Enabled')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-emerald-700">{stats.auto_build_count ?? 0}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Production Runs')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-ink">{stats.period_builds ?? 0}</div>
                    </div>
                </Card>
                <Card padded={false}>
                    <div className="p-4">
                        <div className="text-[11px] font-bold uppercase text-ink-soft">{t('Total Built Cost Value')}</div>
                        <div className="tabular mt-1 text-2xl font-black text-brand-700">{money(stats.period_value ?? 0, currency)}</div>
                    </div>
                </Card>
            </div>

            <div className="mb-4 flex flex-wrap gap-1.5">
                {[
                    { key: 'assemblies', label: `🧩 ${t('Assembly Items')} (${assemblies.length})` },
                    { key: 'build', label: `⚙ ${t('Build Items & Auto-Build')}` },
                    { key: 'report', label: `📋 ${t('Build Item Report')} (${builds.length})` },
                ].map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        onClick={() => setTab(item.key)}
                        className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                            tab === item.key ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'
                        }`}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            {/* TAB 1: ASSEMBLY ITEMS */}
            {tab === 'assemblies' && (
                <div className="grid gap-4 md:grid-cols-2">
                    {assemblies.length === 0 ? (
                        <Card className="md:col-span-2">
                            <div className="py-8 text-center">
                                <div className="text-3xl">🧩</div>
                                <div className="mt-2 font-extrabold text-ink">{t('No Assembly Items Configured Yet')}</div>
                                <p className="mt-1 text-xs text-ink-soft">
                                    {t('Define raw materials / components for gift packs, repacked 1kg bags, assembled bundles, or manufactured items.')}
                                </p>
                                <Button className="mt-4" onClick={() => openBomEditor(null)}>
                                    + {t('Create First Assembly BOM')}
                                </Button>
                            </div>
                        </Card>
                    ) : (
                        assemblies.map((asm) => (
                            <Card key={asm.id}>
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <h3 className="text-base font-extrabold text-ink">{asm.name}</h3>
                                        <div className="text-xs text-ink-soft">
                                            {t('In Stock')}: <strong>{num(asm.stock, 2)} {asm.unit}</strong> · {t('Max Buildable Now')}: <strong className="text-emerald-700">{num(asm.max_buildable, 2)} {asm.unit}</strong>
                                        </div>
                                    </div>
                                    {asm.auto_build && <Badge tone="brand">⚡ {t('Auto-Build')}</Badge>}
                                </div>

                                <div className="mt-3 rounded-xl bg-paper/70 p-3 text-xs">
                                    <div className="mb-1.5 text-[10.5px] font-bold uppercase text-ink-soft">{t('Components per 1')} {asm.unit}</div>
                                    <ul className="space-y-1">
                                        {asm.ingredients.map((ing) => (
                                            <li key={ing.ingredient_id} className="flex justify-between">
                                                <span>
                                                    <strong>{ing.name}</strong> × {num(ing.quantity, 3)} {ing.unit}
                                                    <span className="ml-1 text-[10px] text-ink-soft">({t('Stock')}: {num(ing.stock, 2)})</span>
                                                </span>
                                                <span className="tabular font-semibold">{money(ing.quantity * ing.unit_cost, currency)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold">
                                        <span>{t('Est. Unit Cost')} (+{money(asm.overhead_cost, currency)} {t('overhead')})</span>
                                        <span className="tabular text-brand-700">{money(asm.est_unit_cost, currency)}</span>
                                    </div>
                                </div>

                                <div className="mt-3 flex flex-wrap justify-between gap-2">
                                    <div className="flex gap-1.5">
                                        <Button
                                            size="sm"
                                            variant="primary"
                                            onClick={() => {
                                                buildForm.setData({
                                                    product_id: asm.id,
                                                    quantity: 1,
                                                    overhead_cost: asm.overhead_cost,
                                                    is_auto_build: false,
                                                    notes: '',
                                                });
                                                setTab('build');
                                            }}
                                        >
                                            ⚙ {t('Build')}
                                        </Button>
                                        {asm.max_buildable >= 1 && (
                                            <Button
                                                size="sm"
                                                variant="accent"
                                                onClick={() =>
                                                    router.post(
                                                        '/manufacturing/build',
                                                        {
                                                            product_id: asm.id,
                                                            quantity: Math.floor(asm.max_buildable),
                                                            overhead_cost: asm.overhead_cost,
                                                            is_auto_build: true,
                                                            notes: '1-Click Auto-Build Max Available',
                                                        },
                                                        { preserveScroll: true },
                                                    )
                                                }
                                            >
                                                ⚡ {t('Auto-Build')} ({Math.floor(asm.max_buildable)})
                                            </Button>
                                        )}
                                    </div>
                                    <Button size="sm" variant="ghost" onClick={() => openBomEditor(asm)}>
                                        ✏️ {t('Edit BOM')}
                                    </Button>
                                </div>
                            </Card>
                        ))
                    )}
                </div>
            )}

            {/* TAB 2: BUILD ITEMS */}
            {tab === 'build' && (
                <Card title={t('Execute Production / Assembly Build')}>
                    {assemblies.length === 0 ? (
                        <p className="text-xs text-ink-soft">{t('Configure an Assembly Item first.')}</p>
                    ) : (
                        <form
                            className="max-w-xl space-y-4"
                            onSubmit={(e) => {
                                e.preventDefault();
                                buildForm.post('/manufacturing/build', {
                                    preserveScroll: true,
                                    onSuccess: () => setTab('report'),
                                });
                            }}
                        >
                            <Field label={t('Assembly Product to Build')} error={buildForm.errors.product_id}>
                                <Select
                                    value={buildForm.data.product_id}
                                    onChange={(e) => {
                                        const found = assemblies.find((a) => Number(a.id) === Number(e.target.value));
                                        buildForm.setData({
                                            ...buildForm.data,
                                            product_id: e.target.value,
                                            overhead_cost: found?.overhead_cost ?? 0,
                                        });
                                    }}
                                >
                                    {assemblies.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.name} ({t('Max Buildable')}: {num(a.max_buildable, 2)} {a.unit})
                                        </option>
                                    ))}
                                </Select>
                            </Field>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label={t('Quantity to Build')} error={buildForm.errors.quantity}>
                                    <div className="flex gap-2">
                                        <Input
                                            type="number"
                                            step="any"
                                            min="0.001"
                                            value={buildForm.data.quantity}
                                            onChange={(e) => buildForm.setData('quantity', e.target.value)}
                                            required
                                        />
                                        {selectedBuildAsm && selectedBuildAsm.max_buildable > 0 && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="secondary"
                                                onClick={() => buildForm.setData('quantity', Math.floor(selectedBuildAsm.max_buildable) || selectedBuildAsm.max_buildable)}
                                            >
                                                Max ({num(selectedBuildAsm.max_buildable, 2)})
                                            </Button>
                                        )}
                                    </div>
                                </Field>
                                <Field label={`${t('Overhead / Labour per Unit')} (${currency})`}>
                                    <Input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={buildForm.data.overhead_cost}
                                        onChange={(e) => buildForm.setData('overhead_cost', e.target.value)}
                                    />
                                </Field>
                            </div>

                            {selectedBuildAsm && (
                                <div className="rounded-xl border border-line bg-paper/60 p-3 text-xs">
                                    <div className="font-bold text-ink">
                                        {t('Estimated Run Total Cost')}:{' '}
                                        <span className="text-brand-700">
                                            {money(
                                                (selectedBuildAsm.materials_cost + Number(buildForm.data.overhead_cost || 0)) *
                                                    Number(buildForm.data.quantity || 0),
                                                currency,
                                            )}
                                        </span>
                                    </div>
                                </div>
                            )}

                            <Field label={t('Production Notes / Batch Ref')}>
                                <Input value={buildForm.data.notes} onChange={(e) => buildForm.setData('notes', e.target.value)} />
                            </Field>

                            <Button type="submit" disabled={buildForm.processing}>
                                {buildForm.processing ? t('Building…') : `⚙ ${t('Complete Build & Update Stock')}`}
                            </Button>
                        </form>
                    )}
                </Card>
            )}

            {/* TAB 3: BUILD ITEM REPORT */}
            {tab === 'report' && (
                <Card padded={false} className="overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
                        <div className="flex items-center gap-2 text-xs">
                            <Input
                                type="date"
                                value={filters.from}
                                onChange={(e) => router.get('/manufacturing', { from: e.target.value, to: filters.to }, { preserveState: true })}
                                className="h-9"
                            />
                            <span>→</span>
                            <Input
                                type="date"
                                value={filters.to}
                                onChange={(e) => router.get('/manufacturing', { from: filters.from, to: e.target.value }, { preserveState: true })}
                                className="h-9"
                            />
                        </div>
                        <a
                            href={`/manufacturing?from=${filters.from}&to=${filters.to}&export=csv`}
                            className="inline-flex h-9 items-center rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800"
                        >
                            ⬇ {t('Export Build CSV')}
                        </a>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">{t('Build #')}</th>
                                    <th className="px-4 py-3">{t('Finished Product')}</th>
                                    <th className="px-4 py-3">{t('Components Used')}</th>
                                    <th className="px-4 py-3 text-right">{t('Qty Built')}</th>
                                    <th className="px-4 py-3 text-right">{t('Unit Cost')}</th>
                                    <th className="px-4 py-3 text-right">{t('Total Cost')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {builds.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-10 text-center text-ink-soft">{t('No production builds in this date range.')}</td>
                                    </tr>
                                ) : (
                                    builds.map((b) => (
                                        <tr key={b.id} className="hover:bg-paper/40">
                                            <td className="px-4 py-3">
                                                <div className="font-mono font-extrabold text-ink">{b.build_no}</div>
                                                <div className="text-[10.5px] text-ink-soft">{b.built_at} · {b.branch_name}</div>
                                                {b.is_auto_build && <Badge tone="brand">Auto-Build</Badge>}
                                            </td>
                                            <td className="px-4 py-3 font-bold text-ink">{b.product_name}</td>
                                            <td className="px-4 py-3 text-[11px] text-ink-soft">
                                                {b.items.map((it, i) => (
                                                    <div key={i}>{it.name} × {num(it.quantity_used, 3)} {it.unit}</div>
                                                ))}
                                            </td>
                                            <td className="tabular px-4 py-3 text-right font-extrabold">{num(b.quantity_built, 2)} {b.unit}</td>
                                            <td className="tabular px-4 py-3 text-right">{money(b.unit_cost, currency)}</td>
                                            <td className="tabular px-4 py-3 text-right font-black text-brand-700">{money(b.total_cost, currency)}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* BOM EDITOR MODAL */}
            <Modal open={bomModal} onClose={() => setBomModal(false)} title={t('Configure Assembly Item (Bill of Materials)')}>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        bomForm.post('/manufacturing/bom', {
                            preserveScroll: true,
                            onSuccess: () => setBomModal(false),
                        });
                    }}
                >
                    <Field label={t('Finished / Assembled Product')} error={bomForm.errors.product_id}>
                        <Select value={bomForm.data.product_id} onChange={(e) => bomForm.setData('product_id', e.target.value)}>
                            {catalog.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name} ({t('Sell')}: {money(p.sell_price, currency)})
                                </option>
                            ))}
                        </Select>
                    </Field>

                    {bomForm.errors.ingredients && (
                        <div className="rounded-xl bg-danger-50 p-2.5 text-xs font-semibold text-danger-600">{bomForm.errors.ingredients}</div>
                    )}

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-ink">{t('Raw Materials / Components per 1 Unit')}</span>
                            <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => bomForm.setData('ingredients', [...bomForm.data.ingredients, { ingredient_id: catalog[0]?.id ?? '', quantity: 1 }])}
                            >
                                + {t('Add Component')}
                            </Button>
                        </div>

                        {bomForm.data.ingredients.map((row, idx) => (
                            <div key={idx} className="grid grid-cols-12 items-center gap-2">
                                <div className="col-span-8">
                                    <Select
                                        value={row.ingredient_id}
                                        onChange={(e) =>
                                            bomForm.setData(
                                                'ingredients',
                                                bomForm.data.ingredients.map((r, i) => (i === idx ? { ...r, ingredient_id: e.target.value } : r)),
                                            )
                                        }
                                    >
                                        {catalog.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.name} ({t('Cost')}: {money(p.cost_price, currency)}/{p.unit})
                                            </option>
                                        ))}
                                    </Select>
                                </div>
                                <div className="col-span-3">
                                    <Input
                                        type="number"
                                        step="any"
                                        min="0.0001"
                                        value={row.quantity}
                                        onChange={(e) =>
                                            bomForm.setData(
                                                'ingredients',
                                                bomForm.data.ingredients.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)),
                                            )
                                        }
                                    />
                                </div>
                                <div className="col-span-1 text-right">
                                    {bomForm.data.ingredients.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => bomForm.setData('ingredients', bomForm.data.ingredients.filter((_, i) => i !== idx))}
                                            className="text-xs font-bold text-danger-600"
                                        >
                                            ✕
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>

                    <Field label={`${t('Labour / Packaging Overhead per 1 Unit')} (${currency})`}>
                        <Input
                            type="number"
                            step="any"
                            min="0"
                            value={bomForm.data.overhead_cost}
                            onChange={(e) => bomForm.setData('overhead_cost', e.target.value)}
                        />
                    </Field>

                    <Checkbox
                        label={t('Enable Auto-Build at POS Checkout (auto-assemble from components when finished stock is 0)')}
                        checked={bomForm.data.auto_build}
                        onChange={(e) => bomForm.setData('auto_build', e.target.checked)}
                    />

                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={() => setBomModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={bomForm.processing}>{t('Save Assembly BOM')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
