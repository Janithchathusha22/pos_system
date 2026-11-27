import { Head, Link, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Receipt from '../../Components/Receipt';
import { Badge, Button, Field, Input, Modal, Select } from '../../Components/ui';
import AppLayout from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';
import { loadCatalog, pendingCount, queueSale, syncPendingSales } from '../../lib/offline';
import { api, firstError, money, num, parseWeighedBarcode, round2, uuid } from '../../lib/util';

const PAYMENT_METHODS = ['cash', 'card', 'qr', 'bank', 'credit'];

function storage(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
        return fallback;
    }
}

function persist(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* storage unavailable (private mode) — holding carts is a convenience only */
    }
}

function terminalId() {
    let id = storage('terminal-id', null);
    if (!id) {
        id = Math.random().toString(36).slice(2, 6).toUpperCase();
        persist('terminal-id', id);
    }
    return id;
}

/** Mirrors App\Services\Pos\TaxCalculator for instant on-screen totals (server stays authoritative). */
export function computeTotals(tenant, lines, cartDiscount, applyServiceCharge) {
    const subtotal = round2(lines.reduce((sum, line) => sum + line.line_total, 0));
    const discount = Math.min(Math.max(Number(cartDiscount) || 0, 0), subtotal);
    const net = subtotal - discount;
    const taxableShare = subtotal > 0 ? lines.reduce((sum, l) => sum + (l.is_taxable ? l.line_total : 0), 0) / subtotal : 0;
    const taxableNet = net * taxableShare;
    const serviceCharge = applyServiceCharge ? round2((net * Number(tenant.service_charge_rate)) / 100) : 0;
    const vatRate = Number(tenant.vat_rate) / 100;
    const ssclRate = Number(tenant.sscl_rate) / 100;
    let vat;
    let sscl;
    let total;
    if (tenant.prices_include_tax) {
        const base = taxableNet / (1 + vatRate + ssclRate);
        vat = round2(base * vatRate);
        sscl = round2(base * ssclRate);
        total = net + serviceCharge;
    } else {
        vat = round2(taxableNet * vatRate);
        sscl = round2(taxableNet * ssclRate);
        total = net + serviceCharge + vat + sscl;
    }
    return { subtotal, discount: round2(discount), service_charge: serviceCharge, vat, sscl, total: round2(total) };
}

export default function Terminal({ shift, table }) {
    const { t, tr, locale } = useT();
    const { tenant, branch, auth, translations } = usePage().props;
    const features = tenant.features ?? [];
    const has = (feature) => features.includes(feature);
    const catalogKey = `${tenant.id}:${branch?.id}`;

    const [catalog, setCatalog] = useState({ products: [], categories: [], customers: [] });
    const [catalogState, setCatalogState] = useState('loading');
    const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
    const [pending, setPending] = useState(0);
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState(null);
    const [cart, setCart] = useState(() => (table?.open_order?.items ?? []).map((item) => ({ ...item, key: item.key ?? uuid() })));
    const [activeKey, setActiveKey] = useState(null);
    const [customerId, setCustomerId] = useState('');
    const [cartDiscount, setCartDiscount] = useState(0);
    const [orderType, setOrderType] = useState(table ? 'dine_in' : has('kitchen') ? 'takeaway' : 'retail');
    const [serviceChargeOn, setServiceChargeOn] = useState(true);
    const [held, setHeld] = useState(() => storage('held-carts', []));
    const [picker, setPicker] = useState(null);
    const [paying, setPaying] = useState(false);
    const [receipt, setReceipt] = useState(null);
    const [message, setMessage] = useState(null);
    const searchRef = useRef(null);

    const focusSearch = useCallback(() => setTimeout(() => searchRef.current?.focus(), 0), []);
    const notify = useCallback((text, tone = 'error') => {
        setMessage({ text, tone });
        setTimeout(() => setMessage(null), 3500);
    }, []);

    const refreshCatalog = useCallback(async () => {
        try {
            const data = await loadCatalog(catalogKey);
            setCatalog(data);
            setCatalogState(data.fromCache ? 'cached' : 'live');
        } catch {
            setCatalogState('error');
        }
    }, [catalogKey]);

    const runSync = useCallback(async () => {
        try {
            const result = await syncPendingSales();
            if (result.synced > 0) notify(t(':count offline sale(s) synced.', { count: result.synced }), 'ok');
            if (result.rejected.length > 0) notify(`${t('Sync rejected')}: ${result.rejected[0].message}`);
        } catch {
            /* still offline — keep the queue */
        }
        setPending(await pendingCount());
    }, [notify, t]);

    useEffect(() => {
        refreshCatalog();
        pendingCount().then(setPending);
        const goOnline = () => {
            setOnline(true);
            runSync().then(refreshCatalog);
        };
        const goOffline = () => setOnline(false);
        window.addEventListener('online', goOnline);
        window.addEventListener('offline', goOffline);
        const heartbeat = setInterval(() => navigator.onLine && pendingCount().then((count) => count > 0 && runSync()), 30000);
        focusSearch();
        return () => {
            window.removeEventListener('online', goOnline);
            window.removeEventListener('offline', goOffline);
            clearInterval(heartbeat);
        };
    }, [refreshCatalog, runSync, focusSearch]);

    const productsById = useMemo(() => new Map(catalog.products.map((p) => [p.id, p])), [catalog.products]);

    const visibleProducts = useMemo(() => {
        const term = search.trim().toLowerCase();
        return catalog.products
            .filter((p) => !category || p.category_id === category)
            .filter((p) => {
                if (!term) return true;
                const names = Object.values(p.name ?? {}).filter(Boolean).join(' ').toLowerCase();
                return names.includes(term) || p.sku?.toLowerCase().includes(term) || p.barcode === term;
            })
            .slice(0, 60);
    }, [catalog.products, search, category]);

    /* ---------------- cart operations ---------------- */

    const lineFrom = (product, { variant = null, unit = null, quantity = 1, serials = [] } = {}) => ({
        key: uuid(),
        product_id: product.id,
        variant_id: variant?.id ?? null,
        unit_id: unit?.id ?? null,
        name: variant ? Object.fromEntries(Object.entries(product.name).map(([k, v]) => [k, v ? `${v} (${variant.label})` : v])) : product.name,
        unit_name: unit?.name ?? product.base_unit,
        list_price: unit?.sell_price ?? variant?.sell_price ?? product.sell_price,
        price: unit?.sell_price ?? variant?.sell_price ?? product.sell_price,
        price_overridden: false,
        quantity,
        discount: 0,
        serials,
        note: '',
        is_taxable: product.is_taxable,
        send_to_kitchen: product.send_to_kitchen,
        kot_sent: 0,
    });

    const addLine = (product, options = {}) => {
        setCart((current) => {
            const match = current.find(
                (line) =>
                    line.product_id === product.id &&
                    line.variant_id === (options.variant?.id ?? null) &&
                    line.unit_id === (options.unit?.id ?? null) &&
                    !line.price_overridden &&
                    product.type !== 'weighed',
            );
            if (match) {
                setActiveKey(match.key);
                return current.map((line) =>
                    line.key === match.key
                        ? { ...line, quantity: round2(line.quantity + (options.quantity ?? 1)), serials: [...(line.serials ?? []), ...(options.serials ?? [])] }
                        : line,
                );
            }
            const line = lineFrom(product, options);
            setActiveKey(line.key);
            return [...current, line];
        });
        focusSearch();
    };

    const selectProduct = (product, unit = null) => {
        if (product.type === 'variant' && product.variants.length > 0) return setPicker({ type: 'variant', product });
        if (product.type === 'serial') return setPicker({ type: 'serial', product });
        if (product.type === 'weighed') return setPicker({ type: 'weight', product });
        addLine(product, { unit });
    };

    const updateLine = (key, changes) => setCart((current) => current.map((line) => (line.key === key ? { ...line, ...changes } : line)));
    const removeLine = (key) => setCart((current) => current.filter((line) => line.key !== key));

    const handleScan = (code) => {
        const value = code.trim();
        if (!value) return;

        const weighed = has('weighed_items') ? parseWeighedBarcode(value) : null;
        if (weighed) {
            const product = catalog.products.find((p) => p.type === 'weighed' && (p.barcode === weighed.plu || p.sku === weighed.plu));
            if (product) return addLine(product, { quantity: weighed.quantity });
        }

        for (const product of catalog.products) {
            if (product.barcode === value || product.sku?.toLowerCase() === value.toLowerCase()) return selectProduct(product);
            const variant = product.variants.find((v) => v.barcode === value || v.sku === value);
            if (variant) return addLine(product, { variant });
            const unit = product.units.find((u) => u.barcode === value);
            if (unit) return addLine(product, { unit });
            if (product.type === 'serial' && product.serials.includes(value)) {
                const alreadyInCart = cart.some((line) => line.serials?.includes(value));
                if (alreadyInCart) return notify(t('IMEI already in cart.'));
                return addLine(product, { serials: [value] });
            }
        }

        if (visibleProducts.length === 1) return selectProduct(visibleProducts[0]);
        notify(t('No product found for ":code"', { code: value }));
    };

    /* ---------------- totals ---------------- */

    const lines = cart.map((line) => {
        const product = productsById.get(line.product_id);
        return {
            ...line,
            line_total: round2(Math.max(0, Number(line.price) * Number(line.quantity) - Number(line.discount || 0))),
            is_taxable: product?.is_taxable ?? line.is_taxable ?? true,
        };
    });
    const applyServiceCharge = has('service_charge') && serviceChargeOn && ['dine_in', 'retail'].includes(orderType);
    const totals = computeTotals(tenant, lines, cartDiscount, applyServiceCharge);
    const customer = catalog.customers.find((c) => String(c.id) === String(customerId));
    const activeLine = cart.find((line) => line.key === activeKey);

    /* ---------------- hold / recall / clear ---------------- */

    const resetSale = () => {
        setCart([]);
        setCustomerId('');
        setCartDiscount(0);
        setActiveKey(null);
        focusSearch();
    };

    const holdCart = () => {
        if (cart.length === 0) return;
        const next = [...held, { id: uuid(), at: new Date().toISOString(), cart, customerId, cartDiscount, total: totals.total }];
        setHeld(next);
        persist('held-carts', next);
        resetSale();
        notify(t('Cart held.'), 'ok');
    };

    const recallCart = (entry) => {
        setCart(entry.cart);
        setCustomerId(entry.customerId);
        setCartDiscount(entry.cartDiscount);
        const next = held.filter((h) => h.id !== entry.id);
        setHeld(next);
        persist('held-carts', next);
        setPicker(null);
    };

    /* ---------------- tables & KOT ---------------- */

    const tableItems = () =>
        cart.map(({ key, product_id, variant_id, unit_id, name, unit_name, price, list_price, price_overridden, quantity, discount, serials, note, send_to_kitchen, kot_sent }) => ({
            key, product_id, variant_id, unit_id, name, unit_name, price, list_price, price_overridden, quantity, discount, serials, note, send_to_kitchen, kot_sent,
        }));

    const saveTable = async () => {
        await api(`/ops/tables/${table.id}/order`, { method: 'PUT', body: { items: tableItems() } });
    };

    const sendKot = async () => {
        try {
            await saveTable();
            const { table: updated } = await api(`/ops/tables/${table.id}/kot`, { method: 'POST' });
            setCart(updated.open_order.items.map((item) => ({ ...item, key: item.key ?? uuid() })));
            notify(t('KOT sent to kitchen.'), 'ok');
        } catch (error) {
            notify(firstError(error));
        }
    };

    /* ---------------- checkout ---------------- */

    const checkout = async (payments) => {
        const payload = {
            idempotency_key: uuid(),
            items: cart.map((line) => ({
                product_id: line.product_id,
                variant_id: line.variant_id,
                unit_id: line.unit_id,
                quantity: Number(line.quantity),
                price: line.price_overridden ? Number(line.price) : null,
                discount: Number(line.discount || 0),
                serials: line.serials?.length ? line.serials : null,
                note: line.note || null,
            })),
            payments,
            discount: Number(cartDiscount || 0),
            customer_id: customerId || null,
            order_type: orderType,
            restaurant_table_id: table?.id ?? null,
            service_charge: serviceChargeOn,
            locale,
        };

        const finish = (sale) => {
            setReceipt(sale);
            setPaying(false);
            setCatalog((current) => ({
                ...current,
                products: current.products.map((product) => {
                    const sold = cart.filter((line) => line.product_id === product.id);
                    if (sold.length === 0) return product;
                    const units = sold.reduce((sum, line) => {
                        const unit = product.units.find((u) => u.id === line.unit_id);
                        return sum + Number(line.quantity) * (unit?.factor ?? 1);
                    }, 0);
                    const soldSerials = sold.flatMap((line) => line.serials ?? []);
                    return { ...product, stock: product.stock - units, serials: product.serials.filter((s) => !soldSerials.includes(s)) };
                }),
            }));
            resetSale();
            if (table) router.visit('/ops/tables');
        };

        const queueOffline = async () => {
            const offlineRef = `OFF-${terminalId()}-${Math.floor(Date.now() / 1000)}`;
            await queueSale({ ...payload, offline_ref: offlineRef, created_at: new Date().toISOString() });
            setPending(await pendingCount());
            const paid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
            finish({
                ...totals,
                invoice_no: offlineRef,
                offline_ref: offlineRef,
                status: 'completed',
                created_at: new Date().toISOString(),
                locale,
                cashier: auth.user.name,
                customer,
                items: lines.map((line) => ({ ...line, unit_price: line.price })),
                payments,
                paid,
                change: round2(Math.max(0, paid - totals.total)),
            });
        };

        if (!navigator.onLine) return queueOffline();

        try {
            const { sale } = await api('/pos/sales', { method: 'POST', body: payload });
            finish(sale);
        } catch (error) {
            if (error?.status === undefined || error?.status >= 500) return queueOffline();
            notify(firstError(error));
        }
    };

    /* ---------------- keyboard shortcuts ---------------- */

    useEffect(() => {
        const onKey = (event) => {
            if (picker || receipt) return;
            const actions = {
                F2: () => searchRef.current?.focus(),
                F4: holdCart,
                F8: () => setPicker({ type: 'held' }),
                F9: () => cart.length && setPaying(true),
            };
            if (actions[event.key]) {
                event.preventDefault();
                actions[event.key]();
            }
            if (event.key === 'Delete' && activeKey && document.activeElement === searchRef.current && !search) removeLine(activeKey);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col lg:flex-row">
            <Head title={t('POS Terminal')} />

            {/* ---------------- left: catalog ---------------- */}
            <section className="flex min-h-0 flex-1 flex-col border-line lg:border-r">
                <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface p-3">
                    <form
                        className="flex-1"
                        onSubmit={(event) => {
                            event.preventDefault();
                            handleScan(search);
                            setSearch('');
                        }}
                    >
                        <Input
                            ref={searchRef}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('Scan barcode or search (EN / සිං / தமி) — F2')}
                            className="h-12 text-base"
                            aria-label={t('Search')}
                        />
                    </form>
                    <StatusPill online={online} pending={pending} catalogState={catalogState} t={t} onSync={runSync} />
                </div>

                <div className="flex gap-2 overflow-x-auto border-b border-line bg-surface px-3 py-2">
                    <CategoryChip active={!category} onClick={() => setCategory(null)}>
                        {t('All')}
                    </CategoryChip>
                    {catalog.categories.map((c) => (
                        <CategoryChip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
                            {tr(c.name)}
                        </CategoryChip>
                    ))}
                </div>

                {!shift && (
                    <div className="flex items-center justify-between gap-2 bg-saffron-100 px-4 py-2 text-sm text-saffron-700">
                        <span>{t('No open shift. Sales will not be counted in an X/Z report.')}</span>
                        <Link href="/pos/shift" className="font-semibold underline">
                            {t('Open shift')}
                        </Link>
                    </div>
                )}

                <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto p-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                    {catalogState === 'loading' && <p className="col-span-full p-6 text-center text-sm text-ink-soft">{t('Loading catalog…')}</p>}
                    {catalogState !== 'loading' && visibleProducts.length === 0 && (
                        <p className="col-span-full p-6 text-center text-sm text-ink-soft">{t('No products match.')}</p>
                    )}
                    {visibleProducts.map((product) => (
                        <button
                            key={product.id}
                            type="button"
                            onClick={() => selectProduct(product)}
                            className="flex min-h-24 flex-col justify-between rounded-xl border border-line bg-surface p-3 text-left transition hover:border-brand-500 hover:shadow-sm active:scale-[0.98]"
                        >
                            <span className="line-clamp-2 text-sm font-semibold leading-snug" lang={locale}>
                                {tr(product.name)}
                            </span>
                            <span className="mt-2 flex items-end justify-between gap-1">
                                <span className="tabular text-sm font-bold text-brand-700">
                                    {num(product.sell_price)}
                                    {product.type === 'weighed' && <span className="text-xs font-medium text-ink-soft">/{product.base_unit}</span>}
                                </span>
                                {product.track_stock && (
                                    <span className={`tabular text-[11px] ${product.stock <= 0 ? 'font-semibold text-danger-600' : 'text-ink-soft'}`}>
                                        {num(product.stock, 3)}
                                    </span>
                                )}
                            </span>
                            {product.type === 'batch' && product.next_batch?.expiry_date && (
                                <span className="mt-1 text-[11px] text-ink-soft">
                                    {t('Exp')} {product.next_batch.expiry_date}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            </section>

            {/* ---------------- right: cart ---------------- */}
            <section className="flex max-h-[60vh] w-full flex-col bg-surface lg:max-h-none lg:w-[420px]">
                <div className="flex items-center gap-2 border-b border-line p-3">
                    {table ? (
                        <div className="flex-1 font-semibold">
                            {t('Table')} {table.name} <span className="text-sm font-normal text-ink-soft">· {table.zone}</span>
                        </div>
                    ) : has('kitchen') || has('tables') ? (
                        <div className="flex flex-1 gap-1">
                            {['takeaway', 'delivery', 'retail'].map((type) => (
                                <button
                                    key={type}
                                    type="button"
                                    onClick={() => setOrderType(type)}
                                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${orderType === type ? 'bg-ink text-white' : 'bg-paper text-ink-soft'}`}
                                >
                                    {t(type === 'retail' ? 'Counter' : type === 'takeaway' ? 'Takeaway' : 'Delivery')}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <div className="flex-1 font-semibold">{t('Current sale')}</div>
                    )}
                    <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="h-9 w-40 text-xs" aria-label={t('Customer')}>
                        <option value="">{t('Walk-in customer')}</option>
                        {catalog.customers.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                                {Number(c.balance) > 0 ? ` (${num(c.balance)})` : ''}
                            </option>
                        ))}
                    </Select>
                </div>

                <ul className="flex-1 divide-y divide-line overflow-y-auto">
                    {cart.length === 0 && <li className="p-8 text-center text-sm text-ink-soft">{t('Scan or tap a product to start.')}</li>}
                    {lines.map((line) => {
                        const product = productsById.get(line.product_id);
                        const active = line.key === activeKey;
                        return (
                            <li key={line.key} className={active ? 'bg-brand-50/60' : ''}>
                                <button type="button" className="flex w-full items-start gap-2 px-3 py-2.5 text-left" onClick={() => setActiveKey(active ? null : line.key)}>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium" lang={locale}>
                                            {tr(line.name)}
                                        </span>
                                        <span className="tabular text-xs text-ink-soft">
                                            {num(line.quantity, 3)} {line.unit_name} × {num(line.price)}
                                            {Number(line.discount) > 0 && ` − ${num(line.discount)}`}
                                            {line.serials?.length > 0 && ` · ${line.serials.join(', ')}`}
                                        </span>
                                        {table && line.send_to_kitchen && (
                                            <span className="mt-0.5 block text-[11px]">
                                                {Number(line.kot_sent || 0) >= Number(line.quantity) ? (
                                                    <Badge tone="brand">{t('Sent to kitchen')}</Badge>
                                                ) : (
                                                    <Badge tone="warn">{t('Not sent')}</Badge>
                                                )}
                                            </span>
                                        )}
                                    </span>
                                    <span className="tabular text-sm font-semibold">{num(line.line_total)}</span>
                                </button>
                                {active && (
                                    <LineEditor
                                        line={line}
                                        product={product}
                                        t={t}
                                        multiUnit={has('multi_unit')}
                                        onChange={(changes) => updateLine(line.key, changes)}
                                        onRemove={() => removeLine(line.key)}
                                    />
                                )}
                            </li>
                        );
                    })}
                </ul>

                <div className="border-t border-line p-3">
                    <dl className="tabular space-y-1 text-sm">
                        <TotalRow label={t('Subtotal')} value={totals.subtotal} />
                        <div className="flex items-center justify-between">
                            <dt className="text-ink-soft">{t('Discount')}</dt>
                            <dd>
                                <input
                                    type="number"
                                    min="0"
                                    value={cartDiscount || ''}
                                    onChange={(e) => setCartDiscount(e.target.value)}
                                    className="h-7 w-24 rounded-md border border-line px-2 text-right text-sm"
                                    placeholder="0"
                                    aria-label={t('Discount')}
                                />
                            </dd>
                        </div>
                        {has('service_charge') && (
                            <div className="flex items-center justify-between">
                                <dt>
                                    <label className="flex items-center gap-2 text-ink-soft">
                                        <input type="checkbox" checked={serviceChargeOn} onChange={(e) => setServiceChargeOn(e.target.checked)} className="accent-brand-600" />
                                        {t('Service Charge')} {num(tenant.service_charge_rate)}%
                                    </label>
                                </dt>
                                <dd>{num(totals.service_charge)}</dd>
                            </div>
                        )}
                        {totals.vat > 0 && <TotalRow label={`${t('VAT')} ${tenant.prices_include_tax ? `(${t('incl.')})` : ''}`} value={totals.vat} muted />}
                        {totals.sscl > 0 && <TotalRow label={`SSCL ${tenant.prices_include_tax ? `(${t('incl.')})` : ''}`} value={totals.sscl} muted />}
                    </dl>
                    <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2">
                        <span className="font-semibold">{t('Total')}</span>
                        <span className="tabular text-2xl font-bold">{money(totals.total, tenant.currency)}</span>
                    </div>

                    <div className="mt-3 grid grid-cols-4 gap-2">
                        <Button variant="secondary" onClick={holdCart} disabled={!cart.length} title="F4">
                            {t('Hold')}
                        </Button>
                        <Button variant="secondary" onClick={() => setPicker({ type: 'held' })} title="F8">
                            {t('Recall')} {held.length > 0 && <Badge tone="warn">{held.length}</Badge>}
                        </Button>
                        <Button variant="ghost" onClick={resetSale} disabled={!cart.length}>
                            {t('Clear')}
                        </Button>
                        {table ? (
                            <Button variant="secondary" onClick={sendKot} disabled={!cart.length}>
                                KOT
                            </Button>
                        ) : (
                            <span />
                        )}
                    </div>
                    {table && (
                        <Button
                            variant="secondary"
                            className="mt-2 w-full"
                            onClick={async () => {
                                try {
                                    await saveTable();
                                    router.visit('/ops/tables');
                                } catch (error) {
                                    notify(firstError(error));
                                }
                            }}
                        >
                            {t('Save to table')}
                        </Button>
                    )}
                    <Button variant="accent" size="lg" className="mt-2 w-full text-lg" disabled={!cart.length} onClick={() => setPaying(true)} title="F9">
                        {t('Pay')} · {money(totals.total, tenant.currency)}
                    </Button>
                </div>
            </section>

            {message && (
                <div
                    className={`fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-3 text-sm font-medium shadow-lg ${
                        message.tone === 'ok' ? 'bg-ink text-white' : 'bg-danger-600 text-white'
                    }`}
                    role="status"
                >
                    {message.text}
                </div>
            )}

            {picker?.type === 'variant' && (
                <VariantPicker product={picker.product} t={t} tr={tr} onPick={(variant) => (addLine(picker.product, { variant }), setPicker(null))} onClose={() => setPicker(null)} />
            )}
            {picker?.type === 'serial' && (
                <SerialPicker
                    product={picker.product}
                    taken={cart.flatMap((line) => line.serials ?? [])}
                    t={t}
                    tr={tr}
                    onPick={(serial) => (addLine(picker.product, { serials: [serial] }), setPicker(null))}
                    onClose={() => setPicker(null)}
                />
            )}
            {picker?.type === 'weight' && (
                <WeightPicker product={picker.product} t={t} tr={tr} onPick={(quantity) => (addLine(picker.product, { quantity }), setPicker(null))} onClose={() => setPicker(null)} />
            )}
            {picker?.type === 'held' && (
                <Modal open title={t('Held carts')} onClose={() => setPicker(null)}>
                    {held.length === 0 && <p className="text-sm text-ink-soft">{t('No held carts.')}</p>}
                    <ul className="divide-y divide-line">
                        {held.map((entry) => (
                            <li key={entry.id} className="flex items-center justify-between py-2 text-sm">
                                <span>
                                    {new Date(entry.at).toLocaleTimeString()} · {entry.cart.length} {t('items')}
                                </span>
                                <Button size="sm" onClick={() => recallCart(entry)}>
                                    {money(entry.total, tenant.currency)}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </Modal>
            )}

            {paying && <PaymentModal total={totals.total} customer={customer} currency={tenant.currency} t={t} creditEnabled={has('credit_ledger')} onPay={checkout} onClose={() => setPaying(false)} />}

            {receipt && (
                <Modal open wide title={`${t('Sale complete')} · ${receipt.invoice_no}`} onClose={() => (setReceipt(null), focusSearch())}>
                    {receipt.offline_ref && receipt.invoice_no === receipt.offline_ref && (
                        <p className="mb-3 rounded-lg bg-saffron-100 px-3 py-2 text-sm text-saffron-700">{t('Saved offline. It will sync automatically when the internet is back.')}</p>
                    )}
                    {Number(receipt.change) > 0 && (
                        <div className="mb-4 rounded-xl bg-brand-50 p-4 text-center">
                            <div className="text-sm text-brand-700">{t('Change')}</div>
                            <div className="tabular text-4xl font-bold text-brand-700">{money(receipt.change, tenant.currency)}</div>
                        </div>
                    )}
                    <div className="max-h-[50vh] overflow-y-auto rounded-lg border border-line bg-paper py-3">
                        <div className="origin-top scale-[0.7]" style={{ marginBottom: '-30%' }}>
                            <Receipt sale={receipt} tenant={tenant} dictionary={translations} locale={locale} />
                        </div>
                    </div>
                    <div className="mt-4 flex gap-2">
                        <Button variant="secondary" className="flex-1" onClick={() => window.print()}>
                            {t('Print receipt')}
                        </Button>
                        <Button className="flex-1" autoFocus onClick={() => (setReceipt(null), focusSearch())}>
                            {t('New sale')}
                        </Button>
                    </div>
                </Modal>
            )}
        </div>
    );
}

Terminal.layout = (page) => <AppLayout fullBleed>{page}</AppLayout>;

function StatusPill({ online, pending, catalogState, t, onSync }) {
    return (
        <button
            type="button"
            onClick={onSync}
            className={`flex h-12 items-center gap-2 rounded-lg px-3 text-xs font-semibold ${online ? 'bg-brand-50 text-brand-700' : 'bg-danger-50 text-danger-600'}`}
            title={catalogState === 'cached' ? t('Using cached catalog') : ''}
        >
            <span className={`size-2 rounded-full ${online ? 'bg-brand-500' : 'bg-danger-600'}`} />
            {online ? t('Online') : t('Offline')}
            {pending > 0 && <Badge tone="warn">{t(':count queued', { count: pending })}</Badge>}
        </button>
    );
}

function CategoryChip({ active, children, onClick }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition ${active ? 'bg-ink text-white' : 'bg-paper text-ink-soft hover:text-ink'}`}
        >
            {children}
        </button>
    );
}

function TotalRow({ label, value, muted = false }) {
    return (
        <div className={`flex justify-between ${muted ? 'text-xs text-ink-soft' : ''}`}>
            <dt className="text-ink-soft">{label}</dt>
            <dd>{num(value)}</dd>
        </div>
    );
}

function LineEditor({ line, product, t, multiUnit, onChange, onRemove }) {
    const step = product?.type === 'weighed' ? 0.05 : 1;
    const units = product ? [{ id: null, name: product.base_unit, sell_price: product.sell_price, factor: 1 }, ...product.units] : [];
    return (
        <div className="grid grid-cols-2 gap-2 px-3 pb-3 text-xs">
            <Field label={t('Quantity')}>
                <div className="flex">
                    <button type="button" className="h-9 w-9 rounded-l-lg border border-line bg-paper text-lg" onClick={() => onChange({ quantity: Math.max(step, round2(line.quantity - step)) })}>
                        −
                    </button>
                    <input
                        type="number"
                        step="any"
                        min="0"
                        value={line.quantity}
                        disabled={product?.type === 'serial'}
                        onChange={(e) => onChange({ quantity: e.target.value === '' ? '' : Number(e.target.value) })}
                        className="tabular h-9 w-full border-y border-line text-center text-sm"
                    />
                    <button
                        type="button"
                        className="h-9 w-9 rounded-r-lg border border-line bg-paper text-lg disabled:opacity-40"
                        disabled={product?.type === 'serial'}
                        onClick={() => onChange({ quantity: round2(Number(line.quantity) + step) })}
                    >
                        +
                    </button>
                </div>
            </Field>
            {multiUnit && units.length > 1 ? (
                <Field label={t('Unit')}>
                    <Select
                        className="h-9 text-sm"
                        value={line.unit_id ?? ''}
                        onChange={(e) => {
                            const unit = units.find((u) => String(u.id ?? '') === e.target.value);
                            onChange({ unit_id: unit.id, unit_name: unit.name, price: unit.sell_price, list_price: unit.sell_price, price_overridden: false });
                        }}
                    >
                        {units.map((unit) => (
                            <option key={unit.id ?? 'base'} value={unit.id ?? ''}>
                                {unit.name}
                                {unit.factor !== 1 ? ` (${unit.factor})` : ''}
                            </option>
                        ))}
                    </Select>
                </Field>
            ) : (
                <span />
            )}
            <Field label={t('Unit price')}>
                <Input
                    type="number"
                    min="0"
                    step="any"
                    className="tabular h-9"
                    value={line.price}
                    onChange={(e) => onChange({ price: e.target.value, price_overridden: Number(e.target.value) !== Number(line.list_price) })}
                />
            </Field>
            <Field label={t('Line discount')}>
                <Input type="number" min="0" step="any" className="tabular h-9" value={line.discount || ''} onChange={(e) => onChange({ discount: e.target.value })} />
            </Field>
            <Field label={t('Note')} className="col-span-2">
                <Input className="h-9" value={line.note ?? ''} onChange={(e) => onChange({ note: e.target.value })} placeholder={t('e.g. less spicy')} />
            </Field>
            <Button variant="ghost" size="sm" className="col-span-2 text-danger-600" onClick={onRemove}>
                {t('Remove item')}
            </Button>
        </div>
    );
}

function VariantPicker({ product, t, tr, onPick, onClose }) {
    return (
        <Modal open wide title={tr(product.name)} onClose={onClose}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {product.variants.map((variant) => (
                    <button
                        key={variant.id}
                        type="button"
                        onClick={() => onPick(variant)}
                        disabled={variant.stock <= 0}
                        className="rounded-xl border border-line p-3 text-left hover:border-brand-500 disabled:opacity-40"
                    >
                        <div className="font-semibold">{variant.label}</div>
                        <div className="tabular text-sm text-brand-700">{num(variant.sell_price)}</div>
                        <div className="text-xs text-ink-soft">
                            {t('Stock')}: {num(variant.stock)}
                        </div>
                    </button>
                ))}
            </div>
        </Modal>
    );
}

function SerialPicker({ product, taken, t, tr, onPick, onClose }) {
    const [value, setValue] = useState('');
    const available = product.serials.filter((serial) => !taken.includes(serial));
    const filtered = available.filter((serial) => serial.includes(value.trim()));
    return (
        <Modal open title={`${tr(product.name)} · IMEI`} onClose={onClose}>
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    if (available.includes(value.trim())) onPick(value.trim());
                }}
            >
                <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={t('Scan or type IMEI / serial')} />
            </form>
            <ul className="mt-3 max-h-64 divide-y divide-line overflow-y-auto">
                {filtered.length === 0 && <li className="py-4 text-center text-sm text-ink-soft">{t('No IMEI in stock.')}</li>}
                {filtered.map((serial) => (
                    <li key={serial}>
                        <button type="button" className="tabular w-full px-2 py-2 text-left text-sm hover:bg-paper" onClick={() => onPick(serial)}>
                            {serial}
                        </button>
                    </li>
                ))}
            </ul>
            {product.warranty_months > 0 && <p className="mt-3 text-xs text-ink-soft">{t('Warranty')}: {product.warranty_months} {t('months')}</p>}
        </Modal>
    );
}

function WeightPicker({ product, t, tr, onPick, onClose }) {
    const [value, setValue] = useState('');
    const presets = [0.1, 0.25, 0.5, 1, 2, 5];
    return (
        <Modal open title={`${tr(product.name)} · ${product.base_unit}`} onClose={onClose}>
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    if (Number(value) > 0) onPick(Number(value));
                }}
            >
                <Input autoFocus type="number" step="any" min="0" value={value} onChange={(e) => setValue(e.target.value)} className="h-14 text-2xl" placeholder="0.000" />
                <div className="mt-3 grid grid-cols-3 gap-2">
                    {presets.map((preset) => (
                        <Button key={preset} variant="secondary" onClick={() => onPick(preset)}>
                            {preset} {product.base_unit}
                        </Button>
                    ))}
                </div>
                <p className="tabular mt-3 text-sm text-ink-soft">
                    {num(product.sell_price)} / {product.base_unit} → {num(Number(value || 0) * product.sell_price)}
                </p>
                <Button type="submit" className="mt-3 w-full" disabled={!(Number(value) > 0)}>
                    {t('Add')}
                </Button>
            </form>
        </Modal>
    );
}

function PaymentModal({ total, customer, currency, t, creditEnabled, onPay, onClose }) {
    const [tenders, setTenders] = useState([{ method: 'cash', amount: total, reference: '' }]);
    const [busy, setBusy] = useState(false);
    const paid = round2(tenders.reduce((sum, tender) => sum + Number(tender.amount || 0), 0));
    const remaining = round2(total - paid);
    const methods = PAYMENT_METHODS.filter((m) => m !== 'credit' || creditEnabled);
    const labels = { cash: t('Cash'), card: t('Card'), qr: t('QR'), bank: t('Bank'), credit: t('Credit') };
    const quickCash = [...new Set([total, Math.ceil(total / 100) * 100, Math.ceil(total / 500) * 500, Math.ceil(total / 1000) * 1000, 5000])]
        .filter((amount) => amount >= total)
        .slice(0, 4);

    const setTender = (index, changes) => setTenders((current) => current.map((tender, i) => (i === index ? { ...tender, ...changes } : tender)));

    const submit = async () => {
        setBusy(true);
        await onPay(tenders.filter((tender) => Number(tender.amount) > 0).map((tender) => ({ ...tender, amount: Number(tender.amount) })));
        setBusy(false);
    };

    return (
        <Modal open title={t('Payment')} onClose={onClose}>
            <div className="mb-4 text-center">
                <div className="text-sm text-ink-soft">{t('Amount due')}</div>
                <div className="tabular text-3xl font-bold">{money(total, currency)}</div>
            </div>

            {tenders.map((tender, index) => (
                <div key={index} className="mb-2 flex gap-2">
                    <Select value={tender.method} onChange={(e) => setTender(index, { method: e.target.value })} className="w-28">
                        {methods.map((method) => (
                            <option key={method} value={method}>
                                {labels[method]}
                            </option>
                        ))}
                    </Select>
                    <Input type="number" min="0" step="any" className="tabular flex-1 text-right" value={tender.amount} onChange={(e) => setTender(index, { amount: e.target.value })} autoFocus={index === 0} />
                    {tenders.length > 1 && (
                        <Button variant="ghost" onClick={() => setTenders((current) => current.filter((_, i) => i !== index))} aria-label={t('Remove')}>
                            ✕
                        </Button>
                    )}
                </div>
            ))}

            <div className="mb-3 flex flex-wrap gap-2">
                {quickCash.map((amount) => (
                    <Button key={amount} size="sm" variant="secondary" onClick={() => setTenders([{ method: 'cash', amount, reference: '' }])}>
                        {num(amount)}
                    </Button>
                ))}
                <Button size="sm" variant="ghost" onClick={() => setTenders((current) => [...current, { method: 'card', amount: Math.max(0, remaining), reference: '' }])}>
                    + {t('Split payment')}
                </Button>
            </div>

            {tenders.some((tender) => tender.method === 'credit') && !customer && <p className="mb-2 text-sm text-danger-600">{t('Select a customer for credit sales.')}</p>}

            <div className="tabular flex justify-between rounded-lg bg-paper px-3 py-2 text-sm">
                <span>{remaining > 0 ? t('Remaining') : t('Change')}</span>
                <span className={`font-semibold ${remaining > 0 ? 'text-danger-600' : 'text-brand-700'}`}>{money(Math.abs(remaining), currency)}</span>
            </div>

            <Button variant="accent" size="lg" className="mt-4 w-full" disabled={busy || remaining > 0.001} onClick={submit}>
                {busy ? t('Processing…') : t('Complete sale')}
            </Button>
        </Modal>
    );
}
