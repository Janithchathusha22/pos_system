import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import OnlineOrderAlert from '../Components/OnlineOrderAlert';
import { useT } from '../lib/i18n';
import { getIndustryTheme } from '../lib/industryTheme';

export function LanguageSwitcher({ compact = false }) {
    const { locale, locales } = usePage().props;
    const short = { en: 'EN', si: 'සිං', ta: 'தமி' };
    return (
        <div className="inline-flex rounded-full border border-line bg-[#f4f7f6] p-0.5" role="group" aria-label="Language">
            {Object.keys(locales ?? {}).map((code) => (
                <button
                    key={code}
                    type="button"
                    lang={code}
                    onClick={() => router.post('/locale', { locale: code }, { preserveScroll: true, preserveState: true })}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        locale === code ? 'bg-brand-600 text-white shadow-xs' : 'text-ink-soft hover:text-ink'
                    }`}
                >
                    {compact ? short[code] : short[code]}
                </button>
            ))}
        </div>
    );
}

function NavIcon({ name, active }) {
    const cls = `size-[18px] shrink-0 transition ${active ? 'text-brand-600' : 'text-ink-soft/80 group-hover:text-ink'}`;
    switch (name) {
        case 'dashboard':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z" />
                </svg>
            );
        case 'pos':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="3" y="4" width="18" height="12" rx="2" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2 20h20M7 8h4m-4 3h2m6-3h2" />
                </svg>
            );
        case 'pc':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="4" y="3" width="16" height="18" rx="2" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h8M8 11h8m-4 5h.01" />
                </svg>
            );
        case 'repair':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2-2 2.5-2.5z" />
                </svg>
            );
        case 'shield':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v6c0 4.8-3 8.2-7 9.8C8 20.2 5 16.8 5 12V6l7-3zm-2.5 9l2 2 3.5-4" />
                </svg>
            );
        case 'rx':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 3h6l1 4H8l1-4zM6 7h12v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7zm6 4v6m-3-3h6" />
                </svg>
            );
        case 'sales':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 3h10a2 2 0 0 1 2 2v16l-3-2-2 2-2-2-2 2-3-2V5a2 2 0 0 1 2-2zm2 5h6m-6 4h6m-6 4h4" />
                </svg>
            );
        case 'users':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <circle cx="9" cy="8" r="3.5" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 19c0-3 2.7-5.5 6-5.5s6 2.5 6 5.5M16 5.5a3 3 0 0 1 0 5.8M18 14c2 .5 3.5 2.2 3.5 4.5" />
                </svg>
            );
        case 'shift':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <circle cx="12" cy="12" r="8.5" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5V12l3 2" />
                </svg>
            );
        case 'box':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm0 9l8-4.5M12 12v9m0-9L4 7.5" />
                </svg>
            );
        case 'truck':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h11v10H3V6zm11 3h4l3 3v4h-7V9z" />
                    <circle cx="7.5" cy="18" r="2" />
                    <circle cx="17.5" cy="18" r="2" />
                </svg>
            );
        case 'chart':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 19h16M7 16v-5m5 5V7m5 9v-3" />
                </svg>
            );
        case 'settings':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <circle cx="12" cy="12" r="3" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
            );
        case 'clinic':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3m-11 0h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm7 4v5m-2.5-2.5h5" />
                </svg>
            );
        case 'salon':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <circle cx="6.5" cy="7.5" r="2.5" />
                    <circle cx="6.5" cy="16.5" r="2.5" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.7 9.2L20 18M8.7 14.8L20 6" />
                </svg>
            );
        default:
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="4" y="4" width="16" height="16" rx="3" />
                </svg>
            );
    }
}

function navigation(t, features, isManager, isOwner) {
    const has = (feature) => features.includes(feature);
    const isPharmacy = has('pharmacy');
    const isComputer = has('computer');
    const isClinic = has('clinic');
    const isSalon = has('salon');

    if (isComputer) {
        return [
            { label: t('Dashboard'), href: '/dashboard', match: '/dashboard', icon: 'dashboard' },
            { label: t('POS Terminal'), href: '/pos', match: '/pos', exact: true, icon: 'pos' },
            { label: t('Custom PC Builder'), href: '/computer/pc-builder', match: '/computer/pc-builder', icon: 'pc' },
            { label: t('Repair Jobs'), href: '/computer/repairs', match: '/computer/repairs', icon: 'repair' },
            { label: t('Warranty & RMA'), href: '/computer/warranties', match: '/computer/warranties', icon: 'shield' },
            { label: t('Sales'), href: '/pos/sales', match: '/pos/sales', icon: 'sales' },
            { label: t('Shipping & Dispatch'), href: '/shipping', match: '/shipping', icon: 'truck' },
            { label: t('Customers'), href: '/pos/customers', match: '/pos/customers', icon: 'users' },
            { label: t('Shift'), href: '/pos/shift', match: '/pos/shift', icon: 'shift' },
            { label: t('Cashiers & Shortcuts'), href: '/pos/cashiers', match: '/pos/cashiers', icon: 'users' },

            isManager && { section: t('Inventory & Branches') },
            isManager && { label: t('Connected Branches'), href: '/branches/network', match: '/branches/network', icon: 'dashboard' },
            isManager && { label: t('Components & Products'), href: '/inventory/products', match: '/inventory/products', icon: 'box' },
            isManager && { label: t('Manufacturing & Assembly'), href: '/manufacturing', match: '/manufacturing', icon: 'repair' },
            isManager && { label: t('Reorder Planner'), href: '/inventory/reorder', match: '/inventory/reorder', icon: 'chart' },
            isManager && { label: t('Suppliers'), href: '/inventory/suppliers', match: '/inventory/suppliers', icon: 'truck' },
            isManager && { label: t('Goods Received (GRN)'), href: '/inventory/grns', match: '/inventory/grns', icon: 'box' },
            isManager && { label: t('Serials & Stock'), href: '/inventory/stock', match: '/inventory/stock', icon: 'shield' },
            isManager && { label: t('Barcode Stickers'), href: '/inventory/barcodes', match: '/inventory/barcodes', icon: 'sales' },

            { section: t('Finance & Reports') },
            { label: t('Daily Sales'), href: '/reports/daily-sales', match: '/reports/daily-sales', icon: 'chart' },
            isManager && { label: t('Dues & Credit Control'), href: '/finance/dues', match: '/finance/dues', icon: 'users' },
            isManager && { label: t('PDC Cheques'), href: '/finance/cheques', match: '/finance/cheques', icon: 'sales' },
            isManager && { label: t('Expenses & Cashbook'), href: '/finance/expenses', match: '/finance/expenses', icon: 'sales' },
            isManager && { label: t('Profit Margin'), href: '/reports/profit-margin', match: '/reports/profit-margin', icon: 'chart' },
            isManager && { label: t('Supplier Payables'), href: '/reports/supplier-payables', match: '/reports/supplier-payables', icon: 'chart' },

            isManager && { section: t('Settings') },
            isManager && { label: t('Invoice Customizer'), href: '/settings/invoice-customizer', match: '/settings/invoice-customizer', icon: 'sales' },
            isManager && { label: t('Invoice Designs'), href: '/invoice-designs', match: '/invoice-designs', icon: 'sales' },
            isManager && { label: t('Shop Settings'), href: '/settings/shop', match: '/settings/shop', icon: 'settings' },
            isOwner && { label: t('Owner Audit Trail'), href: '/settings/audit-log', match: '/settings/audit-log', icon: 'shield' },
            isOwner && { label: t('SMS Gateway'), href: '/settings/sms', match: '/settings/sms', icon: 'settings' },
            isManager && { label: t('Users'), href: '/settings/users', match: '/settings/users', icon: 'users' },
        ].filter(Boolean);
    }

    if (isPharmacy) {
        return [
            { label: t('Dashboard'), href: '/dashboard', match: '/dashboard', icon: 'dashboard' },
            { label: t('POS Terminal'), href: '/pos', match: '/pos', exact: true, icon: 'pos' },
            isClinic && { label: t('Doctor Channeling'), href: '/clinic/channeling', match: '/clinic/channeling', icon: 'clinic' },
            isClinic && { label: t('Consultations'), href: '/clinic/consultations', match: '/clinic/consultations', icon: 'rx' },
            { label: t('Sales'), href: '/pos/sales', match: '/pos/sales', icon: 'sales' },
            { label: t('Prescriptions (Rx)'), href: '/pharmacy/prescriptions', match: '/pharmacy/prescriptions', icon: 'rx' },
            { label: t('Doctors'), href: '/pharmacy/doctors', match: '/pharmacy/doctors', icon: 'users' },
            { label: t('Patients / Customers'), href: '/pos/customers', match: '/pos/customers', icon: 'users' },
            { label: t('Shipping & Dispatch'), href: '/shipping', match: '/shipping', icon: 'truck' },
            { label: t('Shift'), href: '/pos/shift', match: '/pos/shift', icon: 'shift' },
            { label: t('Cashiers & Shortcuts'), href: '/pos/cashiers', match: '/pos/cashiers', icon: 'users' },

            isManager && { section: t('Inventory & Branches') },
            isManager && { label: t('Connected Branches'), href: '/branches/network', match: '/branches/network', icon: 'dashboard' },
            isManager && { label: t('Medicines'), href: '/inventory/products', match: '/inventory/products', icon: 'rx' },
            isManager && { label: t('Reorder Planner'), href: '/inventory/reorder', match: '/inventory/reorder', icon: 'chart' },
            isManager && { label: t('Suppliers'), href: '/inventory/suppliers', match: '/inventory/suppliers', icon: 'truck' },
            isManager && { label: t('Goods Received (GRN)'), href: '/inventory/grns', match: '/inventory/grns', icon: 'box' },
            isManager && { label: t('Batch & Expiry'), href: '/inventory/stock', match: '/inventory/stock', icon: 'shield' },
            isManager && { label: t('Barcode Stickers'), href: '/inventory/barcodes', match: '/inventory/barcodes', icon: 'sales' },
            isManager && { label: t('Supplier Returns'), href: '/inventory/returns', match: '/inventory/returns', icon: 'truck' },

            { section: t('Finance & Reports') },
            { label: t('Daily Sales'), href: '/reports/daily-sales', match: '/reports/daily-sales', icon: 'chart' },
            isManager && { label: t('Dues & Credit Control'), href: '/finance/dues', match: '/finance/dues', icon: 'users' },
            isManager && { label: t('PDC Cheques'), href: '/finance/cheques', match: '/finance/cheques', icon: 'sales' },
            isManager && { label: t('Expenses & Cashbook'), href: '/finance/expenses', match: '/finance/expenses', icon: 'sales' },
            { label: t('Controlled Drugs Register'), href: '/reports/controlled-drugs', match: '/reports/controlled-drugs', icon: 'shield' },
            { label: t('Batch Expiry Report'), href: '/reports/batch-expiry', match: '/reports/batch-expiry', icon: 'chart' },
            isManager && { label: t('Profit Margin'), href: '/reports/profit-margin', match: '/reports/profit-margin', icon: 'chart' },
            isManager && { label: t('Supplier Payables'), href: '/reports/supplier-payables', match: '/reports/supplier-payables', icon: 'chart' },

            isManager && { section: t('Settings') },
            isManager && { label: t('Invoice Customizer'), href: '/settings/invoice-customizer', match: '/settings/invoice-customizer', icon: 'sales' },
            isManager && { label: t('Invoice Designs'), href: '/invoice-designs', match: '/invoice-designs', icon: 'sales' },
            isManager && { label: t('Shop Settings'), href: '/settings/shop', match: '/settings/shop', icon: 'settings' },
            isOwner && { label: t('Owner Audit Trail'), href: '/settings/audit-log', match: '/settings/audit-log', icon: 'shield' },
            isOwner && { label: t('SMS Gateway'), href: '/settings/sms', match: '/settings/sms', icon: 'settings' },
            isManager && { label: t('Users'), href: '/settings/users', match: '/settings/users', icon: 'users' },
        ].filter(Boolean);
    }

    return [
        { label: t('Dashboard'), href: '/dashboard', match: '/dashboard', icon: 'dashboard' },
        { label: t('POS Terminal'), href: '/pos', match: '/pos', exact: true, icon: 'pos' },
        isClinic && { label: t('Doctor Channeling'), href: '/clinic/channeling', match: '/clinic/channeling', icon: 'clinic' },
        isClinic && { label: t('Consultations'), href: '/clinic/consultations', match: '/clinic/consultations', icon: 'rx' },
        isSalon && { label: t('Salon Appointments'), href: '/salon/appointments', match: '/salon/appointments', icon: 'salon' },
        has('gym') && { label: t('Gym Members'), href: '/gym/members', match: '/gym/members', icon: 'users' },
        has('gym') && { label: t('Schedules & Classes'), href: '/gym/schedules', match: '/gym/schedules', icon: 'shift' },
        has('gym') && { label: t('IoT Fingerprint'), href: '/gym/iot', match: '/gym/iot', icon: 'shield' },
        has('vehicle_rental') && { label: t('Vehicle Rentals'), href: '/vehicle/rentals', match: '/vehicle/rentals', icon: 'truck' },
        has('tables') && { label: t('Tables'), href: '/ops/tables', match: '/ops/tables', icon: 'pc' },
        has('kitchen') && { label: t('Kitchen Display'), href: '/ops/kitchen', match: '/ops/kitchen', icon: 'box' },
        { label: t('Sales'), href: '/pos/sales', match: '/pos/sales', icon: 'sales' },
        { label: t('Shipping & Dispatch'), href: '/shipping', match: '/shipping', icon: 'truck' },
        { label: t('Shift'), href: '/pos/shift', match: '/pos/shift', icon: 'shift' },
        { label: t('Cashiers & Shortcuts'), href: '/pos/cashiers', match: '/pos/cashiers', icon: 'users' },
        { label: t('Customers'), href: '/pos/customers', match: '/pos/customers', icon: 'users' },
        isManager && { section: t('Inventory & Branches') },
        isManager && { label: t('Connected Branches'), href: '/branches/network', match: '/branches/network', icon: 'dashboard' },
        isManager && { label: t('Products'), href: '/inventory/products', match: '/inventory/products', icon: 'box' },
        isManager && { label: t('Manufacturing & Assembly'), href: '/manufacturing', match: '/manufacturing', icon: 'repair' },
        isManager && { label: t('Reorder Planner'), href: '/inventory/reorder', match: '/inventory/reorder', icon: 'chart' },
        isManager && { label: t('Suppliers'), href: '/inventory/suppliers', match: '/inventory/suppliers', icon: 'truck' },
        isManager && { label: t('Goods Received'), href: '/inventory/grns', match: '/inventory/grns', icon: 'box' },
        isManager && { label: t('Stock & Expiry'), href: '/inventory/stock', match: '/inventory/stock', icon: 'shield' },
        isManager && { label: t('Barcode Stickers'), href: '/inventory/barcodes', match: '/inventory/barcodes', icon: 'sales' },
        { section: t('Finance & Reports') },
        { label: t('Daily Sales'), href: '/reports/daily-sales', match: '/reports/daily-sales', icon: 'chart' },
        isManager && { label: t('Dues & Credit Control'), href: '/finance/dues', match: '/finance/dues', icon: 'users' },
        isManager && { label: t('PDC Cheques'), href: '/finance/cheques', match: '/finance/cheques', icon: 'sales' },
        isManager && { label: t('Expenses & Cashbook'), href: '/finance/expenses', match: '/finance/expenses', icon: 'sales' },
        isManager && { label: t('Profit Margin'), href: '/reports/profit-margin', match: '/reports/profit-margin', icon: 'chart' },
        isManager && { section: t('Settings') },
        isManager && { label: t('Invoice Customizer'), href: '/settings/invoice-customizer', match: '/settings/invoice-customizer', icon: 'sales' },
        isManager && { label: t('Invoice Designs'), href: '/invoice-designs', match: '/invoice-designs', icon: 'sales' },
        isManager && { label: t('Shop Settings'), href: '/settings/shop', match: '/settings/shop', icon: 'settings' },
        isOwner && { label: t('Owner Audit Trail'), href: '/settings/audit-log', match: '/settings/audit-log', icon: 'shield' },
        isOwner && { label: t('SMS Gateway'), href: '/settings/sms', match: '/settings/sms', icon: 'settings' },
            isManager && { label: t('Users'), href: '/settings/users', match: '/settings/users', icon: 'users' },
    ].filter(Boolean);
}

function adminNavigation(t) {
    return [
        { label: t('Shops & Subscriptions'), href: '/admin/shops', match: '/admin/shops', icon: 'dashboard' },
        { label: t('Super Admins'), href: '/admin/admins', match: '/admin/admins', icon: 'users' },
        { label: t('SMS Gateway'), href: '/admin/sms', match: '/admin/sms', icon: 'settings' },
        { label: t('Invoice Designs'), href: '/admin/invoice-designs', match: '/admin/invoice-designs', icon: 'sales' },
        { label: t('Uber Eats & PickMe'), href: '/admin/delivery', match: '/admin/delivery', icon: 'truck' },
        { label: t('Bank Account'), href: '/admin/bank-account', match: '/admin/bank-account', icon: 'sales' },
        { label: t('Invoice Studio'), href: '/admin/invoice-studio', match: '/admin/invoice-studio', icon: 'sales' },
    ];
}

/** Puts Online Orders under Sales, only in branches that a super admin gave permission. */
function withOnlineOrders(items, deliveryPlatforms, t) {
    if (deliveryPlatforms.length === 0) return items;
    const link = { label: t('Online Orders'), href: '/online-orders', match: '/online-orders', icon: 'truck' };
    return items.flatMap((item) => (item.href === '/pos/sales' ? [item, link] : [item]));
}

/** Hides links to modules the super admin removed, and section titles left without links. */
function allowedItems(items, blockedPaths) {
    const isBlocked = (href) => blockedPaths.some((path) => href === path || href.startsWith(`${path}/`));
    const visible = items.filter((item) => item.section || !isBlocked(item.href));
    return visible.filter((item, index) => !item.section || (visible[index + 1] && !visible[index + 1].section));
}

function ShopBanners({ notices, daysLeft, canDismiss, t }) {
    return (
        <>
            {daysLeft !== null && daysLeft >= 0 && daysLeft <= 5 && (
                <div className="border-b border-saffron-500/25 bg-saffron-100 px-4 py-2 text-sm font-semibold text-saffron-700 lg:px-6" role="status">
                    {daysLeft === 0 ? t('Your subscription ends today.') : `${t('Your subscription is ending. Days left')}: ${daysLeft}.`}{' '}
                    {t('Please complete your monthly payment.')}
                </div>
            )}
            {notices.map((notice) => (
                <div key={notice.id} className="flex items-start justify-between gap-3 border-b border-danger-600/20 bg-danger-50 px-4 py-2 text-sm text-danger-600 lg:px-6" role="alert">
                    <span className="whitespace-pre-line font-semibold">{notice.message}</span>
                    {canDismiss && (
                        <button type="button" className="shrink-0 text-xs font-bold underline" onClick={() => router.post(`/settings/notices/${notice.id}/dismiss`, {}, { preserveScroll: true })}>
                            {t('Close')}
                        </button>
                    )}
                </div>
            ))}
        </>
    );
}

function initialsOf(name) {
    if (!name) return 'AX';
    return name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('');
}

export default function AppLayout({ children, fullBleed = false }) {
    const { auth, tenant, branch, branches, flash, blockedPaths = [], deliveryPlatforms = [], subscriptionDaysLeft = null, notices = [], url } = { ...usePage().props, url: usePage().url };
    const { t } = useT();
    const [menuOpen, setMenuOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [toast, setToast] = useState(null);
    const isPlatformAdmin = Boolean(auth?.user?.is_super_admin && !auth?.user?.has_shop);
    const items = isPlatformAdmin
        ? adminNavigation(t)
        : allowedItems(withOnlineOrders(navigation(t, tenant?.features ?? [], auth?.user?.is_manager, auth?.user?.is_owner), deliveryPlatforms, t), blockedPaths);
    const path = url.split('?')[0];

    useEffect(() => {
        if (flash?.success || flash?.error) {
            setToast(flash.success ? { tone: 'ok', text: flash.success } : { tone: 'error', text: flash.error });
            const timer = setTimeout(() => setToast(null), 3500);
            return () => clearTimeout(timer);
        }
        return undefined;
    }, [flash]);

    useEffect(() => setMenuOpen(false), [url]);

    const handleBack = () => {
        if (typeof window !== 'undefined' && window.history.length > 1) {
            window.history.back();
        } else {
            router.visit('/dashboard');
        }
    };

    useEffect(() => {
        const onKey = (event) => {
            if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'Backspace')) {
                event.preventDefault();
                handleBack();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const handleLogout = (event) => {
        event?.preventDefault();
        if (loggingOut) return;
        setLoggingOut(true);
        router.post(
            '/logout',
            {},
            {
                preserveState: false,
                preserveScroll: false,
                replace: true,
                onError: () => {
                    window.location.href = '/logout';
                },
                onHttpException: () => {
                    window.location.href = '/logout';
                    return false;
                },
                onNetworkError: () => {
                    window.location.href = '/logout';
                    return false;
                },
                onFinish: () => setLoggingOut(false),
            },
        );
    };

    const industryTheme = getIndustryTheme(tenant?.industry);
    const industryLabel = t(industryTheme.label || tenant?.industry || '');
    const firstName = auth?.user?.name?.split(' ')[0] ?? '';

    return (
        <div className="min-h-screen bg-[#f3f6f5] lg:grid lg:grid-cols-[248px_1fr]">
            <aside
                className={`fixed inset-y-0 left-0 z-40 w-[248px] flex-col border-r border-line/80 bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen ${menuOpen ? 'flex' : 'hidden'}`}
            >
                <div className="border-b border-line/70 px-4 py-4">
                    <div className="flex items-center gap-2.5">
                        <span className={`flex size-9 items-center justify-center rounded-xl bg-gradient-to-br ${industryTheme.gradient} text-sm shadow-sm`}>
                            {industryTheme.icon}
                        </span>
                        <div className="min-w-0">
                            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-brand-600">ALTRIX POS</div>
                            <div className="truncate text-sm font-extrabold text-ink">{tenant?.name ?? t('Super Admin')}</div>
                        </div>
                    </div>
                    {industryLabel && !isPlatformAdmin && (
                        <div className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ring-1 ring-inset ${industryTheme.pill}`}>
                            <span className={`size-1.5 rounded-full ${industryTheme.dot}`} />
                            {industryLabel}
                        </div>
                    )}
                </div>

                <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
                    {items.map((item, index) => {
                        if (item.section) {
                            return (
                                <div key={index} className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-wider text-ink-soft/65">
                                    {item.section}
                                </div>
                            );
                        }
                        const active = item.exact ? path === item.match : path.startsWith(item.match);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                                    active
                                        ? `${industryTheme.activeNav} font-bold`
                                        : 'text-ink-soft hover:bg-[#f3f6f5] hover:text-ink'
                                }`}
                            >
                                <NavIcon name={item.icon} active={active} />
                                <span className="truncate">{item.label}</span>
                            </Link>
                        );
                    })}
                </nav>

                <div className="space-y-1.5 border-t border-line/70 p-3">
                    {auth?.user?.is_super_admin && !isPlatformAdmin && (
                        <Link
                            href="/admin/shops"
                            className={`flex w-full items-center justify-center gap-2 rounded-xl border border-violet-500/25 px-3 py-1.5 text-xs font-bold transition ${
                                path.startsWith('/admin')
                                    ? 'bg-violet-600 text-white'
                                    : 'bg-violet-50/70 text-violet-700 hover:bg-violet-100'
                            }`}
                        >
                            <span>🛡</span>
                            <span>{t('SaaS Admin')}</span>
                        </Link>
                    )}
                    {auth?.user?.is_manager && (
                        <Link
                            href="/register"
                            className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand-500/30 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-100"
                        >
                            <span>+</span>
                            <span>{t('Create Shop')}</span>
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-ink-soft transition hover:bg-danger-50 hover:text-danger-600 disabled:opacity-50"
                    >
                        <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
                        </svg>
                        <span>{loggingOut ? `${t('Log out')}…` : t('Log out')}</span>
                    </button>
                </div>
            </aside>
            {menuOpen && <div className="fixed inset-0 z-30 bg-ink/30 lg:hidden" onClick={() => setMenuOpen(false)} />}

            <div className="flex min-w-0 flex-col">
                <header className="sticky top-0 z-20 flex h-15 items-center gap-3 border-b border-line/80 bg-surface/95 px-4 backdrop-blur lg:px-6">
                    <button type="button" className="rounded-lg p-2 text-ink-soft hover:bg-paper lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Menu">
                        ☰
                    </button>

                    <button
                        type="button"
                        onClick={handleBack}
                        title={`${t('Back')} (Alt + ←)`}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line bg-[#f4f7f6] px-2.5 text-xs font-bold text-ink transition hover:border-brand-500/40 hover:bg-brand-50/50"
                    >
                        <span>←</span>
                        <span className="hidden sm:inline">{t('Back')}</span>
                        <kbd className="hidden rounded bg-white px-1 font-mono text-[9px] text-ink-soft ring-1 ring-line md:inline">Alt+←</kbd>
                    </button>

                    {isPlatformAdmin ? null : branches?.length > 1 ? (
                        <select
                            value={branch?.id ?? ''}
                            onChange={(event) => router.post('/branch', { branch_id: event.target.value })}
                            className="h-9 rounded-full border border-line bg-[#f4f7f6] px-3 text-xs font-semibold"
                            aria-label={t('Branch')}
                        >
                            {branches.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f4f7f6] px-3 py-1 text-xs font-semibold text-ink-soft">
                            <span className="size-1.5 rounded-full bg-emerald-500" />
                            {branch?.name}
                        </span>
                    )}

                    {path !== '/pos' && !isPlatformAdmin && (
                        <Link
                            href="/pos"
                            className={`hidden items-center gap-1.5 rounded-full bg-gradient-to-r ${industryTheme.gradient} px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:brightness-110 sm:inline-flex`}
                        >
                            <span>⚡</span>
                            <span>{t('POS Terminal')}</span>
                        </Link>
                    )}

                    {/* Industry Quick Shortcuts for Cashiers */}
                    <div className="hidden items-center gap-1.5 xl:flex">
                        {(isPlatformAdmin ? [] : allowedItems(industryTheme.shortcuts, blockedPaths))
                            .filter((sc) => path !== sc.href)
                            .slice(0, 3)
                            .map((sc) => (
                                <Link
                                    key={sc.href}
                                    href={sc.href}
                                    className="inline-flex items-center gap-1 rounded-full border border-line bg-paper/70 px-3 py-1 text-xs font-semibold text-ink-soft transition hover:border-brand-500/40 hover:bg-white hover:text-ink"
                                >
                                    <span>{sc.icon}</span>
                                    <span>{t(sc.label)}</span>
                                </Link>
                            ))}
                    </div>

                    <div className="ml-auto flex items-center gap-3">
                        <LanguageSwitcher />

                        {/* Clean SaaS Profile Greeting Pill */}
                        <div className="hidden items-center gap-2.5 border-l border-line pl-3 sm:flex">
                            <div className={`flex size-8 items-center justify-center rounded-full bg-gradient-to-br ${industryTheme.gradient} text-xs font-bold text-white shadow-xs`}>
                                {initialsOf(auth?.user?.name)}
                            </div>
                            <div className="leading-tight">
                                <div className="text-xs font-bold text-ink">{firstName || auth?.user?.name}</div>
                                <div className="text-[10px] capitalize text-ink-soft">
                                    {(auth?.user?.roles ?? []).map((role) => t(role)).join(', ')}
                                </div>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleLogout}
                            disabled={loggingOut}
                            className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-danger-600 transition hover:border-danger-600/30 hover:bg-danger-50 disabled:opacity-50"
                            title={t('Log out')}
                        >
                            {t('Log out')}
                        </button>
                    </div>
                </header>
                {deliveryPlatforms.length > 0 && <OnlineOrderAlert />}
                <ShopBanners notices={notices} daysLeft={subscriptionDaysLeft} canDismiss={auth?.user?.is_manager} t={t} />
                <main className={fullBleed ? 'min-w-0 flex-1 overflow-hidden' : 'mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6'}>{children}</main>
            </div>

            {toast && (
                <div
                    className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${
                        toast.tone === 'ok' ? 'bg-ink text-white' : 'bg-danger-600 text-white'
                    }`}
                    role="status"
                >
                    {toast.text}
                </div>
            )}
        </div>
    );
}
