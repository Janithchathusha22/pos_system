import { Head, Link, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DosageLabels, { formatDosageText } from '../../Components/DosageLabels';
import PrintPortal from '../../Components/PrintPortal';
import Receipt from '../../Components/Receipt';
import WarrantyCertificate from '../../Components/WarrantyCertificate';
import { Badge, Button, Field, Input, Modal, Select } from '../../Components/ui';
import AppLayout from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';
import { loadCatalog, pendingCount, queueSale, syncPendingSales } from '../../lib/offline';
import { getIndustryTheme } from '../../lib/industryTheme';
import { getPosShortcuts } from '../../lib/posShortcuts';
import { api, firstError, money, num, parseWeighedBarcode, round2, uuid } from '../../lib/util';
import { buildSaleWhatsAppUrl } from '../../lib/whatsapp';

const PAYMENT_METHODS = ['cash', 'card', 'qr', 'bank', 'cheque', 'credit'];

const DOSAGE_PRESETS = [
    { label: '1-1-1 After Meal · 5d', morning: 1, noon: 1, night: 1, meal_timing: 'after_meal', duration_days: 5 },
    { label: '1-0-1 After Meal · 5d', morning: 1, noon: 0, night: 1, meal_timing: 'after_meal', duration_days: 5 },
    { label: '1-0-0 Before Meal · 14d', morning: 1, noon: 0, night: 0, meal_timing: 'before_meal', duration_days: 14 },
    { label: '0-0-1 Bedtime · 7d', morning: 0, noon: 0, night: 1, meal_timing: 'bedtime', duration_days: 7 },
];

const ALLERGY_CLASS_MAP = {
    penicillin: ['amoxicillin', 'amoxil', 'augmentin', 'co-amoxiclav', 'ampicillin', 'cloxacillin', 'flucloxacillin', 'penicillin'],
    nsaid: ['ibuprofen', 'diclofenac', 'naproxen', 'mefenamic', 'celecoxib', 'meloxicam', 'aspirin'],
    ibuprofen: ['ibuprofen', 'brufen', 'diclofenac', 'naproxen'],
    aspirin: ['aspirin', 'ecosprin', 'disprin'],
    sulfa: ['sulfamethoxazole', 'cotrimoxazole', 'bactrim', 'sulfasalazine'],
};

function detectAllergyConflict(patient, product) {
    if (!patient?.allergies || !product) return null;
    const rawAllergies = patient.allergies.toLowerCase();
    const drugTokens = [product.generic_name, product.brand_name, ...(Object.values(product.name ?? {}))]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    for (const [allergyKey, relatedDrugs] of Object.entries(ALLERGY_CLASS_MAP)) {
        if (rawAllergies.includes(allergyKey)) {
            const hit = relatedDrugs.find((d) => drugTokens.includes(d));
            if (hit) {
                return `${patient.name} has a recorded allergy (${patient.allergies}) which conflicts with ${product.brand_name || product.generic_name} (${hit}).`;
            }
        }
    }

    const parts = rawAllergies.split(/[,;/]+/).map((s) => s.trim()).filter((s) => s.length >= 4);
    const directHit = parts.find((part) => drugTokens.includes(part));
    if (directHit) {
        return `${patient.name} has a recorded allergy to "${directHit}".`;
    }

    return null;
}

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
    const safeTenant = tenant ?? { service_charge_rate: 0, vat_rate: 0, sscl_rate: 0, prices_include_tax: true };
    const subtotal = round2(lines.reduce((sum, line) => sum + line.line_total, 0));
    const discount = Math.min(Math.max(Number(cartDiscount) || 0, 0), subtotal);
    const net = subtotal - discount;
    const taxableShare = subtotal > 0 ? lines.reduce((sum, l) => sum + (l.is_taxable ? l.line_total : 0), 0) / subtotal : 0;
    const taxableNet = net * taxableShare;
    const serviceCharge = applyServiceCharge ? round2((net * Number(safeTenant.service_charge_rate || 0)) / 100) : 0;
    const vatRate = Number(safeTenant.vat_rate || 0) / 100;
    const ssclRate = Number(safeTenant.sscl_rate || 0) / 100;
    let vat;
    let sscl;
    let total;
    if (safeTenant.prices_include_tax) {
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

export default function Terminal({ shift, table, quote = null, repair = null, rental = null, gymMember = null, clinicAppointment = null, salonAppointment = null, serviceProductId = null }) {
    const { t, tr, locale } = useT();
    const { tenant, branch, auth, translations } = usePage().props;
    const features = tenant?.features ?? [];
    const has = (feature) => features.includes(feature);
    const isPharmacy = has('pharmacy');
    const isComputer = has('computer');
    const hasWholesale = has('wholesale_price');
    const showWarranty = isComputer || has('serials');
    const theme = getIndustryTheme(tenant?.industry);
    const isManager = Boolean(auth?.user?.is_manager);
    const currency = tenant?.currency ?? 'LKR';
    const catalogKey = `${tenant?.id ?? 0}:${branch?.id ?? 0}`;
    const heldCartsKey = `held-carts:${catalogKey}`;

    const [catalog, setCatalog] = useState({ products: [], categories: [], customers: [], doctors: [], sales_reps: [] });
    const [salesRepId, setSalesRepId] = useState(() => auth?.user?.id ?? '');
    const [catalogState, setCatalogState] = useState('loading');
    const [viewMode, setViewMode] = useState(() => storage('pos-view-mode', 'grid'));
    const [priceTier, setPriceTier] = useState('retail'); // 'retail' | 'wholesale'
    const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
    const [pending, setPending] = useState(0);
    const [search, setSearch] = useState('');
    const [qtyMultiplier, setQtyMultiplier] = useState(1);
    const [category, setCategory] = useState(null);
    const [cart, setCart] = useState(() => (table?.open_order?.items ?? []).map((item) => ({ ...item, key: item.key ?? uuid() })));
    const [activeKey, setActiveKey] = useState(null);
    const [linkedQuote, setLinkedQuote] = useState(quote);
    const [linkedRepair, setLinkedRepair] = useState(repair);
    const [linkedRental, setLinkedRental] = useState(rental);
    const [linkedGymMember, setLinkedGymMember] = useState(gymMember);
    const [linkedClinicAppt, setLinkedClinicAppt] = useState(clinicAppointment);
    const [linkedSalonAppt, setLinkedSalonAppt] = useState(salonAppointment);
    const [customerId, setCustomerId] = useState('');
    const [cartDiscount, setCartDiscount] = useState(0);
    const [discountPin, setDiscountPin] = useState('');
    const [pinModalOpen, setPinModalOpen] = useState(false);
    const [allergyWarning, setAllergyWarning] = useState(null);
    const [orderType, setOrderType] = useState(table ? 'dine_in' : has('kitchen') ? 'takeaway' : 'retail');
    const [serviceChargeOn, setServiceChargeOn] = useState(true);
    const [held, setHeld] = useState(() => storage(heldCartsKey, []));
    const [picker, setPicker] = useState(null);
    const [paying, setPaying] = useState(false);
    const [rxModalOpen, setRxModalOpen] = useState(false);
    const [rxData, setRxData] = useState({ doctor_id: '', doctor_name_manual: '', slmc_no: '', image_path: '', notes: '' });
    const [dosageLineKey, setDosageLineKey] = useState(null);
    const [substituteModal, setSubstituteModal] = useState(null);
    const [shortcutModalOpen, setShortcutModalOpen] = useState(false);
    const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
    const [customerModalOpen, setCustomerModalOpen] = useState(false);
    const [customerSearch, setCustomerSearch] = useState('');
    const [quickCust, setQuickCust] = useState({ name: '', phone: '', credit_limit: '' });
    const [quickCustBusy, setQuickCustBusy] = useState(false);
    const [screenLocked, setScreenLocked] = useState(false);
    const [lockPin, setLockPin] = useState('');
    const [lockError, setLockError] = useState('');
    const [lockBusy, setLockBusy] = useState(false);
    const [receipt, setReceipt] = useState(null);
    const [waPhone, setWaPhone] = useState('');
    const [printMode, setPrintMode] = useState('receipt');
    const [receiptLayout, setReceiptLayout] = useState(() => tenant?.invoice_settings?.layout || (Number(tenant?.receipt_width) === 58 ? 'thermal_58' : 'thermal_80'));
    const [labelLocale, setLabelLocale] = useState(locale);
    const [message, setMessage] = useState(null);
    const [quickName, setQuickName] = useState('');
    const [quickQty, setQuickQty] = useState('1');
    const [quickPrice, setQuickPrice] = useState('');
    const [quickOpen, setQuickOpen] = useState(false);
    const [quickHighlight, setQuickHighlight] = useState(0);
    const [subtotalEditing, setSubtotalEditing] = useState(false);
    const [subtotalDraft, setSubtotalDraft] = useState('');
    const [totalEditing, setTotalEditing] = useState(false);
    const [totalDraft, setTotalDraft] = useState('');
    const searchRef = useRef(null);
    const billDiscountRef = useRef(null);
    const quickNameRef = useRef(null);
    const quickQtyRef = useRef(null);
    const quickPriceRef = useRef(null);
    const subtotalInputRef = useRef(null);
    const totalInputRef = useRef(null);

    const focusSearch = useCallback(() => setTimeout(() => searchRef.current?.focus(), 0), []);
    const focusQuickEntry = useCallback(() => setTimeout(() => {
        quickNameRef.current?.focus();
        quickNameRef.current?.select();
    }, 0), []);
    const notify = useCallback((text, tone = 'error') => {
        setMessage({ text, tone });
        setTimeout(() => setMessage(null), 4000);
    }, []);

    const toggleViewMode = (mode) => {
        setViewMode(mode);
        persist('pos-view-mode', mode);
    };

    const refreshCatalog = useCallback(async () => {
        if (!tenant?.id) return;
        try {
            const data = await loadCatalog(catalogKey);
            setCatalog({ doctors: [], ...data });
            setCatalogState(data.fromCache ? 'cached' : 'live');
        } catch {
            setCatalogState('error');
        }
    }, [catalogKey, tenant?.id]);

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

    const runSyncRef = useRef(runSync);
    runSyncRef.current = runSync;

    useEffect(() => {
        refreshCatalog();
        pendingCount().then(setPending);
        const goOnline = () => {
            setOnline(true);
            runSyncRef.current().then(refreshCatalog);
        };
        const goOffline = () => setOnline(false);
        window.addEventListener('online', goOnline);
        window.addEventListener('offline', goOffline);
        const heartbeat = setInterval(() => navigator.onLine && pendingCount().then((count) => count > 0 && runSyncRef.current()), 30000);
        return () => {
            window.removeEventListener('online', goOnline);
            window.removeEventListener('offline', goOffline);
            clearInterval(heartbeat);
        };
    }, [refreshCatalog]);

    useEffect(() => {
        focusSearch();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const productsById = useMemo(() => new Map(catalog.products.map((p) => [p.id, p])), [catalog.products]);

    /* ---------------- 1-click load of PC Quote / Repair Job into cart ---------------- */
    const importedRef = useRef(false);
    useEffect(() => {
        if (importedRef.current || (!quote && !repair && !rental && !gymMember && !clinicAppointment && !salonAppointment)) return;
        const needsCatalog = Boolean(quote);
        if (needsCatalog && catalog.products.length === 0) return;
        importedRef.current = true;
        const byId = new Map(catalog.products.map((p) => [p.id, p]));
        const serviceProduct = serviceProductId ? byId.get(serviceProductId) : null;
        const serviceLine = (label, price) => ({
            key: uuid(),
            product_id: serviceProduct?.id ?? null,
            custom_name: serviceProduct ? null : label,
            variant_id: null,
            unit_id: null,
            product_batch_id: null,
            sold_unit_type: null,
            name: { en: label, si: label, ta: label },
            unit_name: serviceProduct?.base_unit ?? 'pcs',
            list_price: round2(price),
            price: round2(price),
            price_overridden: true,
            quantity: 1,
            discount: 0,
            serials: [],
            dosage_instruction_json: null,
            note: label,
            is_taxable: serviceProduct?.is_taxable ?? true,
            send_to_kitchen: false,
            kot_sent: 0,
        });

        const next = [];
        if (quote) {
            const usedSerials = new Set();
            for (const item of quote.items ?? []) {
                const product = byId.get(item.product_id);
                if (!product) continue;
                const qty = Math.max(1, Number(item.quantity || 1));
                let serials = [];
                if (product.type === 'serial') {
                    serials = (product.serials ?? []).filter((s) => !usedSerials.has(s)).slice(0, qty);
                    serials.forEach((s) => usedSerials.add(s));
                }
                const line = lineFrom(product, { quantity: product.type === 'serial' ? serials.length || qty : qty, serials });
                if (Number(item.unit_price) !== Number(product.sell_price)) {
                    line.price = Number(item.unit_price);
                    line.price_overridden = true;
                }
                next.push(line);
            }
            if (Number(quote.assembly_fee) > 0) {
                const fee = serviceLine(`PC Assembly & Testing (${quote.quote_no})`, Number(quote.assembly_fee));
                if (fee) next.push(fee);
            }
            setCartDiscount(Number(quote.discount || 0));
            if (quote.customer_id) setCustomerId(String(quote.customer_id));
            notify(t('Quotation :no loaded into cart.', { no: quote.quote_no }), 'ok');
        }
        if (repair) {
            const due = Math.max(0, Number(repair.final_cost || repair.estimated_cost || 0) - Number(repair.advance_paid || 0));
            const line = serviceLine(`Repair ${repair.job_no} · ${repair.device_brand_model}`, due);
            if (line) next.push(line);
            else notify(t('Add a "service" type product to bill repair labour.'));
            if (repair.customer_id) setCustomerId(String(repair.customer_id));
            if (line) notify(t('Repair job :no loaded (advance deducted).', { no: repair.job_no }), 'ok');
        }
        if (rental) {
            const due = Math.max(0, Number(rental.total_amount || 0) - Number(rental.advance_paid || 0));
            const line = serviceLine(`Rental ${rental.rental_no} · ${rental.vehicle_label} (${rental.rental_days}d)`, due);
            if (line) next.push(line);
            else notify(t('Add a "service" type product to bill vehicle rentals.'));
            if (rental.customer_id) setCustomerId(String(rental.customer_id));
            if (line) notify(t('Vehicle rental :no loaded (advance deducted).', { no: rental.rental_no }), 'ok');
        }
        if (gymMember) {
            const line = serviceLine(
                `Gym Renewal ${gymMember.member_code} · ${gymMember.full_name} (${gymMember.plan_name})`,
                Number(gymMember.plan_fee || 0),
            );
            if (line) next.push(line);
            if (gymMember.customer_id) setCustomerId(String(gymMember.customer_id));
            notify(t('Gym membership renewal loaded for :code.', { code: gymMember.member_code }), 'ok');
        }
        if (clinicAppointment) {
            const label = `Channeling #${clinicAppointment.token_no} (${clinicAppointment.appointment_no}) · ${clinicAppointment.doctor_name || 'Doctor'}`;
            next.push(serviceLine(label, Number(clinicAppointment.total_fee || 0)));
            if (clinicAppointment.customer_id) setCustomerId(String(clinicAppointment.customer_id));
            notify(t('Channeling Token #:token loaded for billing.', { token: clinicAppointment.token_no }), 'ok');
        }
        if (salonAppointment) {
            const label = `${salonAppointment.service_name} (${salonAppointment.booking_no}${salonAppointment.stylist_name ? ` · ${salonAppointment.stylist_name}` : ''})`;
            next.push(serviceLine(label, Number(salonAppointment.price || 0)));
            if (salonAppointment.customer_id) setCustomerId(String(salonAppointment.customer_id));
            notify(t('Salon appointment :no loaded for billing.', { no: salonAppointment.booking_no }), 'ok');
        }
        if (next.length) setCart((current) => [...current, ...next]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [catalog.products, quote, repair, rental, gymMember, clinicAppointment, salonAppointment, serviceProductId]);
    const customer = useMemo(() => catalog.customers.find((c) => String(c.id) === String(customerId)), [catalog.customers, customerId]);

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

    const quickMatches = useMemo(() => {
        const term = quickName.trim().toLowerCase();
        if (!term) return [];
        return catalog.products
            .filter((p) => {
                const haystack = [
                    ...Object.values(p.name ?? {}),
                    p.brand_name,
                    p.generic_name,
                    p.strength,
                    p.sku,
                    p.barcode,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                return haystack.includes(term);
            })
            .slice(0, 6);
    }, [catalog.products, quickName]);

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

        const useWholesale = hasWholesale && priceTier === 'wholesale' && !unit && !variant && Number(product.wholesale_price) > 0;
        const resolvedPrice = useWholesale
            ? Number(product.wholesale_price)
            : (unit?.sell_price ?? variant?.sell_price ?? product.sell_price);

        return {
            key: uuid(),
            product_id: product.id,
            variant_id: variant?.id ?? null,
            unit_id: unit?.id ?? null,
            product_batch_id: null,
            sold_unit_type: null,
            name: variant ? Object.fromEntries(Object.entries(product.name).map(([k, v]) => [k, v ? `${v} (${variant.label})` : v])) : product.name,
            unit_name: unit?.name ?? product.base_unit,
            list_price: resolvedPrice,
            price: resolvedPrice,
            price_overridden: useWholesale,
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

        if (isPharmacy && !options.ignoreAllergy) {
            const conflict = detectAllergyConflict(customer, product);
            if (conflict) {
                setAllergyWarning({ product, options, reason: conflict });
                return;
            }
        }

        const useMult = product.type !== 'serial' && product.type !== 'weighed' && qtyMultiplier > 1 ? qtyMultiplier : 1;
        const effectiveQty = round2((options.quantity ?? 1) * useMult);
        if (useMult > 1) setQtyMultiplier(1);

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
                        ? { ...line, quantity: round2(line.quantity + effectiveQty), serials: [...(line.serials ?? []), ...(options.serials ?? [])] }
                        : line,
                );
            }
            const line = lineFrom(product, { ...options, quantity: effectiveQty });
            setActiveKey(line.key);
            return [...current, line];
        });
        if (options.returnFocus === 'quick') focusQuickEntry();
        else focusSearch();
    };

    const selectProduct = (product, unit = null, extraOptions = {}) => {
        if (product.type === 'variant' && product.variants?.length > 0) return setPicker({ type: 'variant', product });
        if (product.type === 'serial') return setPicker({ type: 'serial', product });
        if (product.type === 'weighed') return setPicker({ type: 'weight', product });
        addLine(product, { unit, ...extraOptions });
    };

    const resetQuickEntry = () => {
        setQuickName('');
        setQuickQty('1');
        setQuickPrice('');
        setQuickOpen(false);
        setQuickHighlight(0);
        focusQuickEntry();
    };

    const pickQuickProduct = (product) => {
        const qty = Math.max(0.001, Number(quickQty) || 1);
        selectProduct(product, null, { quantity: qty, returnFocus: 'quick' });
        resetQuickEntry();
    };

    const addCustomOrMatchedLine = (e) => {
        e?.preventDefault();
        const label = quickName.trim();
        if (!label) {
            focusQuickEntry();
            return;
        }

        if (quickPrice === '' && quickOpen && quickMatches.length > 0) {
            const chosen = quickMatches[Math.min(quickHighlight, quickMatches.length - 1)];
            if (chosen) {
                pickQuickProduct(chosen);
                return;
            }
        }

        if (quickPrice === '') {
            quickPriceRef.current?.focus();
            quickPriceRef.current?.select();
            return;
        }

        const qty = Math.max(0.001, Number(quickQty) || 1);
        const unitPrice = Math.max(0, Number(quickPrice) || 0);
        const line = {
            key: uuid(),
            product_id: null,
            custom_name: label,
            variant_id: null,
            unit_id: null,
            product_batch_id: null,
            sold_unit_type: null,
            name: { en: label, si: label, ta: label },
            unit_name: 'pcs',
            list_price: unitPrice,
            price: unitPrice,
            price_overridden: true,
            quantity: qty,
            discount: 0,
            serials: [],
            dosage_instruction_json: null,
            note: '',
            is_taxable: true,
            send_to_kitchen: false,
            kot_sent: 0,
        };
        setCart((current) => [...current, line]);
        setActiveKey(line.key);
        resetQuickEntry();
    };

    const upsertExpressCounterLine = (rawValue) => {
        const isExpressQuickCart = cart.length === 0 || (cart.length === 1 && cart[0].is_quick_total);
        if (!isExpressQuickCart) return;

        const val = round2(Math.max(0, Number(rawValue) || 0));
        if (val <= 0) {
            if (cart.length === 1 && cart[0].is_quick_total) setCart([]);
            return;
        }

        const existing = cart[0];
        const label = t('Counter Sale');
        const expressLine = {
            key: existing?.key ?? uuid(),
            product_id: null,
            custom_name: label,
            is_quick_total: true,
            variant_id: null,
            unit_id: null,
            product_batch_id: null,
            sold_unit_type: null,
            name: { en: label, si: label, ta: label },
            unit_name: 'pcs',
            list_price: val,
            price: val,
            price_overridden: true,
            quantity: 1,
            discount: 0,
            serials: [],
            dosage_instruction_json: null,
            note: '',
            is_taxable: true,
            send_to_kitchen: false,
            kot_sent: 0,
        };
        setCart([expressLine]);
        setActiveKey(expressLine.key);
    };

    const commitTargetAmount = (target) => {
        if (target <= totals.subtotal) {
            setCartDiscount(round2(totals.subtotal - target));
            setDiscountPin('');
            return;
        }
        setCartDiscount(0);
        setDiscountPin('');
        const extra = round2(target - totals.subtotal);
        if (extra > 0) {
            const label = t('Adjustment / Extra');
            const adjLine = {
                key: uuid(),
                product_id: null,
                custom_name: label,
                variant_id: null,
                unit_id: null,
                product_batch_id: null,
                sold_unit_type: null,
                name: { en: label, si: label, ta: label },
                unit_name: 'pcs',
                list_price: extra,
                price: extra,
                price_overridden: true,
                quantity: 1,
                discount: 0,
                serials: [],
                dosage_instruction_json: null,
                note: '',
                is_taxable: true,
                send_to_kitchen: false,
                kot_sent: 0,
            };
            setCart((current) => [...current, adjLine]);
            setActiveKey(adjLine.key);
        }
    };

    const handleSubtotalFocus = () => {
        setSubtotalEditing(true);
        setSubtotalDraft(totals.subtotal > 0 ? String(totals.subtotal) : '');
        setTimeout(() => subtotalInputRef.current?.select(), 0);
    };

    const handleSubtotalChange = (rawValue) => {
        setSubtotalDraft(rawValue);
        upsertExpressCounterLine(rawValue);
    };

    const commitSubtotalEdit = () => {
        const wasEditing = subtotalEditing;
        setSubtotalEditing(false);
        if (!wasEditing) return;

        const isRealCart = cart.length > 0 && !(cart.length === 1 && cart[0].is_quick_total);
        if (!isRealCart || subtotalDraft.trim() === '') return;

        const target = round2(Math.max(0, Number(subtotalDraft) || 0));
        if (target !== totals.subtotal) commitTargetAmount(target);
    };

    const handleTotalFocus = () => {
        setTotalEditing(true);
        setTotalDraft(totals.total > 0 ? String(totals.total) : '');
        setTimeout(() => totalInputRef.current?.select(), 0);
    };

    const handleTotalChange = (rawValue) => {
        setTotalDraft(rawValue);
        upsertExpressCounterLine(rawValue);
    };

    const commitTotalEdit = () => {
        const wasEditing = totalEditing;
        setTotalEditing(false);
        if (!wasEditing) return;

        const isRealCart = cart.length > 0 && !(cart.length === 1 && cart[0].is_quick_total);
        if (!isRealCart || totalDraft.trim() === '') return;

        commitTargetAmount(round2(Math.max(0, Number(totalDraft) || 0)));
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
            const variant = (product.variants ?? []).find((v) => v.barcode === value || v.sku === value);
            if (variant) return addLine(product, { variant });
            const unit = (product.units ?? []).find((u) => u.barcode === value);
            if (unit) return addLine(product, { unit });
            if (product.type === 'serial' && (product.serials ?? []).includes(value)) {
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
    const grossBeforeDiscounts = lines.reduce((sum, l) => sum + Number(l.price || 0) * Number(l.quantity || 0), 0);
    const totalAllDiscounts = round2(Number(cartDiscount || 0) + lines.reduce((sum, l) => sum + Number(l.discount || 0), 0));
    const needsManagerDiscountPin = !isManager && grossBeforeDiscounts > 0 && totalAllDiscounts > round2(grossBeforeDiscounts * 0.05) + 0.01;

    const cartNeedsRx = isPharmacy && cart.some((l) => l.requires_prescription || l.drug_schedule === 'rx' || l.drug_schedule === 'controlled');
    const cartHasControlled = isPharmacy && cart.some((l) => l.drug_schedule === 'controlled');

    /* ---------------- hold / recall / clear ---------------- */

    const resetSale = () => {
        setCart([]);
        setCustomerId('');
        setCartDiscount(0);
        setDiscountPin('');
        setActiveKey(null);
        setLinkedQuote(null);
        setLinkedRepair(null);
        setLinkedRental(null);
        setLinkedGymMember(null);
        setLinkedClinicAppt(null);
        setLinkedSalonAppt(null);
        setSubtotalEditing(false);
        setSubtotalDraft('');
        setTotalEditing(false);
        setTotalDraft('');
        setRxData({ doctor_id: '', doctor_name_manual: '', slmc_no: '', image_path: '', notes: '' });
        focusSearch();
    };

    useEffect(() => {
        setHeld(storage(heldCartsKey, []));
    }, [heldCartsKey]);

    const holdCart = () => {
        if (cart.length === 0) return;
        const next = [...held, { id: uuid(), at: new Date().toISOString(), cart, customerId, cartDiscount, rxData, total: totals.total }];
        setHeld(next);
        persist(heldCartsKey, next);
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
        persist(heldCartsKey, next);
        setPicker(null);
    };

    /* ---------------- tables & KOT (for Restaurant/Hotel) ---------------- */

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

    /* ---------------- initiate pay (with Discount PIN & Rx / Controlled Drug gate) ---------------- */

    const passesBillingGates = () => {
        if (!cart.length) return false;
        if (needsManagerDiscountPin && !discountPin.trim()) {
            setPinModalOpen(true);
            return false;
        }
        if (cartNeedsRx) {
            const hasDoctor = Boolean(rxData.doctor_id || rxData.doctor_name_manual?.trim());
            const hasSlmc = Boolean(rxData.slmc_no?.trim());
            if (cartHasControlled && (!customerId || !hasDoctor || !hasSlmc)) {
                setRxModalOpen(true);
                return false;
            }
            if (!hasDoctor && !customerId) {
                setRxModalOpen(true);
                return false;
            }
        }
        return true;
    };

    const initiatePayment = () => {
        if (!passesBillingGates()) return;
        setPaying(true);
    };

    const quickCashPay = () => {
        if (!passesBillingGates()) return;
        checkout([{ method: 'cash', amount: totals.total, reference: 'quick-cash-f10' }]);
    };

    const applyPriceTier = (tier) => {
        setPriceTier(tier);
        setCart((current) =>
            current.map((line) => {
                const prod = productsById.get(line.product_id);
                if (!prod || line.unit_id || line.variant_id || !(Number(prod.wholesale_price) > 0)) return line;
                const nextPrice = tier === 'wholesale' ? Number(prod.wholesale_price) : Number(prod.sell_price);
                return {
                    ...line,
                    list_price: nextPrice,
                    price: nextPrice,
                    price_overridden: tier === 'wholesale',
                };
            }),
        );
    };

    const reprintLastBill = async () => {
        try {
            const data = await api('/pos/last-sale');
            if (data?.receipt) {
                setReceipt(data.receipt);
                setWaPhone(data.receipt.customer?.phone ?? '');
                setPrintMode('receipt');
            }
        } catch (error) {
            notify(firstError(error));
        }
    };

    const openCashDrawer = async () => {
        try {
            await api('/pos/drawer', { method: 'POST', body: {} });
            notify(t('Cash drawer opened (logged in audit trail).'), 'ok');
        } catch (error) {
            notify(firstError(error));
        }
    };

    const submitUnlock = async (e) => {
        e.preventDefault();
        if (!lockPin.trim() || lockBusy) return;
        setLockBusy(true);
        setLockError('');
        try {
            const data = await api('/pos/unlock', { method: 'POST', body: { pin: lockPin } });
            setScreenLocked(false);
            setLockPin('');
            notify(`${t('Unlocked by')} ${data.unlocked_by}`, 'ok');
            focusSearch();
        } catch (error) {
            setLockError(firstError(error));
        } finally {
            setLockBusy(false);
        }
    };

    const submitQuickCustomer = async (e) => {
        e.preventDefault();
        if (!quickCust.name.trim() || quickCustBusy) return;
        setQuickCustBusy(true);
        try {
            const data = await api('/pos/customers/quick', {
                method: 'POST',
                body: {
                    name: quickCust.name.trim(),
                    phone: quickCust.phone.trim() || null,
                    credit_limit: quickCust.credit_limit ? Number(quickCust.credit_limit) : 0,
                },
            });
            if (data?.customer) {
                setCatalog((prev) => ({
                    ...prev,
                    customers: [...prev.customers, data.customer].sort((a, b) => (a.name || '').localeCompare(b.name || '')),
                }));
                setCustomerId(String(data.customer.id));
                setCustomerModalOpen(false);
                setQuickCust({ name: '', phone: '', credit_limit: '' });
                notify(t('Customer added & selected.'), 'ok');
                focusSearch();
            }
        } catch (error) {
            notify(firstError(error));
        } finally {
            setQuickCustBusy(false);
        }
    };

    /* ---------------- checkout ---------------- */

    const checkout = async (payments) => {
        const hasRxPayload = Boolean(rxData.doctor_id || rxData.doctor_name_manual || rxData.slmc_no || rxData.image_path || rxData.notes);
        const payload = {
            idempotency_key: uuid(),
            items: cart.map((line) => ({
                product_id: line.product_id ?? null,
                custom_name: line.custom_name ?? null,
                variant_id: line.variant_id,
                unit_id: line.unit_id,
                product_batch_id: line.product_batch_id ?? null,
                sold_unit_type: line.sold_unit_type ?? null,
                dosage_instruction_json: line.dosage_instruction_json ?? null,
                quantity: Number(line.quantity),
                price: (line.price_overridden || !line.product_id) ? Number(line.price) : null,
                discount: Number(line.discount || 0),
                serials: line.serials?.length ? line.serials : null,
                note: line.note || null,
            })),
            payments,
            discount: Number(cartDiscount || 0),
            discount_pin: discountPin || null,
            customer_id: customerId || null,
            sales_rep_id: salesRepId ? Number(salesRepId) : null,
            prescription: hasRxPayload ? rxData : null,
            order_type: orderType,
            restaurant_table_id: table?.id ?? null,
            pc_build_quote_id: linkedQuote?.id ?? null,
            repair_job_id: linkedRepair?.id ?? null,
            vehicle_rental_id: linkedRental?.id ?? null,
            gym_member_id: linkedGymMember?.id ?? null,
            clinic_appointment_id: linkedClinicAppt?.id ?? null,
            salon_appointment_id: linkedSalonAppt?.id ?? null,
            service_charge: serviceChargeOn,
            locale,
        };

        const finish = (sale) => {
            setReceipt(sale);
            setWaPhone(sale.customer?.phone ?? '');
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
                cashier: auth?.user?.name,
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
            if (error?.data?.errors?.discount_pin) {
                setDiscountPin('');
                setPaying(false);
                setPinModalOpen(true);
            }
            notify(firstError(error));
        }
    };

    /* ---------------- Pro Cashier Keyboard Shortcuts (Browser-Safe: F5 & F11 Untouched) ---------------- */

    const shortcutsCatalog = useMemo(() => getPosShortcuts(tenant?.industry, tenant?.features), [tenant?.industry, tenant?.features]);

    const focusLineField = (lineKey, attr) => {
        setTimeout(() => {
            const el = document.querySelector(`[${attr}="${lineKey}"]`);
            if (el) {
                el.focus();
                if (typeof el.select === 'function') el.select();
            }
        }, 20);
    };

    useEffect(() => {
        const onKey = (event) => {
            // Do not hijack browser refresh (F5), fullscreen (F11), or Ctrl+W/R/T/P/N
            if (event.key === 'F5' || event.key === 'F11' || event.ctrlKey || event.metaKey) return;

            // Lock Screen strictly blocks all billing shortcuts until valid PIN is entered
            if (screenLocked) return;

            const target = event.target;
            const tag = target?.tagName?.toLowerCase();
            const isTextInput = tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;
            const anyModalOpen = Boolean(
                shortcutModalOpen ||
                clearConfirmOpen ||
                customerModalOpen ||
                picker ||
                paying ||
                receipt ||
                rxModalOpen ||
                pinModalOpen ||
                allergyWarning ||
                dosageLineKey ||
                substituteModal
            );

            if (event.key === 'Escape') {
                if (anyModalOpen) {
                    event.preventDefault();
                    setShortcutModalOpen(false);
                    setClearConfirmOpen(false);
                    setCustomerModalOpen(false);
                    setPicker(null);
                    setPaying(false);
                    setRxModalOpen(false);
                    setPinModalOpen(false);
                    setAllergyWarning(null);
                    setDosageLineKey(null);
                    setSubstituteModal(null);
                    setReceipt(null);
                    focusSearch();
                    return;
                }
                if (search || qtyMultiplier > 1) {
                    event.preventDefault();
                    setSearch('');
                    setQtyMultiplier(1);
                    focusSearch();
                }
                return;
            }

            // F1 toggles Shortcut Cheat Sheet even over search/modals (except Lock Screen)
            if (event.key === 'F1') {
                event.preventDefault();
                setShortcutModalOpen((open) => !open);
                return;
            }

            if (anyModalOpen) return;

            // Core Function Keys
            if (event.key === 'F2') {
                event.preventDefault();
                searchRef.current?.focus();
                searchRef.current?.select();
                return;
            }
            if (event.key === 'F3') {
                event.preventDefault();
                if (has('tables')) router.visit('/ops/tables');
                else setCustomerModalOpen(true);
                return;
            }
            if (event.key === 'F4') {
                event.preventDefault();
                const targetLine = cart.find((l) => l.key === activeKey) ?? cart[cart.length - 1];
                if (targetLine) {
                    setActiveKey(targetLine.key);
                    focusLineField(targetLine.key, 'data-line-qty');
                }
                return;
            }
            if (event.key === 'F6') {
                event.preventDefault();
                const targetLine = cart.find((l) => l.key === activeKey) ?? cart[cart.length - 1];
                if (targetLine) {
                    setActiveKey(targetLine.key);
                    focusLineField(targetLine.key, 'data-line-disc');
                }
                return;
            }
            if (event.key === 'F7') {
                event.preventDefault();
                billDiscountRef.current?.focus();
                billDiscountRef.current?.select();
                return;
            }
            if (event.key === 'F8') {
                event.preventDefault();
                holdCart();
                return;
            }
            if (event.key === 'F9') {
                event.preventDefault();
                if (table) sendKot();
                else setPicker({ type: 'held' });
                return;
            }
            if (event.key === 'F10') {
                event.preventDefault();
                quickCashPay();
                return;
            }
            if (event.key === 'F12') {
                event.preventDefault();
                initiatePayment();
                return;
            }

            // Sensitive & Admin Alt + Key Combos
            if (event.altKey) {
                const k = event.key.toLowerCase();
                if (k === 'c') {
                    event.preventDefault();
                    if (cart.length > 0) setClearConfirmOpen(true);
                } else if (k === 'r') {
                    event.preventDefault();
                    router.visit('/pos/sales');
                } else if (k === 'p') {
                    event.preventDefault();
                    reprintLastBill();
                } else if (k === 'd') {
                    event.preventDefault();
                    openCashDrawer();
                } else if (k === 'l') {
                    event.preventDefault();
                    setLockPin('');
                    setLockError('');
                    setScreenLocked(true);
                } else if (k === 'v') {
                    event.preventDefault();
                    toggleViewMode(viewMode === 'grid' ? 'table' : 'grid');
                } else if (k === 'i') {
                    event.preventDefault();
                    focusQuickEntry();
                } else if (k === 'n') {
                    event.preventDefault();
                    setCustomerModalOpen(true);
                } else if (k === 'w' && hasWholesale) {
                    event.preventDefault();
                    applyPriceTier(priceTier === 'retail' ? 'wholesale' : 'retail');
                } else if (k === 'b' && isPharmacy) {
                    event.preventDefault();
                    const targetLine = cart.find((l) => l.key === activeKey) ?? cart[cart.length - 1];
                    if (targetLine) {
                        setActiveKey(targetLine.key);
                        focusLineField(targetLine.key, 'data-line-batch');
                    }
                } else if (k === 'g' && isPharmacy) {
                    event.preventDefault();
                    const targetLine = cart.find((l) => l.key === activeKey) ?? cart[cart.length - 1];
                    const prod = targetLine ? productsById.get(targetLine.product_id) : visibleProducts[0];
                    if (prod?.generic_name) openSubstitutes(prod);
                } else if (k === 'x' && isPharmacy) {
                    event.preventDefault();
                    setRxModalOpen(true);
                }
                return;
            }

            // Single-key Cart Navigation & Numpad (+/- / Arrows / Delete) — blocked while typing inside inputs
            if (isTextInput || cart.length === 0) return;

            const currentIdx = cart.findIndex((l) => l.key === activeKey);
            const activeLine = currentIdx >= 0 ? cart[currentIdx] : cart[cart.length - 1];
            const activeProduct = activeLine ? productsById.get(activeLine.product_id) : null;

            if (event.key === 'ArrowDown') {
                event.preventDefault();
                const nextIdx = currentIdx < 0 ? 0 : Math.min(cart.length - 1, currentIdx + 1);
                setActiveKey(cart[nextIdx].key);
            } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                const prevIdx = currentIdx <= 0 ? 0 : currentIdx - 1;
                setActiveKey(cart[prevIdx].key);
            } else if (event.key === 'Delete' && activeLine) {
                event.preventDefault();
                removeLine(activeLine.key);
            } else if ((event.key === '+' || event.code === 'NumpadAdd' || event.key === '=') && activeLine && activeProduct?.type !== 'serial') {
                event.preventDefault();
                setActiveKey(activeLine.key);
                updateLine(activeLine.key, { quantity: round2(Number(activeLine.quantity || 0) + 1) });
            } else if ((event.key === '-' || event.code === 'NumpadSubtract') && activeLine && activeProduct?.type !== 'serial') {
                event.preventDefault();
                setActiveKey(activeLine.key);
                const nextQty = round2(Number(activeLine.quantity || 0) - 1);
                if (nextQty <= 0) removeLine(activeLine.key);
                else updateLine(activeLine.key, { quantity: nextQty });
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
        <div className="flex h-[calc(100vh-3.75rem)] w-full min-w-0 flex-col overflow-hidden lg:flex-row">
            <Head title={t('POS Terminal')} />

            {/* ---------------- left: catalog ---------------- */}
            <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-line lg:border-r">
                <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface p-3">
                    <form
                        className="flex min-w-[180px] flex-1 items-center gap-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            handleScan(search);
                            setSearch('');
                        }}
                    >
                        {qtyMultiplier > 1 && (
                            <span className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-xl border border-saffron-500/40 bg-saffron-100 px-3 text-sm font-extrabold text-saffron-700">
                                <span>×{qtyMultiplier}</span>
                                <button
                                    type="button"
                                    onClick={() => setQtyMultiplier(1)}
                                    className="rounded px-1 text-xs hover:bg-saffron-500/20"
                                    title="Esc"
                                >
                                    ✕
                                </button>
                            </span>
                        )}
                        <Input
                            ref={searchRef}
                            value={search}
                            onChange={(e) => {
                                const val = e.target.value;
                                const match = val.match(/^(\d{1,3})\*$/);
                                if (match) {
                                    const mult = Math.max(1, Math.min(999, parseInt(match[1], 10)));
                                    setQtyMultiplier(mult);
                                    setSearch('');
                                    return;
                                }
                                setSearch(val);
                            }}
                            placeholder={`${t(theme.searchPlaceholder)} · 5* Qty`}
                            className="h-12 text-base"
                            aria-label={t('Search')}
                        />
                    </form>
                    {hasWholesale && (
                        <div className="inline-flex h-12 items-center rounded-xl border border-line bg-paper p-1" role="group" aria-label="Price tier" title="Alt + W">
                            {['retail', 'wholesale'].map((tier) => (
                                <button
                                    key={tier}
                                    type="button"
                                    onClick={() => applyPriceTier(tier)}
                                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold capitalize transition ${
                                        priceTier === tier ? 'bg-slate-900 text-white shadow-xs' : 'text-ink-soft hover:text-ink'
                                    }`}
                                >
                                    {t(tier === 'retail' ? 'Retail' : 'Wholesale')}
                                </button>
                            ))}
                        </div>
                    )}
                    <div className="inline-flex h-12 items-center rounded-xl border border-line bg-paper p-1" role="group" aria-label="View mode">
                        <button
                            type="button"
                            onClick={() => toggleViewMode('grid')}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${viewMode === 'grid' ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft'}`}
                        >
                            {t('Cards')}
                        </button>
                        <button
                            type="button"
                            onClick={() => toggleViewMode('table')}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${viewMode === 'table' ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft'}`}
                        >
                            {t('Fast List')}
                        </button>
                    </div>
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

                {viewMode === 'table' && !isPharmacy ? (
                    <div className="flex-1 overflow-y-auto bg-surface">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 z-10 border-b border-line bg-paper text-left text-xs uppercase text-ink-soft">
                                <tr>
                                    <th className="px-3 py-2">{t('Product / SKU')}</th>
                                    <th className="px-2 py-2">{t('Specs')}</th>
                                    <th className="px-2 py-2">{t('Stock')}</th>
                                    <th className="px-2 py-2 text-right">{hasWholesale && priceTier === 'wholesale' ? t('Wholesale') : t('Price')}</th>
                                    <th className="px-3 py-2 text-right" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {visibleProducts.map((product) => {
                                    const outOfStock = product.track_stock && product.stock <= 0;
                                    const displayPrice =
                                        hasWholesale && priceTier === 'wholesale' && Number(product.wholesale_price) > 0
                                            ? Number(product.wholesale_price)
                                            : Number(product.sell_price);
                                    return (
                                        <tr
                                            key={product.id}
                                            onClick={() => selectProduct(product)}
                                            className={`cursor-pointer hover:bg-brand-50/50 ${outOfStock ? 'bg-danger-50/20' : ''}`}
                                        >
                                            <td className="px-3 py-2">
                                                <div className="font-semibold text-ink">{tr(product.name)}</div>
                                                <div className="font-mono text-[11px] text-ink-soft">
                                                    {product.sku || product.barcode || '—'}
                                                </div>
                                            </td>
                                            <td className="px-2 py-2 text-xs">
                                                <div className="flex flex-wrap gap-1">
                                                    {Number(product.warranty_months) > 0 && <Badge tone="info">🛡 {product.warranty_months}M</Badge>}
                                                    {product.meta?.pc_slot && <Badge tone="violet">{String(product.meta.pc_slot).toUpperCase()}</Badge>}
                                                    {product.type === 'serial' && <Badge tone="neutral">S/N ({(product.serials ?? []).length})</Badge>}
                                                    {product.type === 'variant' && <Badge tone="neutral">{(product.variants ?? []).length} var</Badge>}
                                                    {product.type === 'weighed' && <Badge tone="warn">{product.base_unit}</Badge>}
                                                    {product.send_to_kitchen && <Badge tone="warn">KOT</Badge>}
                                                </div>
                                            </td>
                                            <td className="tabular px-2 py-2 text-xs">
                                                {product.track_stock ? (
                                                    <span className={outOfStock ? 'font-bold text-danger-600' : 'font-semibold'}>
                                                        {outOfStock ? t('Out of stock') : `${num(product.stock, 2)} ${product.base_unit}`}
                                                    </span>
                                                ) : (
                                                    <span className="text-ink-soft">{t('Service')}</span>
                                                )}
                                            </td>
                                            <td className="tabular px-2 py-2 text-right font-bold text-brand-700">
                                                {money(displayPrice, currency)}
                                            </td>
                                            <td className="px-3 py-2 text-right">
                                                <span className="inline-flex rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                                                    + {t('Add')}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : isPharmacy && viewMode === 'table' ? (
                    <div className="flex-1 overflow-y-auto bg-surface">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 z-10 border-b border-line bg-paper text-left text-xs uppercase text-ink-soft">
                                <tr>
                                    <th className="px-3 py-2">{t('Brand / Generic')}</th>
                                    <th className="px-2 py-2">{t('Rack')}</th>
                                    <th className="px-2 py-2">{t('FEFO Exp')}</th>
                                    <th className="px-2 py-2">{t('Stock')}</th>
                                    <th className="px-2 py-2 text-right">{t('MRP')}</th>
                                    <th className="px-3 py-2 text-right" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {visibleProducts.map((product) => {
                                    const outOfStock = product.track_stock && product.stock <= 0;
                                    return (
                                        <tr
                                            key={product.id}
                                            onClick={() => selectProduct(product)}
                                            className={`cursor-pointer hover:bg-brand-50/50 ${outOfStock ? 'bg-danger-50/20' : ''}`}
                                        >
                                            <td className="px-3 py-2">
                                                <div className="flex items-center gap-1.5 font-semibold">
                                                    <span>{product.brand_name ? `${product.brand_name} ${product.strength || ''}` : tr(product.name)}</span>
                                                    <Badge tone={product.drug_schedule === 'controlled' ? 'danger' : product.drug_schedule === 'rx' ? 'warn' : 'brand'}>
                                                        {(product.drug_schedule || 'otc').toUpperCase()}
                                                    </Badge>
                                                </div>
                                                <div className="text-xs text-ink-soft">{product.generic_name} {product.dosage_form ? `· ${product.dosage_form}` : ''}</div>
                                            </td>
                                            <td className="px-2 py-2 text-xs font-semibold text-ink-soft">{product.rack_location || '—'}</td>
                                            <td className="px-2 py-2 text-xs text-ink-soft">{product.next_batch?.expiry_date || '—'}</td>
                                            <td className="px-2 py-2 text-xs">
                                                {product.has_expired_only ? (
                                                    <span className="font-bold text-danger-600">{t('EXPIRED ONLY')}</span>
                                                ) : outOfStock ? (
                                                    <span className="font-bold text-danger-600">{t('Out of stock')}</span>
                                                ) : (
                                                    <span className="font-medium">{product.stock_formatted}</span>
                                                )}
                                            </td>
                                            <td className="tabular px-2 py-2 text-right font-bold text-brand-700">
                                                {num(product.sell_price)}/{product.base_unit_name || product.base_unit}
                                            </td>
                                            <td className="px-3 py-2 text-right">
                                                {product.generic_name && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => openSubstitutes(product, e)}
                                                        className="rounded border border-line bg-paper px-2 py-1 text-xs font-semibold text-ink-soft hover:border-brand-500 hover:text-brand-700"
                                                    >
                                                        ⇄ {t('Sub')}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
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
                                    className={`group relative flex min-h-32 cursor-pointer flex-col justify-between rounded-2xl border bg-surface p-3 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-[0_12px_24px_-12px_rgba(15,106,92,0.35)] ${outOfStock ? 'border-danger-600/35 bg-danger-50/20' : 'border-line'
                                        }`}
                                >
                                    {!isPharmacy && !outOfStock && (
                                        <span className="absolute top-2.5 right-2.5 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white opacity-0 shadow transition group-hover:opacity-100">
                                            + {t('Add')}
                                        </span>
                                    )}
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
                                        {showWarranty && (Number(product.warranty_months) > 0 || product.meta?.pc_slot || product.type === 'serial') && (
                                            <div className="mt-1.5 flex flex-wrap gap-1">
                                                {Number(product.warranty_months) > 0 && (
                                                    <span className="rounded-full bg-sky-50 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-700 ring-1 ring-sky-500/20">
                                                        🛡 {product.warranty_months}M
                                                    </span>
                                                )}
                                                {product.meta?.pc_slot && (
                                                    <span className="rounded-full bg-violet-50 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-violet-700 ring-1 ring-violet-500/20">
                                                        {product.meta.pc_slot}
                                                    </span>
                                                )}
                                                {product.type === 'serial' && (
                                                    <span className="rounded-full bg-paper px-1.5 py-0.5 text-[9.5px] font-bold text-ink-soft ring-1 ring-line">
                                                        S/N {(product.serials ?? []).length}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                        {!isPharmacy && !showWarranty && (product.type === 'variant' || product.type === 'weighed' || product.send_to_kitchen) && (
                                            <div className="mt-1.5 flex flex-wrap gap-1">
                                                {product.type === 'variant' && (
                                                    <span className="rounded-full bg-fuchsia-50 px-1.5 py-0.5 text-[9.5px] font-bold text-fuchsia-700 ring-1 ring-fuchsia-500/20">
                                                        {(product.variants ?? []).length} {t('options')}
                                                    </span>
                                                )}
                                                {product.type === 'weighed' && (
                                                    <span className="rounded-full bg-lime-50 px-1.5 py-0.5 text-[9.5px] font-bold text-lime-700 ring-1 ring-lime-500/20">
                                                        ⚖ {product.base_unit}
                                                    </span>
                                                )}
                                                {product.send_to_kitchen && (
                                                    <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-700 ring-1 ring-amber-500/20">
                                                        🔥 KOT
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <div className="mt-2 space-y-1">
                                        <div className="flex items-end justify-between gap-1">
                                            <span className="tabular text-sm font-bold text-brand-700">
                                                {num(
                                                    hasWholesale && priceTier === 'wholesale' && Number(product.wholesale_price) > 0
                                                        ? product.wholesale_price
                                                        : product.sell_price,
                                                )}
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
                                                    {product.other_branches_stock?.length > 0 && (
                                                        <span className="ml-1.5 rounded bg-brand-50 px-1 py-0.5 text-[9.5px] font-bold text-brand-700" title={t('Stock at connected branches')}>
                                                            🏢 {product.other_branches_stock.map((b) => `${b.code || b.branch}:${b.qty}`).join(' ')}
                                                        </span>
                                                    )}
                                                </div>
                                            )
                                        )}

                                        {isPharmacy && product.generic_name && (
                                            <button
                                                type="button"
                                                onClick={(e) => openSubstitutes(product, e)}
                                                className={`mt-1 w-full rounded-md border px-2 py-1 text-[11px] font-semibold transition ${outOfStock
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
                )}

                {/* Bottom Pro Cashier Keyboard Shortcut & Counter Action Bar */}
                <div className="hidden flex-wrap items-center justify-between gap-2 border-t border-line bg-surface/95 px-3 py-1.5 text-[11px] text-ink-soft sm:flex">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setShortcutModalOpen(true)}
                            className="inline-flex items-center gap-1 rounded-md border border-brand-500/30 bg-brand-50 px-2 py-0.5 font-semibold text-brand-700 hover:bg-brand-100"
                        >
                            <kbd className="font-mono text-[10px] font-extrabold">F1</kbd>
                            <span>{t('Shortcuts')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => searchRef.current?.focus()}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-paper px-2 py-0.5 font-medium text-ink hover:bg-white"
                        >
                            <kbd className="font-mono text-[10px] font-bold">F2</kbd>
                            <span>{t('Search')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={focusQuickEntry}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-paper px-2 py-0.5 font-medium text-ink hover:bg-white"
                        >
                            <kbd className="font-mono text-[10px] font-bold">Alt+I</kbd>
                            <span>{t('Type Invoice')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={reprintLastBill}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-paper px-2 py-0.5 font-medium text-ink hover:bg-white"
                        >
                            <kbd className="font-mono text-[10px] font-bold">Alt+P</kbd>
                            <span>{t('Reprint')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={openCashDrawer}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-paper px-2 py-0.5 font-medium text-ink hover:bg-white"
                        >
                            <kbd className="font-mono text-[10px] font-bold">Alt+D</kbd>
                            <span>{t('Drawer')}</span>
                        </button>
                        <Link
                            href="/pos/sales"
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-paper px-2 py-0.5 font-medium text-ink hover:bg-white"
                        >
                            <kbd className="font-mono text-[10px] font-bold">Alt+R</kbd>
                            <span>{t('Returns')}</span>
                        </Link>
                        <button
                            type="button"
                            onClick={() => {
                                setLockPin('');
                                setLockError('');
                                setScreenLocked(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-danger-600/25 bg-danger-50/70 px-2 py-0.5 font-semibold text-danger-600 hover:bg-danger-50"
                        >
                            <kbd className="font-mono text-[10px] font-extrabold">Alt+L</kbd>
                            <span>{t('Lock')}</span>
                        </button>
                        {isPharmacy && (
                            <button
                                type="button"
                                onClick={() => setRxModalOpen(true)}
                                className="inline-flex items-center gap-1 rounded-md border border-saffron-500/30 bg-saffron-100 px-2 py-0.5 font-semibold text-saffron-700"
                            >
                                <kbd className="font-mono text-[10px] font-extrabold">Alt+X</kbd>
                                <span>Rx</span>
                            </button>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <Link href="/pos/cashiers" className="text-[11px] font-semibold text-brand-700 hover:underline">
                            {t('Cashier Hub')} →
                        </Link>
                        <span className="font-semibold text-ink">{theme.icon} {t(theme.label)}</span>
                    </div>
                </div>
            </section>

            {/* ---------------- right: cart ---------------- */}
            <section className="flex max-h-[60vh] w-full flex-col bg-surface lg:max-h-none lg:w-[350px] lg:shrink-0 xl:w-[400px]">
                <div className="border-b border-line p-3">
                    {table ? (
                        <div className="flex items-center justify-between gap-2">
                            <div className="truncate text-sm font-bold text-ink">
                                {t('Table')} {table.name} <span className="text-xs font-normal text-ink-soft">· {table.zone}</span>
                            </div>
                        </div>
                    ) : has('kitchen') || has('tables') ? (
                        <div className="flex gap-1">
                            {['takeaway', 'delivery', 'retail'].map((type) => (
                                <button
                                    key={type}
                                    type="button"
                                    onClick={() => setOrderType(type)}
                                    className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${orderType === type ? 'bg-ink text-white' : 'bg-paper text-ink-soft'}`}
                                >
                                    {t(type === 'retail' ? 'Counter' : type === 'takeaway' ? 'Takeaway' : 'Delivery')}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold tracking-tight text-ink">
                                <span className="shrink-0">{theme.icon}</span>
                                <span className="truncate">{t(theme.cartTitle)}</span>
                            </div>
                            {cartNeedsRx && (
                                <button
                                    type="button"
                                    onClick={() => setRxModalOpen(true)}
                                    className="shrink-0 rounded-md bg-saffron-100 px-2 py-0.5 text-xs font-bold text-saffron-700 hover:bg-saffron-500/30"
                                >
                                    {rxData.slmc_no || rxData.doctor_name_manual ? `Rx ✓ (${rxData.slmc_no || 'Doc'})` : '+ Rx'}
                                </button>
                            )}
                        </div>
                    )}
                    <div className="mt-2 flex items-center gap-1.5">
                        <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="h-9 min-w-0 flex-1 text-xs" aria-label={t('Patient')}>
                            <option value="">{isPharmacy ? t('Walk-in Patient') : t('Walk-in customer')}</option>
                            {catalog.customers.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} {c.phone ? `(${c.phone})` : ''}
                                </option>
                            ))}
                        </Select>
                        <button
                            type="button"
                            onClick={() => {
                                setCustomerSearch('');
                                setCustomerModalOpen(true);
                            }}
                            title={t('Select / Quick-Add Customer (F3)')}
                            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-line bg-paper px-2.5 text-xs font-bold text-ink hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700"
                        >
                            <span>+</span>
                            <kbd className="rounded bg-white px-1 py-0.5 font-mono text-[9px] text-ink-soft ring-1 ring-line">F3</kbd>
                        </button>
                    </div>
                    {(catalog.sales_reps ?? []).length > 1 && (
                        <div className="mt-1.5 flex items-center gap-1.5">
                            <span className="text-[10.5px] font-bold text-ink-soft">{t('Sales Rep')}:</span>
                            <Select value={salesRepId} onChange={(e) => setSalesRepId(e.target.value)} className="h-7 min-w-0 flex-1 text-xs">
                                {(catalog.sales_reps ?? []).map((rep) => (
                                    <option key={rep.id} value={rep.id}>{rep.name}</option>
                                ))}
                            </Select>
                        </div>
                    )}
                </div>

                {/* Direct Keyboard Invoice Entry (Catalog Autocomplete + Custom Line Item) */}
                <form onSubmit={addCustomOrMatchedLine} className="border-b border-line bg-paper/75 px-3 py-2.5">
                    <div className="relative">
                        <input
                            ref={quickNameRef}
                            type="text"
                            autoComplete="off"
                            value={quickName}
                            onFocus={() => quickName.trim() && setQuickOpen(true)}
                            onBlur={() => setTimeout(() => setQuickOpen(false), 140)}
                            onChange={(e) => {
                                const val = e.target.value;
                                setQuickName(val);
                                setQuickOpen(val.trim().length > 0);
                                setQuickHighlight(0);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowDown' && quickMatches.length > 0) {
                                    e.preventDefault();
                                    setQuickOpen(true);
                                    setQuickHighlight((i) => Math.min(quickMatches.length - 1, i + 1));
                                } else if (e.key === 'ArrowUp' && quickMatches.length > 0) {
                                    e.preventDefault();
                                    setQuickHighlight((i) => Math.max(0, i - 1));
                                } else if (e.key === 'Escape') {
                                    setQuickOpen(false);
                                }
                            }}
                            placeholder={t('Type item, barcode, or service…')}
                            aria-label={t('Quick Invoice Entry')}
                            className="h-9 w-full rounded-xl border border-line bg-white pl-3 pr-14 text-xs font-medium text-ink shadow-2xs outline-none transition placeholder:text-ink-soft focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                        />
                        <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded bg-paper px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-ink-soft ring-1 ring-line">
                            Alt+I
                        </kbd>

                        {quickOpen && quickMatches.length > 0 && (
                            <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-xl">
                                {quickMatches.map((p, idx) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            pickQuickProduct(p);
                                        }}
                                        onMouseEnter={() => setQuickHighlight(idx)}
                                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${idx === quickHighlight ? 'bg-brand-50 text-brand-800' : 'hover:bg-paper'}`}
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate font-semibold text-ink">
                                                {isPharmacy && p.brand_name ? `${p.brand_name} ${p.strength || ''}` : tr(p.name)}
                                            </div>
                                            <div className="truncate text-[10.5px] text-ink-soft">
                                                {p.sku || p.barcode || p.base_unit}
                                                {p.track_stock ? ` · ${t('Stock')}: ${num(p.stock, 2)}` : ''}
                                            </div>
                                        </div>
                                        <span className="tabular shrink-0 font-bold text-brand-700">{money(p.sell_price, currency)}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5">
                        <input
                            ref={quickQtyRef}
                            type="number"
                            min="0.001"
                            step="any"
                            value={quickQty}
                            onChange={(e) => setQuickQty(e.target.value)}
                            placeholder={t('Qty')}
                            aria-label={t('Qty')}
                            className="tabular h-8 w-16 shrink-0 rounded-lg border border-line bg-white px-2 text-center text-xs font-semibold text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                        />
                        <input
                            ref={quickPriceRef}
                            type="number"
                            min="0"
                            step="any"
                            value={quickPrice}
                            onChange={(e) => setQuickPrice(e.target.value)}
                            placeholder={t('Price (LKR)')}
                            aria-label={t('Price (LKR)')}
                            className="tabular h-8 min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold text-ink outline-none placeholder:text-ink-soft focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                        />
                        <button
                            type="submit"
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-brand-600 px-3 text-xs font-bold text-white shadow-xs transition hover:bg-brand-700"
                        >
                            <span>+ {t('Add')}</span>
                            <kbd className="rounded bg-white/20 px-1 py-0.5 font-mono text-[9px] font-bold">↵</kbd>
                        </button>
                    </div>
                </form>

                {/* Linked PC Quote, Repair Job, Vehicle Rental, Gym, Clinic, or Salon Booking Banner */}
                {(linkedQuote || linkedRepair || linkedRental || linkedGymMember || linkedClinicAppt || linkedSalonAppt) && (
                    <div className="flex items-center justify-between gap-2 border-b border-brand-500/20 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700">
                        <span className="truncate">
                            {linkedQuote
                                ? `🖥 ${t('PC Quote')}: ${linkedQuote.quote_no} (${linkedQuote.build_title})`
                                : linkedRepair
                                  ? `🔧 ${t('Repair Job')}: ${linkedRepair.job_no} (${linkedRepair.device_brand_model})`
                                  : linkedRental
                                    ? `🚗 ${t('Vehicle Rental')}: ${linkedRental.rental_no} (${linkedRental.vehicle_label})`
                                    : linkedGymMember
                                      ? `🏋️ ${t('Gym Renewal')}: ${linkedGymMember.member_code} (${linkedGymMember.full_name})`
                                      : linkedClinicAppt
                                        ? `🩺 ${t('Doctor Channeling')}: #${linkedClinicAppt.token_no} · ${linkedClinicAppt.patient_name}`
                                        : `💇 ${t('Salon Booking')}: ${linkedSalonAppt.booking_no} · ${linkedSalonAppt.client_name}`}
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setLinkedQuote(null);
                                setLinkedRepair(null);
                                setLinkedRental(null);
                                setLinkedGymMember(null);
                                setLinkedClinicAppt(null);
                                setLinkedSalonAppt(null);
                            }}
                            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] hover:bg-brand-100"
                            title={t('Unlink')}
                        >
                            ✕
                        </button>
                    </div>
                )}

                {/* Patient Allergy Warning Banner */}
                {isPharmacy && customer?.allergies && (
                    <div className="flex items-center gap-2 border-b border-danger-600/20 bg-danger-50 px-3 py-2 text-xs font-semibold text-danger-600">
                        <span>⚠ {t('ALLERGY ALERT')}:</span>
                        <span className="truncate">{customer.allergies}</span>
                    </div>
                )}

                <ul className="flex-1 divide-y divide-line overflow-y-auto">
                    {cart.length === 0 && (
                        <li className="p-8 text-center text-sm text-ink-soft">
                            <div>{t(theme.emptyCart)}</div>
                            <div className="mt-1.5 text-xs text-ink-soft/80">
                                {t('Or type any item name & price above and press Enter.')}
                            </div>
                        </li>
                    )}
                    {lines.map((line) => {
                        const product = productsById.get(line.product_id);
                        const active = line.key === activeKey;
                        const batches = product?.product_batches ?? [];
                        const dosageSummary = formatDosageText(line.dosage_instruction_json, locale);
                        const nonPharmaUnits = product ? [{ id: null, name: product.base_unit, sell_price: product.sell_price, factor: 1 }, ...(product.units ?? [])] : [];

                        return (
                            <li key={line.key} className={`p-3 ${active ? 'bg-brand-50/50' : ''}`}>
                                <div className="flex items-start justify-between gap-2">
                                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setActiveKey(active ? null : line.key)}>
                                        <div className="flex items-center gap-1.5">
                                            <span className="truncate text-sm font-semibold" lang={locale}>
                                                {line.brand_name ? `${line.brand_name} ${line.strength || ''}` : tr(line.name)}
                                            </span>
                                            {!line.product_id && <Badge tone="brand">{t('Custom')}</Badge>}
                                            {line.drug_schedule === 'controlled' && <Badge tone="danger">CTRL</Badge>}
                                            {line.drug_schedule === 'rx' && <Badge tone="warn">Rx</Badge>}
                                        </div>
                                        <div className="tabular text-xs text-ink-soft">
                                            {num(line.quantity, 3)} {line.unit_name} × {num(line.price)}
                                            {Number(line.discount) > 0 && ` − ${num(line.discount)}`}
                                            {line.serials?.length > 0 && ` · ${line.serials.join(', ')}`}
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
                                                data-line-qty={line.key}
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
                                            data-line-batch={line.key}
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
                                            className={`col-span-2 h-7 rounded border text-[11px] font-semibold ${line.dosage_instruction_json
                                                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                                                    : 'border-line bg-paper text-ink-soft hover:border-brand-500'
                                                }`}
                                            title={t('Set Dosage Label')}
                                        >
                                            {t('Dose')}
                                        </button>
                                    </div>
                                )}

                                {active && isPharmacy && product?.type === 'batch' && (
                                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                                        <Field label={t('Unit Price')}>
                                            <Input
                                                type="number"
                                                step="any"
                                                min="0"
                                                value={line.price}
                                                onChange={(e) => updateLine(line.key, { price: e.target.value, price_overridden: true })}
                                                className="h-8"
                                            />
                                        </Field>
                                        <Field label={`${t('Line discount')} [F6]`}>
                                            <Input
                                                type="number"
                                                min="0"
                                                data-line-disc={line.key}
                                                value={line.discount || ''}
                                                onChange={(e) => updateLine(line.key, { discount: e.target.value })}
                                                className="h-8"
                                            />
                                        </Field>
                                    </div>
                                )}

                                {/* Fast 1-Tap Stepper for Cashiers (All non-pharmacy / non-serial items) */}
                                {(!isPharmacy || product?.type !== 'batch') && product?.type !== 'serial' && (
                                    <div className="mt-2 flex items-center justify-between gap-2">
                                        <div className="inline-flex items-center">
                                            <button
                                                type="button"
                                                className="h-7 w-7 rounded-l-lg border border-line bg-paper text-sm font-bold hover:bg-brand-50"
                                                onClick={() => {
                                                    const nextQty = round2(Number(line.quantity) - 1);
                                                    if (nextQty <= 0) removeLine(line.key);
                                                    else updateLine(line.key, { quantity: nextQty });
                                                }}
                                            >
                                                −
                                            </button>
                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                data-line-qty={line.key}
                                                value={line.quantity}
                                                onChange={(e) => updateLine(line.key, { quantity: e.target.value === '' ? '' : Math.max(0, Number(e.target.value)) })}
                                                className="tabular h-7 w-14 border-y border-line bg-white text-center text-xs font-bold"
                                            />
                                            <button
                                                type="button"
                                                className="h-7 w-7 rounded-r-lg border border-line bg-paper text-sm font-bold hover:bg-brand-50"
                                                onClick={() => updateLine(line.key, { quantity: round2(Number(line.quantity || 0) + 1) })}
                                            >
                                                +
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setActiveKey(active ? null : line.key)}
                                            className="rounded-lg border border-line bg-paper/70 px-2.5 py-1 text-[11px] font-semibold text-ink-soft hover:border-brand-500 hover:text-brand-700"
                                        >
                                            {active ? t('Hide options') : t('Disc / Unit')}
                                        </button>
                                    </div>
                                )}

                                {active && (!isPharmacy || product?.type !== 'batch') && (
                                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                                        <Field label={t('Unit Price')}>
                                            <Input
                                                type="number"
                                                step="any"
                                                min="0"
                                                value={line.price}
                                                onChange={(e) => updateLine(line.key, { price: e.target.value, price_overridden: true })}
                                                className="h-8"
                                            />
                                        </Field>
                                        <Field label={`${t('Line discount')} [F6]`}>
                                            <Input
                                                type="number"
                                                min="0"
                                                data-line-disc={line.key}
                                                value={line.discount || ''}
                                                onChange={(e) => updateLine(line.key, { discount: e.target.value })}
                                                className="h-8"
                                            />
                                        </Field>
                                        {has('multi_unit') && nonPharmaUnits.length > 1 && (
                                            <Field label={t('Unit')} className="col-span-2">
                                                <Select
                                                    className="h-8 text-xs"
                                                    value={line.unit_id ?? ''}
                                                    onChange={(e) => {
                                                        const u = nonPharmaUnits.find((x) => String(x.id ?? '') === e.target.value);
                                                        if (u) {
                                                            updateLine(line.key, {
                                                                unit_id: u.id,
                                                                unit_name: u.name,
                                                                price: u.sell_price,
                                                                list_price: u.sell_price,
                                                                price_overridden: false,
                                                            });
                                                        }
                                                    }}
                                                >
                                                    {nonPharmaUnits.map((u) => (
                                                        <option key={u.id ?? 'base'} value={u.id ?? ''}>
                                                            {u.name} {u.factor !== 1 ? `(${u.factor})` : ''}
                                                        </option>
                                                    ))}
                                                </Select>
                                            </Field>
                                        )}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>

                <div className="border-t border-line p-3">
                    <dl className="tabular space-y-1 text-sm">
                        <div className="flex items-center justify-between">
                            <dt className="text-ink-soft">{t('Subtotal')}</dt>
                            <dd>
                                <input
                                    ref={subtotalInputRef}
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={subtotalEditing ? subtotalDraft : (totals.subtotal > 0 ? Number(totals.subtotal).toFixed(2) : '')}
                                    onFocus={handleSubtotalFocus}
                                    onChange={(e) => handleSubtotalChange(e.target.value)}
                                    onBlur={commitSubtotalEdit}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            e.currentTarget.blur();
                                        } else if (e.key === 'Escape') {
                                            e.preventDefault();
                                            setSubtotalEditing(false);
                                            setSubtotalDraft('');
                                            e.currentTarget.blur();
                                        }
                                    }}
                                    placeholder="0"
                                    aria-label={t('Subtotal')}
                                    className="tabular h-8 w-28 rounded-lg border border-transparent bg-paper/50 px-2.5 text-right text-sm font-semibold text-ink outline-none transition hover:border-line focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
                                />
                            </dd>
                        </div>
                        <div className="flex items-center justify-between">
                            <dt className="flex items-center gap-1.5 text-ink-soft">
                                <span>{t('Discount')}</span>
                                <kbd className="rounded border border-line bg-paper px-1 py-0.5 font-mono text-[9px] font-bold text-ink-soft">F7</kbd>
                                {needsManagerDiscountPin && (
                                    <Badge tone={discountPin ? 'brand' : 'warn'}>{discountPin ? 'PIN ✓' : '>5% PIN'}</Badge>
                                )}
                            </dt>
                            <dd>
                                <input
                                    ref={billDiscountRef}
                                    type="number"
                                    min="0"
                                    value={cartDiscount || ''}
                                    onChange={(e) => {
                                        setCartDiscount(e.target.value);
                                        setDiscountPin('');
                                    }}
                                    className="tabular h-8 w-28 rounded-lg border border-line bg-white px-2.5 text-right text-sm font-semibold outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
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
                                        {t('Service Charge')} {num(tenant?.service_charge_rate)}%
                                    </label>
                                </dt>
                                <dd>{num(totals.service_charge)}</dd>
                            </div>
                        )}
                        {totals.vat > 0 && <TotalRow label={`${t('VAT')} ${tenant?.prices_include_tax ? `(${t('incl.')})` : ''}`} value={totals.vat} muted />}
                        {totals.sscl > 0 && <TotalRow label={`SSCL ${tenant?.prices_include_tax ? `(${t('incl.')})` : ''}`} value={totals.sscl} muted />}
                    </dl>
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
                        <span className="font-semibold">{t('Total')}</span>
                        <label
                            title={t('Click to type total')}
                            className="flex cursor-text items-baseline gap-1 rounded-xl border border-transparent bg-paper/50 px-2.5 py-1 transition hover:border-line focus-within:border-brand-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/20"
                        >
                            <span className="text-sm font-bold text-ink-soft">{currency}</span>
                            <input
                                ref={totalInputRef}
                                type="number"
                                min="0"
                                step="any"
                                value={totalEditing ? totalDraft : Number(totals.total || 0).toFixed(2)}
                                onFocus={handleTotalFocus}
                                onChange={(e) => handleTotalChange(e.target.value)}
                                onBlur={commitTotalEdit}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        e.currentTarget.blur();
                                    } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        setTotalEditing(false);
                                        setTotalDraft('');
                                        e.currentTarget.blur();
                                    }
                                }}
                                aria-label={t('Total')}
                                className="tabular w-36 bg-transparent text-right text-2xl font-bold text-ink outline-none"
                            />
                        </label>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5">
                        <Button variant="secondary" size="sm" className="whitespace-nowrap px-1.5 text-xs" onClick={holdCart} disabled={!cart.length} title="F8">
                            <span>{t('Hold')}</span>
                            <kbd className="rounded bg-white/80 px-1 py-0.5 font-mono text-[9px] text-ink-soft ring-1 ring-line">F8</kbd>
                        </Button>
                        <Button variant="secondary" size="sm" className="whitespace-nowrap px-1.5 text-xs" onClick={() => setPicker({ type: 'held' })} title="F9">
                            <span>{t('Recall')}</span>
                            <kbd className="rounded bg-white/80 px-1 py-0.5 font-mono text-[9px] text-ink-soft ring-1 ring-line">F9</kbd>
                            {held.length > 0 && <Badge tone="warn">{held.length}</Badge>}
                        </Button>
                        {table ? (
                            <Button variant="secondary" size="sm" className="whitespace-nowrap px-1.5 text-xs" onClick={sendKot} disabled={!cart.length} title="F9">
                                <span>KOT</span>
                                <kbd className="rounded bg-white/80 px-1 py-0.5 font-mono text-[9px] text-ink-soft ring-1 ring-line">F9</kbd>
                            </Button>
                        ) : (
                            <Button variant="ghost" size="sm" className="whitespace-nowrap border border-line/70 px-1.5 text-xs" onClick={() => setClearConfirmOpen(true)} disabled={!cart.length} title="Alt + C">
                                <span>{t('Clear')}</span>
                                <kbd className="rounded bg-paper px-1 py-0.5 font-mono text-[9px] text-ink-soft ring-1 ring-line">Alt+C</kbd>
                            </Button>
                        )}
                    </div>
                    {table && (
                        <Button
                            variant="secondary"
                            size="sm"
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

                    <div className="mt-2 space-y-2">
                        <Button
                            variant="secondary"
                            size="sm"
                            className="h-9 w-full whitespace-nowrap border-brand-500/35 bg-brand-50 text-xs font-extrabold text-brand-700 hover:bg-brand-100"
                            disabled={!cart.length}
                            onClick={quickCashPay}
                            title="F10 — Instant Exact Cash"
                        >
                            <span>💵 {t('Quick Cash')}</span>
                            <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-brand-500/30">F10</kbd>
                        </Button>
                        <Button variant="accent" size="lg" className="h-12 w-full whitespace-nowrap px-4 text-base font-extrabold" disabled={!cart.length} onClick={initiatePayment} title="F12">
                            <span>{t('Pay')}</span>
                            <kbd className="rounded bg-white/60 px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink">F12</kbd>
                            <span className="tabular">· {money(totals.total, currency)}</span>
                        </Button>
                    </div>
                </div>
            </section>

            {message && (
                <div
                    className={`fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-3 text-sm font-medium shadow-lg ${message.tone === 'ok' ? 'bg-ink text-white' : 'bg-danger-600 text-white'
                        }`}
                    role="status"
                >
                    {message.text}
                </div>
            )}

            {/* F1: Shortcut Cheat Sheet Popup */}
            {shortcutModalOpen && (
                <Modal open wide title={`${t('Cashier Keyboard Shortcuts')} (F1)`} onClose={() => setShortcutModalOpen(false)}>
                    <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-500/25 bg-brand-50/70 px-3 py-2 text-xs text-brand-700">
                            <span>{t('Browser safe: F5 (Refresh), F11 (Fullscreen), and Ctrl shortcuts remain untouched.')}</span>
                            <Link href="/pos/cashiers" className="font-bold underline" onClick={() => setShortcutModalOpen(false)}>
                                {t('Full Printable Guide & Staff')} →
                            </Link>
                        </div>

                        {[
                            { title: t('Core Billing (Function Keys)'), items: shortcutsCatalog.core },
                            { title: t('Cart Navigation & Numpad'), items: shortcutsCatalog.navigation },
                            { title: t('Sensitive & Counter Combos (Alt + Key)'), items: shortcutsCatalog.admin },
                            ...(shortcutsCatalog.industrySpecific.length > 0
                                ? [{ title: t('Industry Hotkeys'), items: shortcutsCatalog.industrySpecific }]
                                : []),
                        ].map((section) => (
                            <div key={section.title}>
                                <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-soft">{section.title}</h3>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {section.items.map((item) => (
                                        <div key={item.key} className="flex items-start gap-2.5 rounded-xl border border-line bg-paper/50 p-2.5">
                                            <kbd className="shrink-0 rounded-lg border border-line bg-white px-2 py-0.5 font-mono text-xs font-extrabold text-ink shadow-2xs">
                                                {item.key}
                                            </kbd>
                                            <div className="min-w-0">
                                                <div className="text-xs font-bold text-ink">{item.label}</div>
                                                <div className="text-[11px] text-ink-soft">{item.singlish}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </Modal>
            )}

            {/* Alt+C: Clear / Cancel Bill Confirmation Modal */}
            {clearConfirmOpen && (
                <Modal open title={t('Clear Active Bill? (Alt+C)')} onClose={() => setClearConfirmOpen(false)}>
                    <div className="space-y-4">
                        <div className="rounded-xl border border-danger-600/25 bg-danger-50 p-3 text-sm text-danger-600">
                            {t('This will clear all :count item(s) from the active counter bill. Held bills are not affected.', { count: cart.length })}
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button variant="secondary" onClick={() => setClearConfirmOpen(false)}>
                                {t('Keep Billing')} (Esc)
                            </Button>
                            <Button
                                variant="danger"
                                onClick={() => {
                                    resetSale();
                                    setClearConfirmOpen(false);
                                    notify(t('Cart cleared.'), 'ok');
                                }}
                            >
                                {t('Yes, Clear Cart')}
                            </Button>
                        </div>
                    </div>
                </Modal>
            )}

            {/* F3 / Alt+N: Select or Quick-Add Customer Modal */}
            {customerModalOpen && (
                <Modal open title={`${t('Select / Quick-Add Customer')} (F3)`} onClose={() => setCustomerModalOpen(false)}>
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Field label={t('Search & Select Customer')}>
                                <Input
                                    autoFocus
                                    value={customerSearch}
                                    onChange={(e) => setCustomerSearch(e.target.value)}
                                    placeholder={t('Type customer name or phone...')}
                                />
                            </Field>
                            <div className="max-h-40 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-surface">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCustomerId('');
                                        setCustomerModalOpen(false);
                                        focusSearch();
                                    }}
                                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-brand-50/60 ${customerId === '' ? 'bg-brand-50 font-bold text-brand-700' : 'text-ink'}`}
                                >
                                    <span>{isPharmacy ? t('Walk-in Patient') : t('Walk-in customer')}</span>
                                    {customerId === '' && <span>✓</span>}
                                </button>
                                {catalog.customers
                                    .filter((c) => {
                                        const q = customerSearch.trim().toLowerCase();
                                        if (!q) return true;
                                        return (c.name || '').toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q);
                                    })
                                    .slice(0, 20)
                                    .map((c) => (
                                        <button
                                            key={c.id}
                                            type="button"
                                            onClick={() => {
                                                setCustomerId(String(c.id));
                                                setCustomerModalOpen(false);
                                                focusSearch();
                                            }}
                                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-brand-50/60 ${String(customerId) === String(c.id) ? 'bg-brand-50 font-bold text-brand-700' : 'text-ink'}`}
                                        >
                                            <span className="truncate">
                                                <b>{c.name}</b> {c.phone ? `· ${c.phone}` : ''}
                                            </span>
                                            {Number(c.balance) > 0 && <span className="shrink-0 font-semibold text-saffron-700">Due {num(c.balance)}</span>}
                                        </button>
                                    ))}
                            </div>
                        </div>

                        <form onSubmit={submitQuickCustomer} className="space-y-3 rounded-xl border border-line bg-paper/50 p-3.5">
                            <div className="text-xs font-extrabold uppercase tracking-wider text-ink-soft">{t('Or Quick-Add New Customer')}</div>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <Field label={t('Customer Name')}>
                                    <Input
                                        required
                                        value={quickCust.name}
                                        onChange={(e) => setQuickCust({ ...quickCust, name: e.target.value })}
                                        placeholder="e.g. Kasun Perera"
                                    />
                                </Field>
                                <Field label={t('Phone (WhatsApp / Loyalty)')}>
                                    <Input
                                        value={quickCust.phone}
                                        onChange={(e) => setQuickCust({ ...quickCust, phone: e.target.value })}
                                        placeholder="0771234567"
                                    />
                                </Field>
                            </div>
                            {has('credit_ledger') && (
                                <Field label={t('Credit Limit (Optional LKR)')}>
                                    <Input
                                        type="number"
                                        min="0"
                                        value={quickCust.credit_limit}
                                        onChange={(e) => setQuickCust({ ...quickCust, credit_limit: e.target.value })}
                                        placeholder="0"
                                    />
                                </Field>
                            )}
                            <div className="flex justify-end gap-2 pt-1">
                                <Button variant="secondary" onClick={() => setCustomerModalOpen(false)}>
                                    {t('Close')}
                                </Button>
                                <Button type="submit" disabled={quickCustBusy || !quickCust.name.trim()}>
                                    {quickCustBusy ? t('Saving…') : t('Save & Select Customer')}
                                </Button>
                            </div>
                        </form>
                    </div>
                </Modal>
            )}

            {/* Alt+L: Frosted Counter Lock Screen Overlay (Preserves Cart) */}
            {screenLocked && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
                    <form
                        onSubmit={submitUnlock}
                        className="modal-pop w-full max-w-sm rounded-3xl border border-white/15 bg-surface p-6 text-center shadow-2xl"
                    >
                        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-600 text-2xl text-white shadow-lg">
                            🔒
                        </div>
                        <h2 className="mt-4 text-lg font-extrabold text-ink">{t('Counter Terminal Locked')}</h2>
                        <p className="mt-1 text-xs text-ink-soft">
                            {t('Active bill (:count items · :total) is safely preserved.', {
                                count: cart.length,
                                total: money(totals.total, currency),
                            })}
                        </p>
                        <div className="mt-4 text-left">
                            <Field label={t('Enter Counter PIN or Manager PIN')} error={lockError}>
                                <Input
                                    type="password"
                                    inputMode="numeric"
                                    autoFocus
                                    maxLength={10}
                                    value={lockPin}
                                    onChange={(e) => setLockPin(e.target.value)}
                                    placeholder="••••"
                                    className="h-12 text-center font-mono text-xl tracking-[0.4em]"
                                />
                            </Field>
                        </div>
                        <Button type="submit" variant="primary" size="lg" className="mt-4 w-full" disabled={lockBusy || !lockPin.trim()}>
                            {lockBusy ? t('Verifying…') : `${t('Unlock Terminal')} (Enter)`}
                        </Button>
                        <div className="mt-3 text-[11px] text-ink-soft">
                            {t('Signed in as')}: <span className="font-semibold text-ink">{auth?.user?.name}</span>
                        </div>
                    </form>
                </div>
            )}

            {/* Multi-Industry Pickers Restored */}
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
                                    {money(entry.total, currency)}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </Modal>
            )}

            {/* Active Drug-Allergy Clinical Contraindication Blocker Modal */}
            {allergyWarning && (
                <Modal open title={`⚠ ${t('CLINICAL ALLERGY CONTRAINDICATION')}`} onClose={() => setAllergyWarning(null)}>
                    <div className="space-y-4">
                        <div className="rounded-xl border border-danger-600/30 bg-danger-50 p-3.5 text-sm font-medium text-danger-600">
                            {allergyWarning.reason}
                        </div>
                        <p className="text-xs text-ink-soft">
                            {t('Dispensing this medicine may trigger a severe allergic reaction. Verify with the prescribing doctor or choose a safe alternative.')}
                        </p>
                        <div className="flex flex-wrap justify-end gap-2">
                            <Button variant="secondary" onClick={() => setAllergyWarning(null)}>
                                {t('Cancel (Do Not Add)')}
                            </Button>
                            {allergyWarning.product.generic_name && (
                                <Button
                                    variant="secondary"
                                    onClick={() => {
                                        const prod = allergyWarning.product;
                                        setAllergyWarning(null);
                                        openSubstitutes(prod);
                                    }}
                                >
                                    {t('Check Substitutes')}
                                </Button>
                            )}
                            <Button
                                variant="danger"
                                onClick={() => {
                                    const { product, options } = allergyWarning;
                                    setAllergyWarning(null);
                                    addLine(product, { ...options, ignoreAllergy: true });
                                }}
                            >
                                {t('Pharmacist Override')}
                            </Button>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Cashier >5% Discount Manager PIN Approval Modal */}
            {pinModalOpen && (
                <Modal open title={t('Manager PIN Required (>5% Discount)')} onClose={() => setPinModalOpen(false)}>
                    <form
                        className="space-y-3"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!discountPin.trim()) return;
                            setPinModalOpen(false);
                            initiatePayment();
                        }}
                    >
                        <p className="text-sm text-ink-soft">
                            {t('Discounts above 5% require Manager or Owner PIN approval (default demo PIN: 1234).')}
                        </p>
                        <Field label={t('Manager PIN')}>
                            <Input
                                type="password"
                                inputMode="numeric"
                                autoFocus
                                value={discountPin}
                                onChange={(e) => setDiscountPin(e.target.value)}
                                placeholder="••••"
                            />
                        </Field>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="secondary" onClick={() => setPinModalOpen(false)}>{t('Cancel')}</Button>
                            <Button type="submit" disabled={!discountPin.trim()}>{t('Approve & Continue')}</Button>
                        </div>
                    </form>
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
                                        <span className="tabular text-sm font-bold text-brand-700">{money(sub.mrp_per_unit, currency)}</span>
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
                    currency={currency}
                    t={t}
                    creditEnabled={has('credit_ledger')}
                    onPay={checkout}
                    onClose={() => setPaying(false)}
                />
            )}

            {/* Receipt, A4 Invoice & Trilingual Dosage Label Print Modal */}
            {receipt && (
                <Modal open wide title={`${t('Sale complete')} · ${receipt.invoice_no}`} onClose={() => (setReceipt(null), focusSearch())}>
                    {Number(receipt.change) > 0 && (
                        <div className="mb-4 rounded-xl bg-brand-50 p-3 text-center">
                            <div className="text-xs text-brand-700">{t('Change')}</div>
                            <div className="tabular text-3xl font-bold text-brand-700">{money(receipt.change, currency)}</div>
                        </div>
                    )}

                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex flex-wrap rounded-xl border border-line bg-paper p-0.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setPrintMode('receipt');
                                    setReceiptLayout(Number(tenant?.receipt_width) === 58 ? 'thermal_58' : 'thermal_80');
                                }}
                                className={`rounded-lg px-3 py-1 text-xs font-semibold ${printMode === 'receipt' && receiptLayout !== 'a4' ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft'}`}
                            >
                                {t('Thermal Receipt')}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setPrintMode('receipt');
                                    setReceiptLayout('a4');
                                }}
                                className={`rounded-lg px-3 py-1 text-xs font-semibold ${printMode === 'receipt' && receiptLayout === 'a4' ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft'}`}
                            >
                                📄 {t('A4 Invoice')}
                            </button>
                            {isPharmacy && (
                                <button
                                    type="button"
                                    onClick={() => setPrintMode('labels')}
                                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${printMode === 'labels' ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft'}`}
                                >
                                    {t('Dosage Labels (50×30mm)')}
                                </button>
                            )}
                            {showWarranty && !isPharmacy && (
                                <button
                                    type="button"
                                    onClick={() => setPrintMode('warranty')}
                                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${printMode === 'warranty' ? 'bg-surface text-ink shadow-xs' : 'text-ink-soft'}`}
                                >
                                    🛡 {t('Warranty Certificate')}
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {isPharmacy && printMode === 'labels' && (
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
                            {auth?.user?.is_owner && (
                                <Link
                                    href="/settings/shop"
                                    className="rounded-lg border border-line bg-paper px-2.5 py-1 text-[11px] font-semibold text-ink-soft hover:border-brand-500 hover:text-brand-700"
                                >
                                    ⚙ {t('Customize Heading')}
                                </Link>
                            )}
                        </div>
                    </div>

                    <div className="max-h-[48vh] overflow-y-auto rounded-lg border border-line bg-paper p-4">
                        {printMode === 'warranty' ? (
                            <WarrantyCertificate sale={receipt} />
                        ) : printMode === 'labels' ? (
                            <DosageLabels sale={receipt} locale={labelLocale} />
                        ) : (
                            <div className={receiptLayout === 'a4' ? 'origin-top-left scale-[0.72] w-[794px]' : 'origin-top scale-[0.75]'} style={{ marginBottom: '-25%' }}>
                                <Receipt forPrint sale={receipt} tenant={tenant} dictionary={translations} locale={locale} layoutOverride={receiptLayout} />
                            </div>
                        )}
                    </div>

                    <PrintPortal>
                        {printMode === 'warranty' ? (
                            <WarrantyCertificate sale={receipt} />
                        ) : printMode === 'labels' ? (
                            <DosageLabels sale={receipt} locale={labelLocale} />
                        ) : (
                            <Receipt forPrint sale={receipt} tenant={tenant} dictionary={translations} locale={locale} layoutOverride={receiptLayout} />
                        )}
                    </PrintPortal>

                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-50/70 p-2.5">
                        <Input
                            value={waPhone}
                            onChange={(e) => setWaPhone(e.target.value)}
                            placeholder={t('Customer WhatsApp (e.g. 0771234567) — optional')}
                            className="h-9 flex-1 bg-white text-xs"
                        />
                        <a
                            href={buildSaleWhatsAppUrl(receipt, tenant, waPhone)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
                        >
                            💬 {t('Send Bill on WhatsApp')}
                        </a>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                        <Button variant="secondary" className="flex-1" onClick={() => triggerPrint('receipt')}>
                            {receiptLayout === 'a4' ? t('Print A4 Invoice') : t('Print Receipt')}
                        </Button>
                        {isPharmacy && (
                            <Button variant="accent" className="flex-1" onClick={() => triggerPrint('labels')}>
                                {t('Print Dosage Labels')}
                            </Button>
                        )}
                        {showWarranty && !isPharmacy && (
                            <Button variant="dark" className="flex-1" onClick={() => triggerPrint('warranty')}>
                                🛡 {t('Print Warranty Certificate')}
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

function VariantPicker({ product, t, tr, onPick, onClose }) {
    return (
        <Modal open wide title={tr(product.name)} onClose={onClose}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(product.variants ?? []).map((variant) => (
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
    const available = (product.serials ?? []).filter((serial) => !taken.includes(serial));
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
            {product.warranty_months > 0 && (
                <p className="mt-3 text-xs text-ink-soft">
                    {t('Warranty')}: {product.warranty_months} {t('months')}
                </p>
            )}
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
    const methodMeta = {
        cash: { label: t('Cash'), icon: '💵' },
        card: { label: t('Card'), icon: '💳' },
        qr: { label: t('QR'), icon: '📱' },
        bank: { label: t('Bank'), icon: '🏦' },
        cheque: { label: t('Cheque'), icon: '🧾' },
        credit: { label: t('Credit'), icon: '📒' },
    };
    const quickCash = [
        ...new Set([
            total,
            Math.ceil(total / 100) * 100,
            Math.ceil(total / 500) * 500,
            Math.ceil(total / 1000) * 1000,
            2000,
            5000,
            10000,
        ]),
    ]
        .filter((amount) => amount >= total)
        .slice(0, 6);

    const setTender = (index, changes) => setTenders((current) => current.map((tender, i) => (i === index ? { ...tender, ...changes } : tender)));

    const submit = async () => {
        setBusy(true);
        await onPay(tenders.filter((tender) => Number(tender.amount) > 0).map((tender) => ({ ...tender, amount: Number(tender.amount) })));
        setBusy(false);
    };

    return (
        <Modal open title={t('Payment')} onClose={onClose}>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!busy && remaining <= 0.001) submit();
                }}
            >
                <div className="mb-4 rounded-2xl bg-paper p-3 text-center">
                    <div className="text-xs font-semibold uppercase tracking-wider text-ink-soft">{t('Amount due')}</div>
                    <div className="tabular mt-0.5 text-3xl font-black text-ink">{money(total, currency)}</div>
                </div>

                {/* 1-Tap Tactile Payment Method Selector */}
                {tenders.length === 1 && (
                    <div className="mb-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                        {methods.map((m) => {
                            const active = tenders[0]?.method === m;
                            return (
                                <button
                                    key={m}
                                    type="button"
                                    onClick={() => setTender(0, { method: m, amount: total })}
                                    className={`flex flex-col items-center justify-center rounded-xl border py-2 text-[11px] font-bold transition ${
                                        active
                                            ? 'border-brand-600 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20'
                                            : 'border-line bg-surface text-ink-soft hover:bg-paper'
                                    }`}
                                >
                                    <span className="text-base">{methodMeta[m].icon}</span>
                                    <span>{methodMeta[m].label}</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {tenders.map((tender, index) => (
                    <div key={index} className="mb-2 space-y-1.5">
                        <div className="flex gap-2">
                            <Select value={tender.method} onChange={(e) => setTender(index, { method: e.target.value })} className="w-28">
                                {methods.map((method) => (
                                    <option key={method} value={method}>
                                        {methodMeta[method].label}
                                    </option>
                                ))}
                            </Select>
                            <Input
                                type="number"
                                min="0"
                                step="any"
                                className="tabular flex-1 text-right text-base font-bold"
                                value={tender.amount}
                                onChange={(e) => setTender(index, { amount: e.target.value })}
                                autoFocus={index === 0}
                            />
                            {tenders.length > 1 && (
                                <Button variant="ghost" onClick={() => setTenders((current) => current.filter((_, i) => i !== index))} aria-label={t('Remove')}>
                                    ✕
                                </Button>
                            )}
                        </div>
                        {tender.method === 'cheque' && (
                            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-2">
                                <Input
                                    placeholder={t('Cheque #')}
                                    value={tender.cheque_no || ''}
                                    onChange={(e) => setTender(index, { cheque_no: e.target.value, reference: e.target.value })}
                                    className="h-8 text-xs"
                                    required
                                />
                                <Input
                                    placeholder={t('Bank Name')}
                                    value={tender.bank_name || ''}
                                    onChange={(e) => setTender(index, { bank_name: e.target.value })}
                                    className="h-8 text-xs"
                                    required
                                />
                                <Input
                                    type="date"
                                    value={tender.cheque_date || new Date().toISOString().slice(0, 10)}
                                    onChange={(e) => setTender(index, { cheque_date: e.target.value })}
                                    className="h-8 text-xs"
                                    required
                                />
                            </div>
                        )}
                    </div>
                ))}

                <div className="mb-3 flex flex-wrap gap-1.5">
                    {quickCash.map((amount, idx) => (
                        <Button key={amount} size="sm" variant={idx === 0 ? 'primary' : 'secondary'} onClick={() => setTenders([{ method: 'cash', amount, reference: '' }])}>
                            {idx === 0 ? `${t('Exact')} (${num(amount)})` : num(amount)}
                        </Button>
                    ))}
                    <Button size="sm" variant="ghost" onClick={() => setTenders((current) => [...current, { method: 'card', amount: Math.max(0, remaining), reference: '' }])}>
                        + {t('Split payment')}
                    </Button>
                </div>

                {tenders.some((tender) => tender.method === 'credit') && !customer && <p className="mb-2 text-sm text-danger-600">{t('Select a customer for credit sales.')}</p>}

                <div className="tabular flex justify-between rounded-xl bg-paper px-3.5 py-2.5 text-sm">
                    <span>{remaining > 0 ? t('Remaining') : t('Change')}</span>
                    <span className={`font-extrabold ${remaining > 0 ? 'text-danger-600' : 'text-brand-700'}`}>{money(Math.abs(remaining), currency)}</span>
                </div>

                <Button type="submit" variant="accent" size="lg" className="mt-4 w-full" disabled={busy || remaining > 0.001}>
                    {busy ? t('Processing…') : `${t('Complete sale')} (Enter)`}
                </Button>
            </form>
        </Modal>
    );
}
