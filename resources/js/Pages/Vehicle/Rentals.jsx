import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

const VEHICLE_TYPE_META = {
    car: { label: 'Car / Sedan', icon: '🚗' },
    suv: { label: 'SUV / Jeep', icon: '🚙' },
    van: { label: 'Van / KDH', icon: '🚐' },
    cab: { label: 'Cab / Pickup', icon: '🛻' },
    bike: { label: 'Bike / Scooter', icon: '🏍' },
    three_wheeler: { label: 'Three-Wheeler', icon: '🛺' },
    lorry: { label: 'Lorry / Truck', icon: '🚚' },
    bus: { label: 'Bus / Rosa', icon: '🚌' },
    tractor: { label: 'Tractor', icon: '🚜' },
    other: { label: 'Other', icon: '🚘' },
};

const VEHICLE_TYPES = Object.keys(VEHICLE_TYPE_META);
const FUEL_TYPES = ['petrol', 'diesel', 'hybrid', 'electric'];
const QUICK_DURATIONS = [1, 2, 3, 5, 7, 14, 30];

const RENTAL_STATUS_TONES = {
    active: 'brand',
    reserved: 'info',
    returned: 'neutral',
    cancelled: 'danger',
};
const FLEET_STATUS_TONES = {
    available: 'brand',
    rented: 'warn',
    maintenance: 'danger',
};

function todayIso() {
    return new Date().toISOString().slice(0, 10);
}

function addDaysToDate(dateStr, days) {
    const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
    if (Number.isNaN(base.getTime())) return todayIso();
    base.setDate(base.getDate() + Math.max(1, Number(days) || 1));
    return base.toISOString().slice(0, 10);
}

function diffDaysBetween(startStr, endStr) {
    if (!startStr || !endStr) return 1;
    const s = new Date(`${startStr}T00:00:00`);
    const e = new Date(`${endStr}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
    return Math.max(1, Math.round((e - s) / 86400000) || 1);
}

function buildRentalWhatsApp(rental, shopName, currency) {
    const raw = String(rental.customer_phone || '').replace(/\D/g, '');
    const phone = raw.startsWith('0') ? `94${raw.slice(1)}` : raw.startsWith('94') ? raw : raw ? `94${raw}` : '';
    const lines = [
        `*${shopName || 'ALTRIX AUTO RENTALS'}*`,
        `Vehicle Rental Agreement: *${rental.rental_no}*`,
        `Vehicle: *${rental.vehicle?.registration_no || ''} ${rental.vehicle?.make_model || ''}*`,
        `Customer: ${rental.customer_name}`,
        `Period: ${rental.start_date} → ${rental.actual_return_date || rental.expected_return_date} (${rental.rental_days} days)`,
        `Total: ${money(rental.total_amount, currency)} | Advance: ${money(rental.advance_paid, currency)}`,
        `Balance Due: *${money(rental.balance_due, currency)}*`,
        rental.security_deposit > 0 ? `Refundable Deposit: ${money(rental.security_deposit, currency)}` : null,
        `Status: ${String(rental.status || '').toUpperCase()}`,
    ].filter(Boolean);
    return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export default function Rentals({ vehicles = [], rentals = [], customers = [], stats = {}, filters = {}, needsMigration = false }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency ?? 'LKR';

    const [tab, setTab] = useState('rentals');
    const [statusFilter, setStatusFilter] = useState(filters?.status || '');
    const [typeFilter, setTypeFilter] = useState('');
    const [search, setSearch] = useState(filters?.search || '');

    const [vehicleModal, setVehicleModal] = useState(false);
    const [editingVehicle, setEditingVehicle] = useState(null);
    const [rentalModal, setRentalModal] = useState(false);
    const [returningRental, setReturningRental] = useState(null);

    const vehicleForm = useForm({
        registration_no: '',
        make_model: '',
        vehicle_type: 'car',
        fuel_type: 'petrol',
        transmission: 'auto',
        color: '',
        year: new Date().getFullYear(),
        daily_rate: 8500,
        extra_km_rate: 85,
        km_limit_per_day: 100,
        deposit_amount: 25000,
        odometer_km: 0,
        status: 'available',
        insurance_expiry: '',
        revenue_license_expiry: '',
        notes: '',
    });

    const rentalForm = useForm({
        vehicle_id: '',
        customer_id: '',
        customer_name: '',
        customer_phone: '',
        customer_nic: '',
        driving_license_no: '',
        start_date: todayIso(),
        rental_days: 2,
        expected_return_date: addDaysToDate(todayIso(), 2),
        start_odometer_km: 0,
        daily_rate: 0,
        extra_km_rate: 0,
        km_limit_per_day: 100,
        security_deposit: 0,
        advance_paid: 0,
        status: 'active',
        notes: '',
    });

    const returnForm = useForm({
        actual_return_date: todayIso(),
        end_odometer_km: 0,
        damage_charge: 0,
        notes: '',
    });

    const availableVehicles = useMemo(() => vehicles.filter((v) => v.status === 'available'), [vehicles]);

    const filteredVehicles = useMemo(() => {
        if (!typeFilter) return vehicles;
        return vehicles.filter((v) => v.vehicle_type === typeFilter);
    }, [vehicles, typeFilter]);

    const filteredRentals = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rentals.filter((r) => {
            if (statusFilter && r.status !== statusFilter) return false;
            if (typeFilter && r.vehicle?.vehicle_type !== typeFilter) return false;
            if (!q) return true;
            return (
                (r.rental_no || '').toLowerCase().includes(q) ||
                (r.customer_name || '').toLowerCase().includes(q) ||
                (r.customer_phone || '').toLowerCase().includes(q) ||
                (r.customer_nic || '').toLowerCase().includes(q) ||
                (r.vehicle?.registration_no || '').toLowerCase().includes(q) ||
                (r.vehicle?.make_model || '').toLowerCase().includes(q)
            );
        });
    }, [rentals, statusFilter, typeFilter, search]);

    const openAddVehicle = () => {
        setEditingVehicle(null);
        vehicleForm.reset();
        vehicleForm.clearErrors();
        setVehicleModal(true);
    };

    const openEditVehicle = (v) => {
        setEditingVehicle(v);
        vehicleForm.clearErrors();
        vehicleForm.setData({
            registration_no: v.registration_no || '',
            make_model: v.make_model || '',
            vehicle_type: v.vehicle_type || 'car',
            fuel_type: v.fuel_type || 'petrol',
            transmission: v.transmission || 'auto',
            color: v.color || '',
            year: v.year || new Date().getFullYear(),
            daily_rate: v.daily_rate || 0,
            extra_km_rate: v.extra_km_rate || 0,
            km_limit_per_day: v.km_limit_per_day || 100,
            deposit_amount: v.deposit_amount || 0,
            odometer_km: v.odometer_km || 0,
            status: v.status || 'available',
            insurance_expiry: v.insurance_expiry || '',
            revenue_license_expiry: v.revenue_license_expiry || '',
            notes: v.notes || '',
        });
        setVehicleModal(true);
    };

    const submitVehicle = (e) => {
        e.preventDefault();
        if (editingVehicle) {
            vehicleForm.put(`/vehicle/fleet/${editingVehicle.id}`, {
                preserveScroll: true,
                onSuccess: () => setVehicleModal(false),
            });
        } else {
            vehicleForm.post('/vehicle/fleet', {
                preserveScroll: true,
                onSuccess: () => setVehicleModal(false),
            });
        }
    };

    const pickVehicleForRental = (v) => {
        if (!v) return;
        rentalForm.setData((prev) => ({
            ...prev,
            vehicle_id: String(v.id),
            start_odometer_km: v.odometer_km || 0,
            daily_rate: v.daily_rate || 0,
            extra_km_rate: v.extra_km_rate || 0,
            km_limit_per_day: v.km_limit_per_day || 100,
            security_deposit: v.deposit_amount || 0,
        }));
    };

    const setDaysAndReturnDate = (daysVal) => {
        const days = Math.max(1, parseInt(daysVal, 10) || 1);
        rentalForm.setData((prev) => ({
            ...prev,
            rental_days: days,
            expected_return_date: addDaysToDate(prev.start_date, days),
        }));
    };

    const openNewRental = (preselectedVehicle = null) => {
        rentalForm.reset();
        rentalForm.clearErrors();
        const target = preselectedVehicle || availableVehicles[0] || vehicles[0];
        const start = todayIso();
        const defaultDays = 2;
        if (target) {
            rentalForm.setData({
                vehicle_id: String(target.id),
                customer_id: '',
                customer_name: '',
                customer_phone: '',
                customer_nic: '',
                driving_license_no: '',
                start_date: start,
                rental_days: defaultDays,
                expected_return_date: addDaysToDate(start, defaultDays),
                start_odometer_km: target.odometer_km || 0,
                daily_rate: target.daily_rate || 0,
                extra_km_rate: target.extra_km_rate || 0,
                km_limit_per_day: target.km_limit_per_day || 100,
                security_deposit: target.deposit_amount || 0,
                advance_paid: 0,
                status: 'active',
                notes: '',
            });
        }
        setRentalModal(true);
    };

    const submitRental = (e) => {
        e.preventDefault();
        rentalForm.post('/vehicle/rentals', {
            preserveScroll: true,
            onSuccess: () => setRentalModal(false),
        });
    };

    const openReturnModal = (r) => {
        setReturningRental(r);
        returnForm.clearErrors();
        returnForm.setData({
            actual_return_date: todayIso(),
            end_odometer_km: Number(r.start_odometer_km || 0) + Number(r.km_limit_per_day || 100),
            damage_charge: 0,
            notes: r.notes || '',
        });
    };

    const returnPreview = useMemo(() => {
        if (!returningRental) return null;
        const diffDays = diffDaysBetween(returningRental.start_date, returnForm.data.actual_return_date || todayIso());
        const driven = Math.max(0, Number(returnForm.data.end_odometer_km || 0) - Number(returningRental.start_odometer_km || 0));
        const allowed = diffDays * Number(returningRental.km_limit_per_day || 0);
        const extraKm = allowed > 0 ? Math.max(0, driven - allowed) : 0;
        const extraKmCharge = extraKm * Number(returningRental.extra_km_rate || 0);
        const baseCharge = diffDays * Number(returningRental.daily_rate || 0);
        const damage = Number(returnForm.data.damage_charge || 0);
        const total = baseCharge + extraKmCharge + damage;
        const balance = Math.max(0, total - Number(returningRental.advance_paid || 0));
        return { diffDays, driven, allowed, extraKm, extraKmCharge, baseCharge, total, balance };
    }, [returningRental, returnForm.data]);

    const submitReturn = (e) => {
        e.preventDefault();
        if (!returningRental) return;
        returnForm.post(`/vehicle/rentals/${returningRental.id}/return`, {
            preserveScroll: true,
            onSuccess: () => setReturningRental(null),
        });
    };

    const activeDaysCount = Math.max(1, Number(rentalForm.data.rental_days || 1));
    const estimatedRentalTotal = activeDaysCount * Number(rentalForm.data.daily_rate || 0);
    const estimatedBalance = Math.max(0, estimatedRentalTotal - Number(rentalForm.data.advance_paid || 0));

    return (
        <>
            <Head title={t('Vehicle Fleet & Rentals')} />

            <TechHero
                eyebrow={t('AUTOMOTIVE & RENT-A-CAR SUITE')}
                title={t('Vehicle Fleet & Rental Agreements')}
                subtitle={t('Track available vehicles by type, daily & extra-KM rates, rental days, refundable deposits, odometer returns, and 1-click POS billing.')}
                accent="sky"
                stats={[
                    { label: t('Total Fleet'), value: stats.total_fleet ?? 0 },
                    { label: t('Available Now'), value: stats.available ?? 0, tone: 'text-emerald-300' },
                    { label: t('Currently Rented'), value: stats.rented ?? 0, tone: 'text-amber-300' },
                    { label: t('Active Deposits'), value: money(stats.active_deposits ?? 0, currency), tone: 'text-sky-300' },
                ]}
            >
                <Button variant="secondary" onClick={openAddVehicle}>
                    + {t('Add Vehicle')}
                </Button>
                <Button variant="accent" onClick={() => openNewRental()} disabled={vehicles.length === 0}>
                    🚗 + {t('New Rental Booking')}
                </Button>
            </TechHero>

            {needsMigration && (
                <div className="mb-4 rounded-2xl border border-saffron-500/40 bg-saffron-100 p-4 text-sm font-semibold text-saffron-700">
                    {t('Vehicle rental database tables are not migrated yet. Run')} <code className="rounded bg-white px-1.5 py-0.5 font-mono">php artisan migrate</code>.
                </div>
            )}

            {/* Tabs + Search */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-line bg-white p-1 shadow-xs">
                    <button
                        type="button"
                        onClick={() => setTab('rentals')}
                        className={`rounded-lg px-4 py-2 text-xs font-bold transition ${tab === 'rentals' ? 'bg-brand-600 text-white shadow-xs' : 'text-ink-soft hover:text-ink'}`}
                    >
                        {t('Rental Bookings')} ({rentals.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('fleet')}
                        className={`rounded-lg px-4 py-2 text-xs font-bold transition ${tab === 'fleet' ? 'bg-brand-600 text-white shadow-xs' : 'text-ink-soft hover:text-ink'}`}
                    >
                        {t('Vehicle Fleet')} ({vehicles.length})
                    </button>
                </div>

                {tab === 'rentals' && (
                    <div className="flex flex-wrap items-center gap-2">
                        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 w-36 text-xs">
                            <option value="">{t('All Statuses')}</option>
                            <option value="active">{t('Active')}</option>
                            <option value="reserved">{t('Reserved')}</option>
                            <option value="returned">{t('Returned')}</option>
                            <option value="cancelled">{t('Cancelled')}</option>
                        </Select>
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('Search RNT-, plate, customer, NIC...')}
                            className="h-9 w-64"
                        />
                    </div>
                )}
            </div>

            {/* Vehicle Type Filter Pills */}
            <div className="mb-5 flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                    type="button"
                    onClick={() => setTypeFilter('')}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                        typeFilter === '' ? 'bg-slate-900 text-white shadow-xs' : 'border border-line bg-white text-ink-soft hover:text-ink'
                    }`}
                >
                    {t('All Types')} ({tab === 'fleet' ? vehicles.length : rentals.length})
                </button>
                {VEHICLE_TYPES.map((vt) => {
                    const meta = VEHICLE_TYPE_META[vt];
                    const count =
                        tab === 'fleet'
                            ? vehicles.filter((v) => v.vehicle_type === vt).length
                            : rentals.filter((r) => r.vehicle?.vehicle_type === vt).length;
                    return (
                        <button
                            key={vt}
                            type="button"
                            onClick={() => setTypeFilter(typeFilter === vt ? '' : vt)}
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                                typeFilter === vt
                                    ? 'bg-sky-600 text-white shadow-xs'
                                    : 'border border-line bg-white text-ink-soft hover:border-sky-500/40 hover:text-ink'
                            }`}
                        >
                            <span>{meta.icon}</span>
                            <span>{t(meta.label)}</span>
                            {count > 0 && <span className="rounded-full bg-black/10 px-1.5 text-[10px] font-bold">{count}</span>}
                        </button>
                    );
                })}
            </div>

            {/* TAB 1: RENTAL AGREEMENTS */}
            {tab === 'rentals' && (
                <Card className="overflow-hidden" padded={false}>
                    {filteredRentals.length === 0 ? (
                        <div className="p-6 text-center">
                            <Empty>
                                {vehicles.length === 0
                                    ? t('No vehicles in your fleet yet. Add a vehicle first to start renting.')
                                    : t('No rental bookings match the selected filters.')}
                            </Empty>
                            <div className="pb-6">
                                {vehicles.length === 0 ? (
                                    <Button variant="primary" onClick={openAddVehicle}>
                                        + {t('Add First Vehicle')}
                                    </Button>
                                ) : (
                                    <Button variant="accent" onClick={() => openNewRental()}>
                                        🚗 + {t('New Rental Booking')}
                                    </Button>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                    <tr>
                                        <th className="px-4 py-3">{t('Rental / Vehicle')}</th>
                                        <th className="px-4 py-3">{t('Customer & License')}</th>
                                        <th className="px-4 py-3">{t('Days & Odometer')}</th>
                                        <th className="px-4 py-3 text-right">{t('Total / Balance')}</th>
                                        <th className="px-4 py-3">{t('Status')}</th>
                                        <th className="px-4 py-3 text-right">{t('Actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {filteredRentals.map((r) => {
                                        const typeMeta = VEHICLE_TYPE_META[r.vehicle?.vehicle_type] || VEHICLE_TYPE_META.other;
                                        return (
                                            <tr key={r.id} className="hover:bg-paper/40">
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-mono text-xs font-extrabold text-brand-700">{r.rental_no}</span>
                                                        <span className="rounded-full bg-paper px-2 py-0.5 text-[10px] font-semibold text-ink-soft ring-1 ring-line">
                                                            {typeMeta.icon} {typeMeta.label}
                                                        </span>
                                                    </div>
                                                    <div className="mt-0.5 font-bold text-ink">{r.vehicle?.registration_no}</div>
                                                    <div className="text-xs text-ink-soft">{r.vehicle?.make_model}</div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-semibold text-ink">{r.customer_name}</div>
                                                    <div className="text-xs text-ink-soft">
                                                        {r.customer_phone || '—'} {r.customer_nic ? `· NIC ${r.customer_nic}` : ''}
                                                    </div>
                                                    {r.driving_license_no && <div className="text-[11px] text-ink-soft">DL: {r.driving_license_no}</div>}
                                                </td>
                                                <td className="px-4 py-3 text-xs">
                                                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
                                                        <span>
                                                            {r.start_date} → {r.actual_return_date || r.expected_return_date}
                                                        </span>
                                                        <Badge tone="info">{r.rental_days} {t('days')}</Badge>
                                                        {r.days_remaining !== null && r.days_remaining !== undefined && (
                                                            <Badge tone={r.days_remaining < 0 ? 'danger' : r.days_remaining === 0 ? 'warn' : 'brand'}>
                                                                {r.days_remaining < 0
                                                                    ? `${t('Overdue')} ${Math.abs(r.days_remaining)}d`
                                                                    : r.days_remaining === 0
                                                                      ? t('Due Today')
                                                                      : `${r.days_remaining} ${t('days left')}`}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="tabular mt-0.5 text-ink-soft">
                                                        KM: {num(r.start_odometer_km, 0)} {r.end_odometer_km ? `→ ${num(r.end_odometer_km, 0)}` : `(${r.km_limit_per_day} km/d)`}
                                                    </div>
                                                    {r.security_deposit > 0 && (
                                                        <div className="text-[11px] font-medium text-sky-700">
                                                            {t('Deposit')}: {money(r.security_deposit, currency)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="tabular px-4 py-3 text-right">
                                                    <div className="font-bold text-ink">{money(r.total_amount, currency)}</div>
                                                    <div className="text-[11px] text-ink-soft">
                                                        {t('Adv')}: {money(r.advance_paid, currency)} ·{' '}
                                                        <span className={r.balance_due > 0 && !r.sale_id ? 'font-bold text-saffron-700' : 'text-brand-700'}>
                                                            {r.sale_id ? `${t('Paid')} (${r.invoice_no})` : `${t('Due')}: ${money(r.balance_due, currency)}`}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <Badge tone={RENTAL_STATUS_TONES[r.status] || 'neutral'}>{r.status}</Badge>
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="flex flex-wrap justify-end gap-1.5">
                                                        {(r.status === 'active' || r.status === 'reserved') && (
                                                            <Button size="sm" variant="primary" onClick={() => openReturnModal(r)}>
                                                                {t('Return')}
                                                            </Button>
                                                        )}
                                                        {!r.sale_id && r.status !== 'cancelled' && (
                                                            <Button size="sm" variant="accent" href={`/pos?rental=${r.id}`}>
                                                                {t('Bill in POS')}
                                                            </Button>
                                                        )}
                                                        {r.customer_phone && (
                                                            <a
                                                                href={buildRentalWhatsApp(r, tenant?.name, currency)}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex h-8 items-center rounded-xl border border-emerald-600/30 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                                                            >
                                                                WhatsApp
                                                            </a>
                                                        )}
                                                        {(r.status === 'active' || r.status === 'reserved') && !r.sale_id && (
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => router.post(`/vehicle/rentals/${r.id}/cancel`, {}, { preserveScroll: true })}
                                                            >
                                                                {t('Cancel')}
                                                            </Button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>
            )}

            {/* TAB 2: VEHICLE FLEET REGISTRY */}
            {tab === 'fleet' && (
                <div>
                    {filteredVehicles.length === 0 ? (
                        <Card className="text-center">
                            <Empty>{t('No vehicles added yet. Add cars, vans, cabs, three-wheelers, bikes, or lorries with daily & extra-KM rates.')}</Empty>
                            <Button variant="primary" onClick={openAddVehicle}>
                                + {t('Add Vehicle')}
                            </Button>
                        </Card>
                    ) : (
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {filteredVehicles.map((v) => {
                                const meta = VEHICLE_TYPE_META[v.vehicle_type] || VEHICLE_TYPE_META.other;
                                return (
                                    <Card key={v.id} className="flex flex-col justify-between">
                                        <div>
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-extrabold tracking-wider text-amber-300">
                                                            {v.registration_no}
                                                        </span>
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-sky-500/20">
                                                            {meta.icon} {t(meta.label)}
                                                        </span>
                                                    </div>
                                                    <h3 className="mt-2 text-base font-extrabold text-ink">{v.make_model}</h3>
                                                    <div className="mt-0.5 text-xs capitalize text-ink-soft">
                                                        {v.fuel_type} · {v.transmission} {v.year ? `· ${v.year}` : ''}
                                                    </div>
                                                </div>
                                                <Badge tone={FLEET_STATUS_TONES[v.status] || 'neutral'}>{v.status}</Badge>
                                            </div>

                                            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-paper p-3 text-xs">
                                                <div>
                                                    <div className="text-ink-soft">{t('Daily Rate')}</div>
                                                    <div className="tabular font-extrabold text-brand-700">{money(v.daily_rate, currency)}</div>
                                                </div>
                                                <div>
                                                    <div className="text-ink-soft">{t('Deposit')}</div>
                                                    <div className="tabular font-bold text-ink">{money(v.deposit_amount, currency)}</div>
                                                </div>
                                                <div>
                                                    <div className="text-ink-soft">{t('Free KM / Extra')}</div>
                                                    <div className="tabular font-semibold text-ink">
                                                        {v.km_limit_per_day} km · +{num(v.extra_km_rate)}/km
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-ink-soft">{t('Odometer')}</div>
                                                    <div className="tabular font-semibold text-ink">{num(v.odometer_km, 0)} km</div>
                                                </div>
                                            </div>

                                            {(v.insurance_expiry || v.revenue_license_expiry) && (
                                                <div className="mt-2.5 flex flex-wrap gap-2 text-[11px] text-ink-soft">
                                                    {v.insurance_expiry && <span>🛡 Ins: {v.insurance_expiry}</span>}
                                                    {v.revenue_license_expiry && <span>📄 Rev Lic: {v.revenue_license_expiry}</span>}
                                                </div>
                                            )}
                                        </div>

                                        <div className="mt-4 flex items-center justify-end gap-2 border-t border-line/70 pt-3">
                                            <Button size="sm" variant="secondary" onClick={() => openEditVehicle(v)}>
                                                {t('Edit')}
                                            </Button>
                                            {v.status === 'available' && (
                                                <Button size="sm" variant="primary" onClick={() => openNewRental(v)}>
                                                    {t('Rent Now')} →
                                                </Button>
                                            )}
                                        </div>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* Add / Edit Vehicle Modal */}
            <Modal open={vehicleModal} wide onClose={() => setVehicleModal(false)} title={editingVehicle ? `${t('Edit Vehicle')}: ${editingVehicle.registration_no}` : t('Add Vehicle to Fleet')}>
                <form onSubmit={submitVehicle} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field label={t('Registration / Plate No')} error={vehicleForm.errors.registration_no}>
                            <Input value={vehicleForm.data.registration_no} onChange={(e) => vehicleForm.setData('registration_no', e.target.value)} placeholder="WP CAB-4582" required />
                        </Field>
                        <Field label={t('Make & Model')} error={vehicleForm.errors.make_model} className="sm:col-span-2">
                            <Input value={vehicleForm.data.make_model} onChange={(e) => vehicleForm.setData('make_model', e.target.value)} placeholder="Toyota Aqua G-Grade 2018" required />
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                        <Field label={t('Vehicle Type')}>
                            <Select value={vehicleForm.data.vehicle_type} onChange={(e) => vehicleForm.setData('vehicle_type', e.target.value)}>
                                {VEHICLE_TYPES.map((vt) => (
                                    <option key={vt} value={vt}>
                                        {VEHICLE_TYPE_META[vt].icon} {t(VEHICLE_TYPE_META[vt].label)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Fuel')}>
                            <Select value={vehicleForm.data.fuel_type} onChange={(e) => vehicleForm.setData('fuel_type', e.target.value)}>
                                {FUEL_TYPES.map((ft) => (
                                    <option key={ft} value={ft}>{ft}</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Transmission')}>
                            <Select value={vehicleForm.data.transmission} onChange={(e) => vehicleForm.setData('transmission', e.target.value)}>
                                <option value="auto">Automatic</option>
                                <option value="manual">Manual</option>
                            </Select>
                        </Field>
                        <Field label={t('Status')}>
                            <Select value={vehicleForm.data.status} onChange={(e) => vehicleForm.setData('status', e.target.value)}>
                                <option value="available">Available</option>
                                <option value="rented">Rented</option>
                                <option value="maintenance">Maintenance</option>
                            </Select>
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                        <Field label={t('Daily Rate (LKR)')} error={vehicleForm.errors.daily_rate}>
                            <Input type="number" min="0" value={vehicleForm.data.daily_rate} onChange={(e) => vehicleForm.setData('daily_rate', e.target.value)} required />
                        </Field>
                        <Field label={t('Extra KM Rate (LKR)')}>
                            <Input type="number" min="0" value={vehicleForm.data.extra_km_rate} onChange={(e) => vehicleForm.setData('extra_km_rate', e.target.value)} />
                        </Field>
                        <Field label={t('Free KM / Day')}>
                            <Input type="number" min="0" value={vehicleForm.data.km_limit_per_day} onChange={(e) => vehicleForm.setData('km_limit_per_day', e.target.value)} />
                        </Field>
                        <Field label={t('Security Deposit')}>
                            <Input type="number" min="0" value={vehicleForm.data.deposit_amount} onChange={(e) => vehicleForm.setData('deposit_amount', e.target.value)} />
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                        <Field label={t('Odometer (KM)')}>
                            <Input type="number" min="0" value={vehicleForm.data.odometer_km} onChange={(e) => vehicleForm.setData('odometer_km', e.target.value)} />
                        </Field>
                        <Field label={t('Year')}>
                            <Input type="number" min="1970" max="2035" value={vehicleForm.data.year} onChange={(e) => vehicleForm.setData('year', e.target.value)} />
                        </Field>
                        <Field label={t('Insurance Expiry')}>
                            <Input type="date" value={vehicleForm.data.insurance_expiry} onChange={(e) => vehicleForm.setData('insurance_expiry', e.target.value)} />
                        </Field>
                        <Field label={t('Revenue License Expiry')}>
                            <Input type="date" value={vehicleForm.data.revenue_license_expiry} onChange={(e) => vehicleForm.setData('revenue_license_expiry', e.target.value)} />
                        </Field>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setVehicleModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={vehicleForm.processing}>{editingVehicle ? t('Save Changes') : t('Add Vehicle')}</Button>
                    </div>
                </form>
            </Modal>

            {/* New Vehicle Rental Booking Modal (with Rental Days + Date Two-Way Sync) */}
            <Modal open={rentalModal} wide onClose={() => setRentalModal(false)} title={t('New Vehicle Rental Agreement')}>
                <form onSubmit={submitRental} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Select Vehicle')} error={rentalForm.errors.vehicle_id}>
                            <Select
                                value={rentalForm.data.vehicle_id}
                                onChange={(e) => {
                                    const chosen = vehicles.find((v) => String(v.id) === e.target.value);
                                    pickVehicleForRental(chosen);
                                }}
                                required
                            >
                                <option value="">{t('Choose vehicle...')}</option>
                                {vehicles.map((v) => {
                                    const m = VEHICLE_TYPE_META[v.vehicle_type] || VEHICLE_TYPE_META.other;
                                    return (
                                        <option key={v.id} value={v.id}>
                                            {m.icon} {v.registration_no} — {v.make_model} ({m.label} · {v.status} · {num(v.daily_rate)}/d)
                                        </option>
                                    );
                                })}
                            </Select>
                        </Field>
                        <Field label={t('Existing Customer (Optional)')}>
                            <Select
                                value={rentalForm.data.customer_id}
                                onChange={(e) => {
                                    const cust = customers.find((c) => String(c.id) === e.target.value);
                                    rentalForm.setData((prev) => ({
                                        ...prev,
                                        customer_id: e.target.value,
                                        customer_name: cust ? cust.name : prev.customer_name,
                                        customer_phone: cust?.phone || prev.customer_phone,
                                        customer_nic: cust?.nic_no || prev.customer_nic,
                                    }));
                                }}
                            >
                                <option value="">{t('Walk-in / Enter manually')}</option>
                                {customers.map((c) => (
                                    <option key={c.id} value={c.id}>{c.name} {c.phone ? `(${c.phone})` : ''}</option>
                                ))}
                            </Select>
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                        <Field label={t('Customer Name')} error={rentalForm.errors.customer_name} className="sm:col-span-2">
                            <Input value={rentalForm.data.customer_name} onChange={(e) => rentalForm.setData('customer_name', e.target.value)} required />
                        </Field>
                        <Field label={t('Phone (WhatsApp)')}>
                            <Input value={rentalForm.data.customer_phone} onChange={(e) => rentalForm.setData('customer_phone', e.target.value)} placeholder="0771234567" />
                        </Field>
                        <Field label={t('NIC No')}>
                            <Input value={rentalForm.data.customer_nic} onChange={(e) => rentalForm.setData('customer_nic', e.target.value)} placeholder="199512345678" />
                        </Field>
                    </div>

                    {/* Prominent Rental Days + Start/Return Dates */}
                    <div className="rounded-2xl border border-line bg-paper/60 p-3.5">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-soft">
                                {t('Rental Days')} & {t('Duration')}
                            </span>
                            <div className="flex flex-wrap gap-1">
                                {QUICK_DURATIONS.map((d) => (
                                    <button
                                        key={d}
                                        type="button"
                                        onClick={() => setDaysAndReturnDate(d)}
                                        className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition ${
                                            Number(rentalForm.data.rental_days) === d
                                                ? 'bg-brand-600 text-white shadow-2xs'
                                                : 'border border-line bg-white text-ink-soft hover:text-ink'
                                        }`}
                                    >
                                        {d === 7 ? '7d (1w)' : d === 30 ? '30d (1m)' : `${d}d`}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-4">
                            <Field label={t('Rental Days')} error={rentalForm.errors.rental_days}>
                                <Input
                                    type="number"
                                    min="1"
                                    max="3650"
                                    value={rentalForm.data.rental_days}
                                    onChange={(e) => setDaysAndReturnDate(e.target.value)}
                                    className="tabular font-extrabold text-brand-700"
                                    required
                                />
                            </Field>
                            <Field label={t('Start Date')} error={rentalForm.errors.start_date}>
                                <Input
                                    type="date"
                                    value={rentalForm.data.start_date}
                                    onChange={(e) => {
                                        const nextStart = e.target.value;
                                        rentalForm.setData((prev) => ({
                                            ...prev,
                                            start_date: nextStart,
                                            expected_return_date: addDaysToDate(nextStart, prev.rental_days),
                                        }));
                                    }}
                                    required
                                />
                            </Field>
                            <Field label={t('Expected Return')} error={rentalForm.errors.expected_return_date}>
                                <Input
                                    type="date"
                                    value={rentalForm.data.expected_return_date}
                                    onChange={(e) => {
                                        const nextEnd = e.target.value;
                                        rentalForm.setData((prev) => ({
                                            ...prev,
                                            expected_return_date: nextEnd,
                                            rental_days: diffDaysBetween(prev.start_date, nextEnd),
                                        }));
                                    }}
                                    required
                                />
                            </Field>
                            <Field label={t('Driving License No')}>
                                <Input value={rentalForm.data.driving_license_no} onChange={(e) => rentalForm.setData('driving_license_no', e.target.value)} placeholder="B4589120" />
                            </Field>
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-5">
                        <Field label={t('Daily Rate (LKR)')}>
                            <Input type="number" min="0" value={rentalForm.data.daily_rate} onChange={(e) => rentalForm.setData('daily_rate', e.target.value)} required />
                        </Field>
                        <Field label={t('Start KM')}>
                            <Input type="number" min="0" value={rentalForm.data.start_odometer_km} onChange={(e) => rentalForm.setData('start_odometer_km', e.target.value)} />
                        </Field>
                        <Field label={t('Security Deposit')}>
                            <Input type="number" min="0" value={rentalForm.data.security_deposit} onChange={(e) => rentalForm.setData('security_deposit', e.target.value)} />
                        </Field>
                        <Field label={t('Advance Paid')}>
                            <Input type="number" min="0" value={rentalForm.data.advance_paid} onChange={(e) => rentalForm.setData('advance_paid', e.target.value)} />
                        </Field>
                        <Field label={t('Booking Status')}>
                            <Select value={rentalForm.data.status} onChange={(e) => rentalForm.setData('status', e.target.value)}>
                                <option value="active">{t('Active (Out)')}</option>
                                <option value="reserved">{t('Reserved')}</option>
                            </Select>
                        </Field>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-4 py-2.5 text-sm font-bold text-brand-700">
                        <span>
                            {t('Total Rental')} ({activeDaysCount} {t('days')} × {num(rentalForm.data.daily_rate)})
                        </span>
                        <div className="tabular flex items-center gap-4">
                            <span>{money(estimatedRentalTotal, currency)}</span>
                            <span className="text-xs text-ink-soft">
                                {t('Balance Due')}: <b className="text-ink">{money(estimatedBalance, currency)}</b>
                            </span>
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setRentalModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={rentalForm.processing}>{t('Create Rental Agreement')}</Button>
                    </div>
                </form>
            </Modal>

            {/* Vehicle Return & Extra KM Calculator Modal */}
            <Modal open={Boolean(returningRental)} onClose={() => setReturningRental(null)} title={`${t('Return Vehicle')} · ${returningRental?.rental_no || ''}`}>
                {returningRental && returnPreview && (
                    <form onSubmit={submitReturn} className="space-y-3">
                        <div className="rounded-xl bg-paper p-3 text-xs">
                            <div className="font-bold text-ink">{returningRental.vehicle?.registration_no} — {returningRental.vehicle?.make_model}</div>
                            <div className="mt-0.5 text-ink-soft">
                                {t('Start')}: {returningRental.start_date} · {t('Start KM')}: {num(returningRental.start_odometer_km, 0)}
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label={t('Actual Return Date')} error={returnForm.errors.actual_return_date}>
                                <Input type="date" value={returnForm.data.actual_return_date} onChange={(e) => returnForm.setData('actual_return_date', e.target.value)} required />
                            </Field>
                            <Field label={t('End Odometer (KM)')} error={returnForm.errors.end_odometer_km}>
                                <Input type="number" min={returningRental.start_odometer_km} value={returnForm.data.end_odometer_km} onChange={(e) => returnForm.setData('end_odometer_km', e.target.value)} required />
                            </Field>
                        </div>

                        <Field label={t('Damage / Late / Cleaning Charge (LKR)')}>
                            <Input type="number" min="0" value={returnForm.data.damage_charge} onChange={(e) => returnForm.setData('damage_charge', e.target.value)} />
                        </Field>

                        <div className="tabular space-y-1 rounded-xl border border-brand-500/25 bg-brand-50/60 p-3 text-xs">
                            <div className="flex justify-between">
                                <span>{t('Rental Days')} ({returnPreview.diffDays}d)</span>
                                <span className="font-semibold">{money(returnPreview.baseCharge, currency)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>{t('Extra KM')} ({returnPreview.driven} driven / {returnPreview.allowed} free → +{returnPreview.extraKm} km)</span>
                                <span className="font-semibold">{money(returnPreview.extraKmCharge, currency)}</span>
                            </div>
                            <div className="flex justify-between border-t border-brand-500/20 pt-1.5 text-sm font-extrabold text-brand-700">
                                <span>{t('Final Balance Due (after advance)')}</span>
                                <span>{money(returnPreview.balance, currency)}</span>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="secondary" onClick={() => setReturningRental(null)}>{t('Cancel')}</Button>
                            <Button type="submit" disabled={returnForm.processing}>{t('Confirm Return & Release Vehicle')}</Button>
                        </div>
                    </form>
                )}
            </Modal>
        </>
    );
}
