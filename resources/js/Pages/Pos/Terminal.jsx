import { Head, Link, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DosageLabels, { formatDosageText } from '../../Components/DosageLabels';
import Receipt from '../../Components/Receipt';
import { Badge, Button, Field, Input, Modal, Select } from '../../Components/ui';
import AppLayout from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';
import { loadCatalog, pendingCount, queueSale, syncPendingSales } from '../../lib/offline';
import { api, firstError, money, num, parseWeighedBarcode, round2, uuid } from '../../lib/util';

const PAYMENT_METHODS = ['cash', 'card', 'qr', 'bank', 'credit'];

const DOSAGE_PRESETS = [
    { label: '1-1-1 After Meal · 5d', morning: 1, noon: 1, night: 1, meal_timing: 'after_meal', duration_days: 5 },
    { label: '1-0-1 After Meal · 5d', morning: 1, noon: 0, night: 1, meal_timing: 'after_meal', duration_days: 5 },
    { label: '1-0-0 Before Meal · 14d', morning: 1, noon: 0, night: 0, meal_timing: 'before_meal', duration_days: 14 },
    { label: '0-0-1 Bedtime · 7d', morning: 0, noon: 0, night: 1, meal_timing: 'bedtime', duration_days: 7 },
];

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
        /* storage unavailable */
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

function pharmacyUnitPrice(product, batch, unitType) {
    const unitsPerCard = Math.max(1, Number(product.units_per_card || 1));
    const cardsPerBox = Math.max(1, Number(product.cards_per_box || 1));
    if (batch) {
        if (unitType === 'box' && Number(batch.mrp_per_box) > 0) return Number(batch.mrp_per_box);
        if (unitType === 'card' && Number(batch.mrp_per_card) > 0) return Number(batch.mrp_per_card);
        if (unitType === 'unit' && Number(batch.mrp_per_unit) > 0) return Number(batch.mrp_per_unit);
        if (Number(batch.mrp_per_box) > 0) {
            if (unitType === 'card') return round2(Number(batch.mrp_per_box) / cardsPerBox);
            return round2(Number(batch.mrp_per_box) / (cardsPerBox * unitsPerCard));
        }
    }
    const factor = unitType === 'box' ? unitsPerCard * cardsPerBox : unitType === 'card' ? unitsPerCard : 1;
    return round2(Number(product.sell_price || 0) * factor);
}

function pharmacyUnitLabel(product, unitType) {
    if (unitType === 'box') return 'box';
    if (unitType === 'card') return 'card';
    return product.base_unit_name || product.base_unit || 'unit';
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
    const isPharmacy = has('pharmacy');
    const catalogKey = `${tenant.id}:${branch?.id}`;

    const [catalog, setCatalog] = useState({ products: [], categories: [], customers: [], doctors: [] });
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
    const [rxModalOpen, setRxModalOpen] = useState(false);
    const [rxData, setRxData] = useState({ doctor_id: '', doctor_name_manual: '', slmc_no: '', image_path: '', notes: '' });
    const [dosageLineKey, setDosageLineKey] = useState(null);
    const [substituteModal, setSubstituteModal] = useState(null);
    const [receipt, setReceipt] = useState(null);
    const [printMode, setPrintMode] = useState('receipt'); // 'receipt' | 'labels'
    const [labelLocale, setLabelLocale] = useState(locale);
    const [message, setMessage] = useState(null);
    const searchRef = useRef(null);

    const focusSearch = useCallback(() => setTimeout(() => searchRef.current?.focus(), 0), []);
    const notify = useCallback((text, tone = 'error') => {
        setMessage({ text, tone });
        setTimeout(() => setMessage(null), 4000);
    }, []);

    const refreshCatalog = useCallback(async () => {
        try {
            const data = await loadCatalog(catalogKey);
            setCatalog({ doctors: [], ...data });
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
            /* still offline */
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
                const names = [
                    ...Object.values(p.name ?? {}),
                    p.brand_name,
                    p.generic_name,
                    p.strength,
                    p.rack_location,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                return names.includes(term) || p.sku?.toLowerCase().includes(term) || p.barcode === term;
            })
            .slice(0, 60);
    }, [catalog.products, search, category]);

    /* ---------------- cart operations ---------------- */

    const lineFrom = (product, { variant = null, unit = null, quantity = 1, serials = [] } = {}) => {
        if (isPharmacy && product.type === 'batch') {
            const validBatches = (product.product_batches ?? []).filter((b) => !b.is_expired && b.qty_in_base_units > 0);
            const fefoBatch = validBatches[0] ?? null;
            const defaultUnitType = product.allow_loose_selling ? 'unit' : 'card';
            const unitPrice = pharmacyUnitPrice(product, fefoBatch, defaultUnitType);

            return {
                key: uuid(),
                product_id: product.id,
                variant_id: null,
                unit_id: null,
                product_batch_id: fefoBatch?.id ?? null,
                sold_unit_type: defaultUnitType,
                name: product.name,
                brand_name: product.brand_name,
                strength: product.strength,
                drug_schedule: product.drug_schedule,
                requires_prescription: product.requires_prescription,
                unit_name: pharmacyUnitLabel(product, defaultUnitType),
                list_price: unitPrice,
                price: unitPrice,
                price_overridden: false,
                quantity,
                discount: 0,
                serials: [],
                dosage_instruction_json: null,
                note: '',
                is_taxable: product.is_taxable,
                send_to_kitchen: false,
                kot_sent: 0,
            };
        }

        return {
            key: uuid(),
            product_id: product.id,
            variant_id: variant?.id ?? null,
            unit_id: unit?.id ?? null,
            product_batch_id: null,
            sold_unit_type: null,
            name: variant ? Object.fromEntries(Object.entries(product.name).map(([k, v]) => [k, v ? `${v} (${variant.label})` : v])) : product.name,
            unit_name: unit?.name ?? product.base_unit,
            list_price: unit?.sell_price ?? variant?.sell_price ?? product.sell_price,
            price: unit?.sell_price ?? variant?.sell_price ?? product.sell_price,
            price_overridden: false,
            quantity,
            discount: 0,
            serials,
            dosage_instruction_json: null,
            note: '',
            is_taxable: product.is_taxable,
            send_to_kitchen: product.send_to_kitchen,
            kot_sent: 0,
        };
    };

    const addLine = (product, options = {}) => {
        if (isPharmacy && product.type === 'batch') {
            const validBatches = (product.product_batches ?? []).filter((b) => !b.is_expired && b.qty_in_base_units > 0);
            if (validBatches.length === 0) {
                notify(
                    product.has_expired_only
                        ? t('EXPIRED STOCK BLOCKED: Only expired batches remain for this medicine. Check Substitutes!')
                        : t('Out of stock. Tap Substitutes to find a generic equivalent.'),
                );
                return;
            }
        }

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

    const openSubstitutes = async (product, event) => {
        event?.stopPropagation();
        setSubstituteModal({ product, loading: true, items: [] });
        try {
            const data = await api(`/pos/medicines/${product.id}/substitutes`);
            setSubstituteModal({ product, loading: false, items: data.substitutes ?? [] });
        } catch {
            setSubstituteModal({ product, loading: false, items: [] });
        }
    };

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

    /* ---------------- totals & clinical checks ---------------- */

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
    const cartNeedsRx = isPharmacy && cart.some((l) => l.requires_prescription || l.drug_schedule === 'rx' || l.drug_schedule === 'controlled');
    const cartHasControlled = isPharmacy && cart.some((l) => l.drug_schedule === 'controlled');

    /* ---------------- hold / recall / clear ---------------- */

    const resetSale = () => {
        setCart([]);
        setCustomerId('');
        setCartDiscount(0);
        setActiveKey(null);
        setRxData({ doctor_id: '', doctor_name_manual: '', slmc_no: '', image_path: '', notes: '' });
        focusSearch();
    };

    const holdCart = () => {
        if (cart.length === 0) return;
        const next = [...held, { id: uuid(), at: new Date().toISOString(), cart, customerId, cartDiscount, rxData, total: totals.total }];
        setHeld(next);
        persist('held-carts', next);
        resetSale();
        notify(t('Bill held.'), 'ok');
    };

    const recallCart = (entry) => {
        setCart(entry.cart);
        setCustomerId(entry.customerId);
        setCartDiscount(entry.cartDiscount);
        if (entry.rxData) setRxData(entry.rxData);
        const next = held.filter((h) => h.id !== entry.id);
        setHeld(next);
        persist('held-carts', next);
        setPicker(null);
    };

    /* ---------------- initiate pay (with Rx / Controlled Drug gate) ---------------- */

    const initiatePayment = () => {
        if (!cart.length) return;
        if (cartNeedsRx) {
            const hasDoctor = Boolean(rxData.doctor_id || rxData.doctor_name_manual?.trim());
            const hasSlmc = Boolean(rxData.slmc_no?.trim());
            if (cartHasControlled && (!customerId || !hasDoctor || !hasSlmc)) {
                setRxModalOpen(true);
                return;
            }
            if (!hasDoctor && !customerId) {
                setRxModalOpen(true);
                return;
            }
        }
        setPaying(true);
    };

    /* ---------------- checkout ---------------- */

    const checkout = async (payments) => {
        const hasRxPayload = Boolean(rxData.doctor_id || rxData.doctor_name_manual || rxData.slmc_no || rxData.image_path || rxData.notes);
        const payload = {
            idempotency_key: uuid(),
            items: cart.map((line) => ({
                product_id: line.product_id,
                variant_id: line.variant_id,
                unit_id: line.unit_id,
                product_batch_id: line.product_batch_id ?? null,
                sold_unit_type: line.sold_unit_type ?? null,
                dosage_instruction_json: line.dosage_instruction_json ?? null,
                quantity: Number(line.quantity),
                price: line.price_overridden ? Number(line.price) : null,
                discount: Number(line.discount || 0),
                serials: line.serials?.length ? line.serials : null,
                note: line.note || null,
            })),
            payments,
            discount: Number(cartDiscount || 0),
            customer_id: customerId || null,
            prescription: hasRxPayload ? rxData : null,
            order_type: orderType,
            restaurant_table_id: table?.id ?? null,
            service_charge: serviceChargeOn,
            locale,
        };

        const finish = (sale) => {
            setReceipt(sale);
            setPrintMode('receipt');
            setPaying(false);
            refreshCatalog();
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

    /* ---------------- keyboard shortcuts (F2 Search, F4 Hold, F8 Pay, Esc Close) ---------------- */

    useEffect(() => {
        const onKey = (event) => {
            if (event.key === 'Escape') {
                setPicker(null);
                setPaying(false);
                setRxModalOpen(false);
                setDosageLineKey(null);
                setSubstituteModal(null);
                return;
            }
            if (picker || receipt || rxModalOpen || dosageLineKey || substituteModal) return;
            if (event.key === 'F2') {
                event.preventDefault();
                searchRef.current?.focus();
            } else if (event.key === 'F4') {
                event.preventDefault();
                holdCart();
            } else if (event.key === 'F8') {
                event.preventDefault();
                initiatePayment();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const triggerPrint = (mode) => {
        setPrintMode(mode);
        setTimeout(() => window.print(), 80);
    };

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
                            placeholder={
                                isPharmacy
                                    ? t('Search Brand, Generic name, Rack, or Scan Barcode — F2')
                                    : t('Scan barcode or search (EN / සිං / தமி) — F2')
                            }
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

                <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2.5 overflow-y-auto p-3 sm:grid-cols-3 xl:grid-cols-4">
                    {catalogState === 'loading' && <p className="col-span-full p-6 text-center text-sm text-ink-soft">{t('Loading catalog…')}</p>}
                    {catalogState !== 'loading' && visibleProducts.length === 0 && (
                        <p className="col-span-full p-6 text-center text-sm text-ink-soft">{t('No products match.')}</p>
                    )}
                    {visibleProducts.map((product) => {
                        const outOfStock = product.track_stock && product.stock <= 0;
                        return (
                            <div
                                key={product.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => selectProduct(product)}
                                onKeyDown={(e) => e.key === 'Enter' && selectProduct(product)}
                                className={`flex min-h-32 cursor-pointer flex-col justify-between rounded-xl border bg-surface p-3 text-left transition hover:border-brand-500 hover:shadow-sm ${
                                    outOfStock ? 'border-danger-600/35 bg-danger-50/20' : 'border-line'
                                }`}
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-1">
                                        <span className="line-clamp-2 text-sm font-semibold leading-snug" lang={locale}>
                                            {isPharmacy && product.brand_name ? `${product.brand_name} ${product.strength || ''}` : tr(product.name)}
                                        </span>
                                        {isPharmacy && (
                                            <Badge tone={product.drug_schedule === 'controlled' ? 'danger' : product.drug_schedule === 'rx' ? 'warn' : 'brand'}>
                                                {(product.drug_schedule || 'otc').toUpperCase()}
                                            </Badge>
                                        )}
                                    </div>
                                    {isPharmacy && product.generic_name && (
                                        <div className="mt-0.5 truncate text-[11px] font-medium text-ink-soft">
                                            {product.generic_name} {product.dosage_form ? `· ${product.dosage_form}` : ''}
                                        </div>
                                    )}
                                </div>

                                <div className="mt-2 space-y-1">
                                    <div className="flex items-end justify-between gap-1">
                                        <span className="tabular text-sm font-bold text-brand-700">
                                            {num(product.sell_price)}
                                            <span className="text-[11px] font-normal text-ink-soft">/{product.base_unit_name || product.base_unit}</span>
                                        </span>
                                        {product.rack_location && (
                                            <span className="rounded bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-ink-soft">
                                                {product.rack_location}
                                            </span>
                                        )}
                                    </div>

                                    {isPharmacy ? (
                                        <div className="flex items-center justify-between gap-1 text-[11px]">
                                            {product.has_expired_only ? (
                                                <span className="font-bold text-danger-600">{t('EXPIRED ONLY')}</span>
                                            ) : outOfStock ? (
                                                <span className="font-bold text-danger-600">{t('Out of stock')}</span>
                                            ) : (
                                                <span className="truncate text-ink-soft">{product.stock_formatted}</span>
                                            )}
                                            {product.next_batch?.expiry_date && !outOfStock && (
                                                <span className="shrink-0 text-[10px] text-ink-soft">{product.next_batch.expiry_date}</span>
                                            )}
                                        </div>
                                    ) : (
                                        product.track_stock && (
                                            <div className={`tabular text-[11px] ${outOfStock ? 'font-semibold text-danger-600' : 'text-ink-soft'}`}>
                                                {t('Stock')}: {num(product.stock, 2)}
                                            </div>
                                        )
                                    )}

                                    {isPharmacy && product.generic_name && (
                                        <button
                                            type="button"
                                            onClick={(e) => openSubstitutes(product, e)}
                                            className={`mt-1 w-full rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                                                outOfStock
                                                    ? 'border-saffron-500 bg-saffron-100 text-saffron-700 hover:bg-saffron-500 hover:text-ink'
                                                    : 'border-line bg-paper/70 text-ink-soft hover:border-brand-500 hover:text-brand-700'
                                            }`}
                                        >
                                            ⇄ {t('Substitutes')}
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* ---------------- right: cart ---------------- */}
            <section className="flex max-h-[60vh] w-full flex-col bg-surface lg:max-h-none lg:w-[460px]">
                <div className="flex items-center gap-2 border-b border-line p-3">
                    <div className="flex-1 font-semibold">
                        {isPharmacy ? t('Dispensing Cart') : t('Current sale')}
                        {cartNeedsRx && (
                            <button
                                type="button"
                                onClick={() => setRxModalOpen(true)}
                                className="ml-2 rounded-md bg-saffron-100 px-2 py-0.5 text-xs font-bold text-saffron-700 hover:bg-saffron-500/30"
                            >
                                {rxData.slmc_no || rxData.doctor_name_manual ? `Rx ✓ (${rxData.slmc_no || 'Doc'})` : '+ Rx Details'}
                            </button>
                        )}
                    </div>
                    <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="h-9 w-44 text-xs" aria-label={t('Patient')}>
                        <option value="">{isPharmacy ? t('Walk-in Patient') : t('Walk-in customer')}</option>
                        {catalog.customers.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name} {c.phone ? `(${c.phone})` : ''}
                            </option>
                        ))}
                    </Select>
                </div>

                {/* Patient Allergy Warning Banner */}
                {isPharmacy && customer?.allergies && (
                    <div className="flex items-center gap-2 border-b border-danger-600/20 bg-danger-50 px-3 py-2 text-xs font-semibold text-danger-600">
                        <span>⚠ {t('ALLERGY ALERT')}:</span>
                        <span className="truncate">{customer.allergies}</span>
                    </div>
                )}

                <ul className="flex-1 divide-y divide-line overflow-y-auto">
                    {cart.length === 0 && <li className="p-8 text-center text-sm text-ink-soft">{t('Scan or tap a medicine to start billing.')}</li>}
                    {lines.map((line) => {
                        const product = productsById.get(line.product_id);
                        const active = line.key === activeKey;
                        const batches = product?.product_batches ?? [];
                        const dosageSummary = formatDosageText(line.dosage_instruction_json, locale);

                        return (
                            <li key={line.key} className={`p-3 ${active ? 'bg-brand-50/50' : ''}`}>
                                <div className="flex items-start justify-between gap-2">
                                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setActiveKey(active ? null : line.key)}>
                                        <div className="flex items-center gap-1.5">
                                            <span className="truncate text-sm font-semibold" lang={locale}>
                                                {line.brand_name ? `${line.brand_name} ${line.strength || ''}` : tr(line.name)}
                                            </span>
                                            {line.drug_schedule === 'controlled' && <Badge tone="danger">CTRL</Badge>}
                                            {line.drug_schedule === 'rx' && <Badge tone="warn">Rx</Badge>}
                                        </div>
                                        <div className="tabular text-xs text-ink-soft">
                                            {num(line.quantity, 2)} {line.unit_name} × {num(line.price)}
                                            {Number(line.discount) > 0 && ` − ${num(line.discount)}`}
                                        </div>
                                        {dosageSummary && (
                                            <div className="mt-1 rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700" lang={locale}>
                                                {dosageSummary}
                                            </div>
                                        )}
                                    </button>
                                    <div className="flex items-center gap-2">
                                        <span className="tabular text-sm font-bold">{num(line.line_total)}</span>
                                        <button type="button" onClick={() => removeLine(line.key)} className="text-xs text-ink-soft hover:text-danger-600" aria-label="Remove">
                                            ✕
                                        </button>
                                    </div>
                                </div>

                                {/* Inline Pharmacy Unit, Batch (FEFO) & Dosage Controls */}
                                {isPharmacy && product?.type === 'batch' && (
                                    <div className="mt-2 grid grid-cols-12 items-center gap-1.5">
                                        <div className="col-span-3 flex items-center">
                                            <button
                                                type="button"
                                                className="h-7 w-6 rounded-l border border-line bg-paper text-sm font-bold"
                                                onClick={() => updateLine(line.key, { quantity: Math.max(1, Number(line.quantity) - 1) })}
                                            >
                                                −
                                            </button>
                                            <input
                                                type="number"
                                                min="1"
                                                value={line.quantity}
                                                onChange={(e) => updateLine(line.key, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                                                className="tabular h-7 w-full border-y border-line text-center text-xs font-semibold"
                                            />
                                            <button
                                                type="button"
                                                className="h-7 w-6 rounded-r border border-line bg-paper text-sm font-bold"
                                                onClick={() => updateLine(line.key, { quantity: Number(line.quantity) + 1 })}
                                            >
                                                +
                                            </button>
                                        </div>

                                        <select
                                            className="col-span-3 h-7 rounded border border-line bg-surface px-1.5 text-xs"
                                            value={line.sold_unit_type || 'unit'}
                                            onChange={(e) => {
                                                const nextUnit = e.target.value;
                                                const batch = batches.find((b) => b.id === line.product_batch_id) ?? batches.find((b) => !b.is_expired);
                                                const nextPrice = pharmacyUnitPrice(product, batch, nextUnit);
                                                updateLine(line.key, {
                                                    sold_unit_type: nextUnit,
                                                    unit_name: pharmacyUnitLabel(product, nextUnit),
                                                    price: nextPrice,
                                                    list_price: nextPrice,
                                                    price_overridden: false,
                                                });
                                            }}
                                        >
                                            {product.allow_loose_selling && <option value="unit">{product.base_unit_name || 'Tablet'}</option>}
                                            <option value="card">Card ({product.units_per_card})</option>
                                            <option value="box">Box ({product.cards_per_box}×{product.units_per_card})</option>
                                        </select>

                                        <select
                                            className="col-span-4 h-7 rounded border border-line bg-surface px-1.5 text-[11px]"
                                            value={line.product_batch_id ?? ''}
                                            onChange={(e) => {
                                                const b = batches.find((x) => String(x.id) === e.target.value);
                                                if (!b || b.is_expired) return;
                                                const nextPrice = pharmacyUnitPrice(product, b, line.sold_unit_type || 'unit');
                                                updateLine(line.key, {
                                                    product_batch_id: b.id,
                                                    price: nextPrice,
                                                    list_price: nextPrice,
                                                    price_overridden: false,
                                                });
                                            }}
                                        >
                                            {batches.map((b) => (
                                                <option key={b.id} value={b.id} disabled={b.is_expired}>
                                                    {b.batch_no} · {b.is_expired ? 'EXPIRED (BLOCKED)' : `Exp ${b.expiry_date} (${b.qty_in_base_units})`}
                                                </option>
                                            ))}
                                        </select>

                                        <button
                                            type="button"
                                            onClick={() => setDosageLineKey(line.key)}
                                            className={`col-span-2 h-7 rounded border text-[11px] font-semibold ${
                                                line.dosage_instruction_json
                                                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                                                    : 'border-line bg-paper text-ink-soft hover:border-brand-500'
                                            }`}
                                            title={t('Set Dosage Label')}
                                        >
                                            {t('Dose')}
                                        </button>
                                    </div>
                                )}

                                {active && (!isPharmacy || product?.type !== 'batch') && (
                                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                                        <Field label={t('Quantity')}>
                                            <Input type="number" min="1" value={line.quantity} onChange={(e) => updateLine(line.key, { quantity: Number(e.target.value) || 1 })} className="h-8" />
                                        </Field>
                                        <Field label={t('Line discount')}>
                                            <Input type="number" min="0" value={line.discount || ''} onChange={(e) => updateLine(line.key, { discount: e.target.value })} className="h-8" />
                                        </Field>
                                    </div>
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
                        {totals.vat > 0 && <TotalRow label={`${t('VAT')} ${tenant.prices_include_tax ? `(${t('incl.')})` : ''}`} value={totals.vat} muted />}
                        {totals.sscl > 0 && <TotalRow label={`SSCL ${tenant.prices_include_tax ? `(${t('incl.')})` : ''}`} value={totals.sscl} muted />}
                    </dl>
                    <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2">
                        <span className="font-semibold">{t('Total')}</span>
                        <span className="tabular text-2xl font-bold">{money(totals.total, tenant.currency)}</span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                        <Button variant="secondary" size="sm" onClick={holdCart} disabled={!cart.length} title="F4">
                            {t('Hold')} (F4)
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => setPicker({ type: 'held' })}>
                            {t('Recall')} {held.length > 0 && <Badge tone="warn">{held.length}</Badge>}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={resetSale} disabled={!cart.length}>
                            {t('Clear')}
                        </Button>
                    </div>

                    <Button variant="accent" size="lg" className="mt-2 w-full text-lg" disabled={!cart.length} onClick={initiatePayment} title="F8">
                        {t('Pay')} (F8) · {money(totals.total, tenant.currency)}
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

            {/* Held Bills Modal */}
            {picker?.type === 'held' && (
                <Modal open title={t('Held Bills')} onClose={() => setPicker(null)}>
                    {held.length === 0 && <p className="text-sm text-ink-soft">{t('No held bills.')}</p>}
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

            {/* Generic Substitute Finder Modal */}
            {substituteModal && (
                <Modal open wide title={`${t('Generic Substitutes')} — ${substituteModal.product.generic_name} ${substituteModal.product.strength || ''}`} onClose={() => setSubstituteModal(null)}>
                    {substituteModal.loading ? (
                        <p className="py-6 text-center text-sm text-ink-soft">{t('Searching in-stock generic equivalents...')}</p>
                    ) : substituteModal.items.length === 0 ? (
                        <p className="py-6 text-center text-sm text-ink-soft">{t('No in-stock alternative brands found with the exact same generic name and strength.')}</p>
                    ) : (
                        <ul className="divide-y divide-line">
                            {substituteModal.items.map((sub) => (
                                <li key={sub.id} className="flex items-center justify-between gap-3 py-3">
                                    <div>
                                        <div className="font-semibold">
                                            {sub.brand_name} {sub.strength}
                                        </div>
                                        <div className="text-xs text-ink-soft">
                                            {sub.generic_name} · {sub.stock_formatted} · {t('Exp')}: {sub.nearest_batch?.expiry_date} {sub.rack_location ? `· Rack ${sub.rack_location}` : ''}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="tabular text-sm font-bold text-brand-700">{money(sub.mrp_per_unit, tenant.currency)}</span>
                                        <Button
                                            size="sm"
                                            onClick={() => {
                                                const fullProduct = productsById.get(sub.id);
                                                if (fullProduct) addLine(fullProduct);
                                                setSubstituteModal(null);
                                            }}
                                        >
                                            {t('Use Brand')}
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </Modal>
            )}

            {/* Dosage Instruction Builder Modal */}
            {dosageLineKey && (
                <DosageModal
                    line={cart.find((l) => l.key === dosageLineKey)}
                    locale={locale}
                    t={t}
                    onSave={(dosage) => {
                        updateLine(dosageLineKey, { dosage_instruction_json: dosage });
                        setDosageLineKey(null);
                    }}
                    onClose={() => setDosageLineKey(null)}
                />
            )}

            {/* Rx / Controlled Drug Gate Modal */}
            {rxModalOpen && (
                <RxGateModal
                    isControlled={cartHasControlled}
                    customers={catalog.customers}
                    doctors={catalog.doctors ?? []}
                    customerId={customerId}
                    setCustomerId={setCustomerId}
                    rxData={rxData}
                    setRxData={setRxData}
                    t={t}
                    onContinue={() => {
                        setRxModalOpen(false);
                        setPaying(true);
                    }}
                    onClose={() => setRxModalOpen(false)}
                />
            )}

            {paying && (
                <PaymentModal
                    total={totals.total}
                    customer={customer}
                    currency={tenant.currency}
                    t={t}
                    creditEnabled={has('credit_ledger')}
                    onPay={checkout}
                    onClose={() => setPaying(false)}
                />
            )}

            {/* Receipt & Trilingual Dosage Label Print Modal */}
            {receipt && (
                <Modal open wide title={`${t('Sale complete')} · ${receipt.invoice_no}`} onClose={() => (setReceipt(null), focusSearch())}>
                    {Number(receipt.change) > 0 && (
                        <div className="mb-4 rounded-xl bg-brand-50 p-3 text-center">
                            <div className="text-xs text-brand-700">{t('Change')}</div>
                            <div className="tabular text-3xl font-bold text-brand-700">{money(receipt.change, tenant.currency)}</div>
                        </div>
                    )}

                    {isPharmacy && (
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex rounded-lg border border-line bg-paper p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setPrintMode('receipt')}
                                    className={`rounded-md px-3 py-1 text-xs font-semibold ${printMode === 'receipt' ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft'}`}
                                >
                                    {t('Thermal Receipt')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPrintMode('labels')}
                                    className={`rounded-md px-3 py-1 text-xs font-semibold ${printMode === 'labels' ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft'}`}
                                >
                                    {t('Dosage Labels (50×30mm)')}
                                </button>
                            </div>

                            {printMode === 'labels' && (
                                <div className="inline-flex gap-1">
                                    {[
                                        ['en', 'EN'],
                                        ['si', 'සිංහල'],
                                        ['ta', 'தமிழ்'],
                                    ].map(([code, lbl]) => (
                                        <button
                                            key={code}
                                            type="button"
                                            onClick={() => setLabelLocale(code)}
                                            className={`rounded-md px-2 py-1 text-xs font-semibold ${labelLocale === code ? 'bg-brand-600 text-white' : 'bg-paper text-ink-soft'}`}
                                        >
                                            {lbl}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="max-h-[48vh] overflow-y-auto rounded-lg border border-line bg-paper p-4">
                        {printMode === 'labels' ? (
                            <div className="print-area">
                                <DosageLabels sale={receipt} locale={labelLocale} />
                            </div>
                        ) : (
                            <div className="origin-top scale-[0.75]" style={{ marginBottom: '-25%' }}>
                                <Receipt sale={receipt} tenant={tenant} dictionary={translations} locale={locale} />
                            </div>
                        )}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                        <Button variant="secondary" className="flex-1" onClick={() => triggerPrint('receipt')}>
                            {t('Print Receipt')}
                        </Button>
                        {isPharmacy && (
                            <Button variant="accent" className="flex-1" onClick={() => triggerPrint('labels')}>
                                {t('Print Dosage Labels')}
                            </Button>
                        )}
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

function DosageModal({ line, locale, t, onSave, onClose }) {
    const init = line?.dosage_instruction_json ?? { morning: 1, noon: 0, night: 1, meal_timing: 'after_meal', duration_days: 5, note: '' };
    const [dosage, setDosage] = useState(init);

    return (
        <Modal open title={`${t('Dosage Instruction')} — ${line?.brand_name || ''}`} onClose={onClose}>
            <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                    {DOSAGE_PRESETS.map((p) => (
                        <button
                            key={p.label}
                            type="button"
                            onClick={() => setDosage({ ...dosage, morning: p.morning, noon: p.noon, night: p.night, meal_timing: p.meal_timing, duration_days: p.duration_days })}
                            className="rounded-md border border-line bg-paper px-2 py-1 text-xs font-semibold text-ink-soft hover:border-brand-500 hover:text-brand-700"
                        >
                            {p.label}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                    <Field label={t('Morning')}>
                        <Input type="number" min="0" step="0.5" value={dosage.morning} onChange={(e) => setDosage({ ...dosage, morning: Number(e.target.value) })} />
                    </Field>
                    <Field label={t('Noon')}>
                        <Input type="number" min="0" step="0.5" value={dosage.noon} onChange={(e) => setDosage({ ...dosage, noon: Number(e.target.value) })} />
                    </Field>
                    <Field label={t('Night')}>
                        <Input type="number" min="0" step="0.5" value={dosage.night} onChange={(e) => setDosage({ ...dosage, night: Number(e.target.value) })} />
                    </Field>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <Field label={t('Meal Timing')}>
                        <Select value={dosage.meal_timing} onChange={(e) => setDosage({ ...dosage, meal_timing: e.target.value })}>
                            <option value="after_meal">{t('After Meal')}</option>
                            <option value="before_meal">{t('Before Meal')}</option>
                            <option value="with_meal">{t('With Meal')}</option>
                            <option value="bedtime">{t('At Bedtime')}</option>
                        </Select>
                    </Field>
                    <Field label={t('Duration (Days)')}>
                        <Input type="number" min="1" value={dosage.duration_days} onChange={(e) => setDosage({ ...dosage, duration_days: Number(e.target.value) })} />
                    </Field>
                </div>

                <Field label={t('Extra Note')}>
                    <Input placeholder="e.g. Complete full course" value={dosage.note ?? ''} onChange={(e) => setDosage({ ...dosage, note: e.target.value })} />
                </Field>

                <div className="rounded-lg bg-brand-50 p-2.5 text-xs font-semibold text-brand-700" lang={locale}>
                    {t('Preview')}: {formatDosageText(dosage, locale)}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
                    <Button onClick={() => onSave(dosage)}>{t('Save Dosage')}</Button>
                </div>
            </div>
        </Modal>
    );
}

function RxGateModal({ isControlled, customers, doctors, customerId, setCustomerId, rxData, setRxData, t, onContinue, onClose }) {
    const [uploading, setUploading] = useState(false);

    const onDoctorChange = (id) => {
        const doc = doctors.find((d) => String(d.id) === String(id));
        setRxData((prev) => ({
            ...prev,
            doctor_id: id,
            doctor_name_manual: doc ? doc.name : prev.doctor_name_manual,
            slmc_no: doc ? doc.slmc_reg_no : prev.slmc_no,
        }));
    };

    const handleFileUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append('image', file);
            const res = await fetch('/pos/prescriptions/upload', {
                method: 'POST',
                body: fd,
                headers: { 'X-XSRF-TOKEN': decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? '') },
            });
            if (res.ok) {
                const json = await res.json();
                setRxData((prev) => ({ ...prev, image_path: json.image_path }));
            }
        } finally {
            setUploading(false);
        }
    };

    const canProceed = isControlled
        ? Boolean(customerId && (rxData.doctor_id || rxData.doctor_name_manual?.trim()) && rxData.slmc_no?.trim())
        : true;

    return (
        <Modal open title={isControlled ? t('Controlled Drug (Schedule II-B) Verification') : t('Prescription (Rx) Details')} onClose={onClose}>
            <div className="space-y-3">
                {isControlled && (
                    <div className="rounded-lg bg-danger-50 p-2.5 text-xs font-semibold text-danger-600">
                        {t('NMRA Compliance: Patient, Prescribing Doctor, and SLMC Registration No. are mandatory for Controlled Drugs.')}
                    </div>
                )}

                <Field label={t('Patient')}>
                    <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                        <option value="">{t('Select Patient')}</option>
                        {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name} {c.phone ? `(${c.phone})` : ''}
                            </option>
                        ))}
                    </Select>
                </Field>

                <Field label={t('Registered Doctor')}>
                    <Select value={rxData.doctor_id} onChange={(e) => onDoctorChange(e.target.value)}>
                        <option value="">{t('Enter manually below')}</option>
                        {doctors.map((d) => (
                            <option key={d.id} value={d.id}>
                                {d.name} ({d.slmc_reg_no})
                            </option>
                        ))}
                    </Select>
                </Field>

                <div className="grid grid-cols-2 gap-2">
                    <Field label={t('Doctor Name')}>
                        <Input value={rxData.doctor_name_manual} onChange={(e) => setRxData({ ...rxData, doctor_name_manual: e.target.value })} />
                    </Field>
                    <Field label={t('SLMC No')}>
                        <Input placeholder="SLMC-24810" value={rxData.slmc_no} onChange={(e) => setRxData({ ...rxData, slmc_no: e.target.value })} />
                    </Field>
                </div>

                <Field label={t('Upload Prescription Image (Optional)')}>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="w-full text-xs text-ink-soft" />
                    {uploading && <span className="text-xs text-ink-soft">{t('Uploading...')}</span>}
                    {rxData.image_path && <span className="text-xs font-semibold text-brand-700">{t('Rx image attached ✓')}</span>}
                </Field>

                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
                    <Button disabled={!canProceed || uploading} onClick={onContinue}>
                        {t('Continue to Payment')} →
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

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
