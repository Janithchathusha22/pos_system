import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { Button, Field, Input } from '../../Components/ui';
import { LanguageSwitcher } from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';

const INDUSTRY_ORDER = ['computer', 'pharmacy', 'clinic', 'salon', 'gym', 'vehicle', 'agriculture', 'restaurant', 'supermarket', 'grocery', 'phone', 'hotel', 'clothing', 'hardware'];

const INDUSTRY_META = {
    computer: {
        badge: 'Tech & PC Suite',
        gradient: 'from-blue-600 to-indigo-600',
        softBg: 'bg-blue-50 text-blue-700 ring-blue-500/20',
        activeCard: 'border-blue-500 bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/50 ring-2 ring-blue-500/25 shadow-[0_14px_34px_-14px_rgba(37,99,235,0.35)]',
        dot: 'bg-blue-500',
        tagline: 'Custom PC Builder, S/N warranties, RMA & repair bench.',
        highlights: ['S/N Warranty & RMA', 'Custom PC Builder', 'Repair Job Sheets'],
        placeholder: 'e.g. Altrix Tech & Custom PCs',
        defaultTitle: 'ALTRIX TECH & CUSTOM PCs',
    },
    pharmacy: {
        badge: 'Clinical Suite',
        gradient: 'from-emerald-600 to-teal-600',
        softBg: 'bg-emerald-50 text-emerald-700 ring-emerald-500/20',
        activeCard: 'border-emerald-500 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/50 ring-2 ring-emerald-500/25 shadow-[0_14px_34px_-14px_rgba(5,150,105,0.35)]',
        dot: 'bg-emerald-500',
        tagline: 'FEFO expiry guard, loose tablets, Rx & 50mm stickers.',
        highlights: ['FEFO Expiry Guard', 'Box / Card / Tablet', 'Trilingual Dosage Labels'],
        placeholder: 'e.g. Suwa Pharmacy & Dispensary',
        defaultTitle: 'SUWA PHARMACY & DISPENSARY',
    },
    restaurant: {
        badge: 'Hospitality',
        gradient: 'from-amber-500 to-orange-600',
        softBg: 'bg-amber-50 text-amber-700 ring-amber-500/20',
        activeCard: 'border-amber-500 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/50 ring-2 ring-amber-500/25 shadow-[0_14px_34px_-14px_rgba(245,158,11,0.35)]',
        dot: 'bg-amber-500',
        tagline: 'Floor tables, live Kitchen Display (KDS) & KOT.',
        highlights: ['Floor Map & Tables', 'Kitchen Display (KDS)', 'Recipe BOM & SC'],
        placeholder: 'e.g. Colombo Kitchen & Grill',
        defaultTitle: 'COLOMBO KITCHEN & GRILL',
    },
    supermarket: {
        badge: 'High-Volume',
        gradient: 'from-teal-600 to-cyan-600',
        softBg: 'bg-teal-50 text-teal-700 ring-teal-500/20',
        activeCard: 'border-teal-500 bg-gradient-to-br from-teal-50/80 via-white to-cyan-50/50 ring-2 ring-teal-500/25 shadow-[0_14px_34px_-14px_rgba(13,148,136,0.35)]',
        dot: 'bg-teal-500',
        tagline: 'Fast barcode lane, EAN-13 scale produce & loyalty.',
        highlights: ['Scale Barcodes', 'Multi-Unit Packs', 'Loyalty & FEFO'],
        placeholder: 'e.g. Ceylon Super Mart',
        defaultTitle: 'CEYLON SUPER MART',
    },
    grocery: {
        badge: 'Everyday Retail',
        gradient: 'from-lime-600 to-emerald-600',
        softBg: 'bg-lime-50 text-lime-700 ring-lime-500/20',
        activeCard: 'border-lime-500 bg-gradient-to-br from-lime-50/80 via-white to-emerald-50/50 ring-2 ring-lime-500/25 shadow-[0_14px_34px_-14px_rgba(101,163,13,0.35)]',
        dot: 'bg-lime-600',
        tagline: 'Weighed goods, bag/kg conversions & customer khata.',
        highlights: ['Loose & Weighed', 'Bag / Kg Units', 'Customer Khata'],
        placeholder: 'e.g. Lanka Fresh Grocery',
        defaultTitle: 'LANKA FRESH GROCERY',
    },
    phone: {
        badge: 'IMEI Tracked',
        gradient: 'from-violet-600 to-purple-600',
        softBg: 'bg-violet-50 text-violet-700 ring-violet-500/20',
        activeCard: 'border-violet-500 bg-gradient-to-br from-violet-50/80 via-white to-purple-50/50 ring-2 ring-violet-500/25 shadow-[0_14px_34px_-14px_rgba(124,58,237,0.35)]',
        dot: 'bg-violet-500',
        tagline: 'Dual-IMEI scanner, warranty slips & credit ledger.',
        highlights: ['Dual-IMEI Scan', 'Warranty Months', 'Accessory Bundles'],
        placeholder: 'e.g. Smart Mobile Hub',
        defaultTitle: 'SMART MOBILE HUB',
    },
    hotel: {
        badge: 'Resort & Villa',
        gradient: 'from-rose-500 to-pink-600',
        softBg: 'bg-rose-50 text-rose-700 ring-rose-500/20',
        activeCard: 'border-rose-500 bg-gradient-to-br from-rose-50/80 via-white to-pink-50/50 ring-2 ring-rose-500/25 shadow-[0_14px_34px_-14px_rgba(244,63,94,0.35)]',
        dot: 'bg-rose-500',
        tagline: 'Dining tables, guest credit folios, KOT & recipes.',
        highlights: ['Tables & KOT', 'Guest Khata Folio', 'Service Charge'],
        placeholder: 'e.g. Ella Villa Resort',
        defaultTitle: 'ELLA VILLA RESORT',
    },
    clothing: {
        badge: 'Fashion Retail',
        gradient: 'from-fuchsia-600 to-pink-600',
        softBg: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-500/20',
        activeCard: 'border-fuchsia-500 bg-gradient-to-br from-fuchsia-50/80 via-white to-pink-50/50 ring-2 ring-fuchsia-500/25 shadow-[0_14px_34px_-14px_rgba(192,38,211,0.35)]',
        dot: 'bg-fuchsia-500',
        tagline: 'Size × colour variant matrix, tags & loyalty points.',
        highlights: ['Size × Colour Matrix', 'Barcode Tags', 'Loyalty Points'],
        placeholder: 'e.g. Kandy Fashion Studio',
        defaultTitle: 'KANDY FASHION STUDIO',
    },
    hardware: {
        badge: 'Trade & Bulk',
        gradient: 'from-slate-700 to-zinc-800',
        softBg: 'bg-slate-100 text-slate-700 ring-slate-500/20',
        activeCard: 'border-slate-700 bg-gradient-to-br from-slate-100/90 via-white to-zinc-100/60 ring-2 ring-slate-700/20 shadow-[0_14px_34px_-14px_rgba(51,65,85,0.3)]',
        dot: 'bg-slate-700',
        tagline: 'Wholesale contractor pricing, ft/bag units & credit.',
        highlights: ['Wholesale Tiers', 'Multi-Unit (ft/bag)', 'Contractor Khata'],
        placeholder: 'e.g. Galle Builders Hardware',
        defaultTitle: 'GALLE BUILDERS HARDWARE',
    },
    agriculture: {
        badge: 'Agro & Seeds',
        gradient: 'from-green-600 to-emerald-700',
        softBg: 'bg-green-50 text-green-700 ring-green-600/20',
        activeCard: 'border-green-600 bg-gradient-to-br from-green-50/85 via-white to-emerald-50/50 ring-2 ring-green-600/25 shadow-[0_14px_34px_-14px_rgba(22,163,74,0.35)]',
        dot: 'bg-green-600',
        tagline: 'Fertilizer 50kg/kg units, agro-chemical expiry & farmer khata.',
        highlights: ['50kg Bag / Loose Kg', 'Agro Expiry (FEFO)', 'Farmer Credit & Wholesale'],
        placeholder: 'e.g. Rajarata Agro & Fertilizer Center',
        defaultTitle: 'RAJARATA AGRO & FERTILIZER',
    },
    vehicle: {
        badge: 'Auto & Rentals',
        gradient: 'from-sky-600 to-indigo-700',
        softBg: 'bg-sky-50 text-sky-700 ring-sky-600/20',
        activeCard: 'border-sky-600 bg-gradient-to-br from-sky-50/85 via-white to-indigo-50/50 ring-2 ring-sky-600/25 shadow-[0_14px_34px_-14px_rgba(2,132,199,0.35)]',
        dot: 'bg-sky-600',
        tagline: 'Vehicle rent-a-car fleet, daily/KM billing, spare parts & warranties.',
        highlights: ['Vehicle Rental Fleet', 'Odometer & Deposits', 'Parts S/N & Wholesale'],
        placeholder: 'e.g. Lanka Auto Parts & Rent-a-Car',
        defaultTitle: 'LANKA AUTO & RENT-A-CAR',
    },
    gym: {
        badge: 'Fitness & IoT',
        gradient: 'from-rose-600 to-orange-600',
        softBg: 'bg-rose-50 text-rose-700 ring-rose-600/20',
        activeCard: 'border-rose-600 bg-gradient-to-br from-rose-50/85 via-white to-orange-50/50 ring-2 ring-rose-600/25 shadow-[0_14px_34px_-14px_rgba(225,29,72,0.35)]',
        dot: 'bg-rose-600',
        tagline: 'Members, WhatsApp payment reminders, workout schedules & IoT fingerprint login.',
        highlights: ['Members & Payment Alerts', 'Workout Schedules', 'IoT Fingerprint & Portal'],
        placeholder: 'e.g. Iron Pulse Fitness & Gym',
        defaultTitle: 'IRON PULSE FITNESS & GYM',
    },
    clinic: {
        badge: 'Clinical & Channelling',
        gradient: 'from-teal-600 to-indigo-600',
        softBg: 'bg-teal-50 text-teal-700 ring-teal-600/20',
        activeCard: 'border-teal-600 bg-gradient-to-br from-teal-50/85 via-white to-indigo-50/50 ring-2 ring-teal-600/25 shadow-[0_14px_34px_-14px_rgba(13,148,136,0.35)]',
        dot: 'bg-teal-600',
        tagline: 'Doctor channeling token queue, vitals & consultations, Patient QR ID cards & online booking.',
        highlights: ['Doctor Channeling Queue', 'Vitals & Consultations', 'Patient QR ID & Online Book'],
        placeholder: 'e.g. Aspire Family Medical Center',
        defaultTitle: 'ASPIRE FAMILY MEDICAL',
    },
    salon: {
        badge: 'Beauty & Appointments',
        gradient: 'from-fuchsia-600 to-rose-600',
        softBg: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20',
        activeCard: 'border-fuchsia-600 bg-gradient-to-br from-fuchsia-50/85 via-white to-rose-50/50 ring-2 ring-fuchsia-600/25 shadow-[0_14px_34px_-14px_rgba(192,38,211,0.35)]',
        dot: 'bg-fuchsia-600',
        tagline: 'Stylist time-slot bookings, double-booking guard, commissions & client online portal.',
        highlights: ['Stylist Commissions', 'Time-Slot Booking', 'Online Client Portal'],
        placeholder: 'e.g. Aura Hair & Bridal Salon',
        defaultTitle: 'AURA HAIR & BRIDAL SALON',
    },
};

function IndustryIcon({ type, active }) {
    const cls = `size-5 transition-transform duration-200 ${active ? 'text-white scale-105' : 'text-current group-hover:scale-110'}`;
    switch (type) {
        case 'computer':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="2" y="3" width="20" height="13" rx="2.5" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 21h8m-4-5v5M6 8h4m-4 3h2m6-3h4" />
                </svg>
            );
        case 'pharmacy':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v10m5-5H7" />
                    <rect x="3" y="3" width="18" height="18" rx="4.5" />
                </svg>
            );
        case 'grocery':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21 8H7" />
                    <circle cx="10" cy="20" r="1.5" />
                    <circle cx="17" cy="20" r="1.5" />
                </svg>
            );
        case 'supermarket':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 9l1.5-5h15L21 9M4 9v11h16V9M9 20v-6h6v6" />
                </svg>
            );
        case 'restaurant':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3v18m0-18a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3" />
                </svg>
            );
        case 'hotel':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M2 21h20M8 7h2m4 0h2M8 11h2m4 0h2M10 21v-5h4v5" />
                </svg>
            );
        case 'phone':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="6" y="2" width="12" height="20" rx="2.5" />
                    <path strokeLinecap="round" d="M11 18h2" />
                </svg>
            );
        case 'clothing':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 4l4 2 4-2 5 4-3 4-2-1v9H8v-9l-2 1-3-4 5-4z" />
                </svg>
            );
        case 'agriculture':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21V9m0 0C12 5 8 3 4 4c0 4 3 7 8 5zm0 3c0-4 4-6 8-5 0 4-3 7-8 5z" />
                </svg>
            );
        case 'vehicle':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 17h14M4 13l2-5a2 2 0 0 1 1.9-1.3h8.2A2 2 0 0 1 18 8l2 5v4a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H7v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4z" />
                    <circle cx="7.5" cy="13.5" r="1" fill="currentColor" />
                    <circle cx="16.5" cy="13.5" r="1" fill="currentColor" />
                </svg>
            );
        case 'gym':
            return (
                <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.5 7v10m11-10v10M3.5 9v6m17-6v6M6.5 12h11" />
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
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2-2 2.5-2.5z" />
                </svg>
            );
    }
}

function LiveIndustryReceiptBody({ industry, locale }) {
    switch (industry) {
        case 'computer':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>ASUS Dual RTX 4060 8GB</span>
                        <span className="tabular">118,500.00</span>
                    </div>
                    <div className="text-[10px] text-ink-soft">S/N: RTX4060-SL-202601</div>
                    <div className="flex justify-between">
                        <span>PC Assembly & Stress Test</span>
                        <span className="tabular">3,500.00</span>
                    </div>
                    <div className="mt-2 rounded-lg bg-blue-50 px-2 py-1.5 font-sans text-[10px] font-bold text-blue-700 ring-1 ring-blue-500/20">
                        🛡 36 Months Agent Warranty · Valid till 2029
                    </div>
                </div>
            );
        case 'pharmacy':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Panadol 500mg × 1 Card</span>
                        <span className="tabular">54.00</span>
                    </div>
                    <div className="text-[10px] text-ink-soft">Batch B27010 · FEFO Exp 2028-02</div>
                    <div className="mt-2 rounded-lg bg-emerald-50 px-2 py-1.5 font-sans text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-500/20" lang={locale}>
                        {locale === 'si'
                            ? 'උදේ 1 · දවල් 1 · රෑ 1 — කෑමට පසු (දින 5)'
                            : locale === 'ta'
                              ? 'காலை 1 · மதியம் 1 · இரவு 1 — உணவுக்குப் பின்'
                              : 'Morning 1 · Noon 1 · Night 1 — After Meal'}
                    </div>
                </div>
            );
        case 'restaurant':
        case 'hotel':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between text-[10px] font-bold text-amber-700">
                        <span>{industry === 'hotel' ? 'ROOM 204 · DINING' : 'TABLE T4 · DINE-IN'}</span>
                        <span>KOT #18 SENT</span>
                    </div>
                    <div className="flex justify-between font-bold">
                        <span>Chicken Kottu (L) × 2</span>
                        <span className="tabular">2,900.00</span>
                    </div>
                    <div className="flex justify-between text-ink-soft">
                        <span>Service Charge (10%)</span>
                        <span className="tabular">290.00</span>
                    </div>
                </div>
            );
        case 'phone':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Samsung Galaxy A55 5G</span>
                        <span className="tabular">124,900.00</span>
                    </div>
                    <div className="text-[10px] text-ink-soft">IMEI1: 358914098221045</div>
                    <div className="mt-1.5 rounded-lg bg-violet-50 px-2 py-1 font-sans text-[10px] font-bold text-violet-700 ring-1 ring-violet-500/20">
                        ✓ 12 Months TRCSL Warranty Included
                    </div>
                </div>
            );
        case 'clothing':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Linen Shirt (L / Navy) × 1</span>
                        <span className="tabular">4,850.00</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-fuchsia-700">
                        <span>Loyalty Points Earned</span>
                        <span className="font-bold">+48 pts</span>
                    </div>
                </div>
            );
        case 'hardware':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>S-Lon PVC 1" × 12 ft</span>
                        <span className="tabular">3,480.00</span>
                    </div>
                    <div className="text-[10px] text-ink-soft">Contractor Wholesale Tier Applied</div>
                </div>
            );
        case 'agriculture':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Urea Fertilizer (50kg Bag × 2)</span>
                        <span className="tabular">19,600.00</span>
                    </div>
                    <div className="flex justify-between">
                        <span>F1 Hybrid Chilli Seeds (Batch EXP 2027)</span>
                        <span className="tabular">1,850.00</span>
                    </div>
                    <div className="mt-1.5 rounded-lg bg-green-50 px-2 py-1 font-sans text-[10px] font-bold text-green-700 ring-1 ring-green-600/20">
                        🌾 FEFO Expiry Checked · Farmer Khata Active
                    </div>
                </div>
            );
        case 'vehicle':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Rent: Toyota Aqua (WP CAB-4582 · 3d)</span>
                        <span className="tabular">28,500.00</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Exide 12V Battery (S/N EX-88412)</span>
                        <span className="tabular">32,000.00</span>
                    </div>
                    <div className="mt-1.5 rounded-lg bg-sky-50 px-2 py-1 font-sans text-[10px] font-bold text-sky-700 ring-1 ring-sky-600/20">
                        🚗 Rental Contract RNT-00012 · 24M Battery Warranty
                    </div>
                </div>
            );
        case 'gym':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Monthly Gym Membership (GYM-00014)</span>
                        <span className="tabular">5,500.00</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Whey Isolate Scoop + Water</span>
                        <span className="tabular">950.00</span>
                    </div>
                    <div className="mt-1.5 rounded-lg bg-rose-50 px-2 py-1 font-sans text-[10px] font-bold text-rose-700 ring-1 ring-rose-600/20">
                        🏋️ Fingerprint FP-101 Active · Valid 30 Days
                    </div>
                </div>
            );
        case 'clinic':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Doctor Channeling · Token #04</span>
                        <span className="tabular">2,500.00</span>
                    </div>
                    <div className="text-[10px] text-ink-soft">Dr. Asiri Indrajith · Room 01 · Patient M0001</div>
                    <div className="mt-1.5 rounded-lg bg-teal-50 px-2 py-1 font-sans text-[10px] font-bold text-teal-700 ring-1 ring-teal-600/20">
                        🩺 Vitals + Consultation CNS-0007 Recorded
                    </div>
                </div>
            );
        case 'salon':
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Gold Glow Facial + Blow Dry</span>
                        <span className="tabular">4,500.00</span>
                    </div>
                    <div className="text-[10px] text-ink-soft">Stylist: Dilini · Booking SLN-001 (11:00–12:00)</div>
                    <div className="mt-1.5 rounded-lg bg-fuchsia-50 px-2 py-1 font-sans text-[10px] font-bold text-fuchsia-700 ring-1 ring-fuchsia-600/20">
                        💇 Slot Confirmed · Stylist Commission Synced
                    </div>
                </div>
            );
        default:
            return (
                <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between font-bold">
                        <span>Red Rice (Weighed 2.500 kg)</span>
                        <span className="tabular">600.00</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Ceylon Tea 200g × 1</span>
                        <span className="tabular">560.00</span>
                    </div>
                    <div className="text-[10px] text-teal-700">EAN-13 Scale Barcode · Khata Ready</div>
                </div>
            );
    }
}

export default function Register({ industries, featureLabels }) {
    const { t } = useT();
    const { locales, locale } = usePage().props;
    const [step, setStep] = useState(1);
    const [showPassword, setShowPassword] = useState(false);

    const handleBack = () => {
        if (step > 1) {
            setStep((s) => Math.max(1, s - 1));
            return;
        }
        if (window.history.length > 1) {
            window.history.back();
        } else {
            window.location.href = '/login';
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
    });

    const defaultIndustry = industries.computer ? 'computer' : 'pharmacy';

    const form = useForm({
        shop_name: '',
        industry: defaultIndustry,
        locale,
        phone: '',
        pharmacy_license_no: '',
        owner_name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const orderedIndustries = [
        ...INDUSTRY_ORDER.filter((key) => industries[key]),
        ...Object.keys(industries).filter((key) => !INDUSTRY_ORDER.includes(key)),
    ];

    const submit = (event) => {
        event.preventDefault();
        form.post('/register', {
            onError: (errors) => {
                if (errors.industry) setStep(1);
                else if (errors.shop_name || errors.phone || errors.locale) setStep(2);
                else setStep(3);
            },
        });
    };

    const steps = [
        { num: 1, title: t('Business Type'), sub: t('Pick your industry') },
        { num: 2, title: t('Shop Profile'), sub: t('Name & receipt setup') },
        { num: 3, title: t('Owner Account'), sub: t('Admin login & launch') },
    ];

    const selectedFeatures = industries[form.data.industry] ?? [];
    const isPharmacy = form.data.industry === 'pharmacy';
    const currentMeta = INDUSTRY_META[form.data.industry] ?? INDUSTRY_META.computer;
    const activeIndustryLabel = form.data.industry === 'computer' ? t('Computer Shop') : t(form.data.industry);

    const passwordScore =
        (form.data.password.length >= 8 ? 1 : 0) +
        (/[A-Z]/.test(form.data.password) ? 1 : 0) +
        (/[0-9]/.test(form.data.password) ? 1 : 0) +
        (/[^A-Za-z0-9]/.test(form.data.password) ? 1 : 0);

    return (
        <div className="min-h-screen bg-[#f3f6f5]">
            <Head title={`${t('Create your shop')} · ALTRIX POS`} />

            {/* Premium Glass Top Navigation */}
            <header className="sticky top-0 z-30 border-b border-line/70 bg-white/85 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={handleBack}
                            title="Alt + ←"
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-ink shadow-2xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                        >
                            <span>←</span>
                            <span>{t('Back')}</span>
                            <kbd className="hidden rounded bg-paper px-1 font-mono text-[9px] text-ink-soft ring-1 ring-line sm:inline">Alt+←</kbd>
                        </button>
                        <Link href="/login" className="flex items-center gap-3">
                            <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#041d3d] to-[#0a3668] text-xs font-black tracking-tight text-amber-400 shadow-md ring-1 ring-amber-400/30">
                                AX
                            </div>
                            <div>
                                <div className="text-sm font-black uppercase tracking-[0.15em] text-ink">
                                    ALTRIX <span className="text-brand-600">POS</span>
                                </div>
                                <div className="text-[11px] font-medium text-ink-soft">Smarter Business Solutions</div>
                            </div>
                        </Link>
                    </div>
                    <div className="flex items-center gap-3">
                        <LanguageSwitcher />
                        <Link
                            href="/login"
                            className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-xs font-bold text-ink shadow-xs transition hover:border-brand-500/50 hover:bg-brand-50/40 sm:inline-flex"
                        >
                            {t('Sign in')} →
                        </Link>
                    </div>
                </div>
            </header>

            {/* Executive ALTRIX Hero Banner — Client's First Impression */}
            <section className="relative overflow-hidden bg-gradient-to-br from-[#041d3d] via-[#062852] to-[#083948] text-white">
                <div className="tech-grid pointer-events-none absolute inset-0 opacity-40" />
                <div className="pointer-events-none absolute -top-24 right-10 size-96 rounded-full bg-emerald-400/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 left-10 size-80 rounded-full bg-amber-400/15 blur-3xl" />

                <div className="relative mx-auto max-w-7xl px-4 py-8 lg:px-8 lg:py-10">
                    <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                        <div className="max-w-2xl">
                            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300 backdrop-blur">
                                <span className="pulse-dot size-1.5 rounded-full bg-emerald-400" />
                                {t('Ready in 60 seconds · Zero Hardware Lock-in')}
                            </div>
                            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">
                                {t('Build your tailored')}{' '}
                                <span className="bg-gradient-to-r from-amber-300 via-emerald-300 to-teal-200 bg-clip-text text-transparent">
                                    ALTRIX POS
                                </span>{' '}
                                {t('workspace')}
                            </h1>
                            <p className="mt-2 max-w-xl text-sm leading-relaxed text-blue-100/80">
                                {t('Select your industry below and we automatically activate the exact billing screens, thermal & A4 templates, and stock controls your business needs.')}{' '}
                                {t('Your shop opens after we approve your sign-up.')}
                            </p>
                        </div>

                        {/* Interactive 3-Step Glass Stepper */}
                        <nav aria-label="Setup Progress" className="w-full lg:w-auto">
                            <ol className="grid grid-cols-3 gap-2 rounded-2xl border border-white/15 bg-white/[0.07] p-2 backdrop-blur-md">
                                {steps.map((item) => {
                                    const active = step === item.num;
                                    const done = step > item.num;
                                    return (
                                        <li key={item.num}>
                                            <button
                                                type="button"
                                                onClick={() => setStep(item.num)}
                                                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                                                    active
                                                        ? 'bg-white text-ink shadow-md'
                                                        : done
                                                          ? 'bg-emerald-500/20 text-white hover:bg-emerald-500/30'
                                                          : 'text-blue-100/70 hover:bg-white/10 hover:text-white'
                                                }`}
                                            >
                                                <span
                                                    className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                                                        done
                                                            ? 'bg-emerald-400 text-slate-950'
                                                            : active
                                                              ? 'bg-brand-600 text-white'
                                                              : 'bg-white/15 text-white'
                                                    }`}
                                                >
                                                    {done ? '✓' : item.num}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block truncate text-xs font-bold leading-tight">{item.title}</span>
                                                    <span className={`hidden truncate text-[10px] sm:block ${active ? 'text-ink-soft' : 'text-blue-200/70'}`}>
                                                        {item.sub}
                                                    </span>
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ol>
                        </nav>
                    </div>
                </div>
            </section>

            {/* Main Content Grid */}
            <main className="mx-auto max-w-7xl px-4 py-7 lg:px-8">
                <form onSubmit={submit} className="grid gap-6 lg:grid-cols-12">
                    {/* Left 8 Columns: Active Step */}
                    <div className="lg:col-span-8">
                        {step === 1 && (
                            <section className="fade-up rounded-3xl border border-line/80 bg-surface p-5 shadow-[0_14px_40px_-18px_rgba(16,24,40,0.10)] sm:p-7">
                                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">
                                            {t('Step 01 of 03')}
                                        </div>
                                        <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-ink">
                                            {t('Choose your business type')}
                                        </h2>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-500/20">
                                            <span className="size-1.5 rounded-full bg-brand-600" />
                                            {orderedIndustries.length} {t('Tailored Presets')}
                                        </span>
                                    </div>
                                </div>

                                <div className="stagger grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                                    {orderedIndustries.map((key) => {
                                        const meta = INDUSTRY_META[key] ?? INDUSTRY_META.hardware;
                                        const active = form.data.industry === key;
                                        const label =
                                            key === 'computer'
                                                ? t('Computer Shop')
                                                : key === 'gym'
                                                  ? t('Gym & Fitness')
                                                  : key === 'agriculture'
                                                    ? t('Agriculture Shop')
                                                    : key === 'vehicle'
                                                      ? t('Vehicle Shop & Rental')
                                                      : t(key);

                                        return (
                                            <button
                                                type="button"
                                                key={key}
                                                onClick={() => form.setData('industry', key)}
                                                onDoubleClick={() => {
                                                    form.setData('industry', key);
                                                    setStep(2);
                                                }}
                                                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition-all duration-200 ${
                                                    active
                                                        ? meta.activeCard
                                                        : 'border-line/90 bg-white hover:-translate-y-1 hover:border-ink/20 hover:shadow-[0_14px_30px_-14px_rgba(16,24,40,0.16)]'
                                                }`}
                                            >
                                                {/* Top gradient accent bar */}
                                                <span
                                                    aria-hidden
                                                    className={`pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${meta.gradient} transition-opacity ${
                                                        active ? 'opacity-100' : 'opacity-0 group-hover:opacity-75'
                                                    }`}
                                                />

                                                <div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div
                                                            className={`flex size-11 shrink-0 items-center justify-center rounded-xl transition-all duration-200 ${
                                                                active
                                                                    ? `bg-gradient-to-br ${meta.gradient} shadow-md`
                                                                    : `${meta.softBg} ring-1 ring-inset`
                                                            }`}
                                                        >
                                                            <IndustryIcon type={key} active={active} />
                                                        </div>

                                                        {active ? (
                                                            <span
                                                                className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r ${meta.gradient} px-2.5 py-1 text-[10px] font-extrabold text-white shadow-xs`}
                                                            >
                                                                ✓ {t('Selected')}
                                                            </span>
                                                        ) : (
                                                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ring-inset ${meta.softBg}`}>
                                                                {t(meta.badge)}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="mt-3.5 text-[15px] font-extrabold capitalize tracking-tight text-ink">
                                                        {label}
                                                    </div>
                                                    <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                                                        {t(meta.tagline)}
                                                    </p>
                                                </div>

                                                {/* Crisp, zero-clutter feature highlights */}
                                                <ul className="mt-3.5 space-y-1 border-t border-line/70 pt-3">
                                                    {meta.highlights.map((item) => (
                                                        <li key={item} className="flex items-center gap-2 text-[11px] font-semibold text-ink/85">
                                                            <span className={`size-1.5 shrink-0 rounded-full ${meta.dot}`} />
                                                            <span className="truncate">{t(item)}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Sticky Action Footer Bar */}
                                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/80 bg-[#f6f9f8] px-4 py-3.5">
                                    <div className="flex items-center gap-2.5">
                                        <span className={`size-2.5 rounded-full ${currentMeta.dot}`} />
                                        <span className="text-xs text-ink-soft">
                                            {t('Selected preset')}:{' '}
                                            <strong className="font-extrabold capitalize text-ink">{activeIndustryLabel}</strong>
                                        </span>
                                    </div>
                                    <Button type="button" size="lg" className="h-11 rounded-full px-7" onClick={() => setStep(2)}>
                                        {t('Continue with')} {activeIndustryLabel} →
                                    </Button>
                                </div>
                            </section>
                        )}

                        {step === 2 && (
                            <section className="fade-up rounded-3xl border border-line/80 bg-surface p-6 shadow-[0_14px_40px_-18px_rgba(16,24,40,0.10)] sm:p-8">
                                <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">{t('Step 02 of 03')}</div>
                                        <h2 className="mt-0.5 text-xl font-extrabold text-ink">{t('Shop Profile & Branding')}</h2>
                                        <p className="mt-1 text-sm text-ink-soft">
                                            {t('Watch your live receipt on the right update automatically as you type.')}
                                        </p>
                                    </div>
                                    <span className={`rounded-full px-3 py-1 text-xs font-bold capitalize ring-1 ring-inset ${currentMeta.softBg}`}>
                                        {activeIndustryLabel}
                                    </span>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label={t('Shop name')} error={form.errors.shop_name} className="sm:col-span-2">
                                        <Input
                                            autoFocus
                                            className="h-12 text-base font-medium"
                                            placeholder={currentMeta.placeholder || 'e.g. Altrix Business Store'}
                                            value={form.data.shop_name}
                                            onChange={(e) => form.setData('shop_name', e.target.value)}
                                        />
                                    </Field>
                                    <Field label={t('Mobile number')} error={form.errors.phone}>
                                        <Input
                                            className="h-11"
                                            placeholder="0112 345 678 / 077 123 4567"
                                            value={form.data.phone}
                                            onChange={(e) => form.setData('phone', e.target.value)}
                                        />
                                    </Field>
                                    {isPharmacy ? (
                                        <Field label={t('NMRA / Pharmacy License No. (Optional)')} error={form.errors.pharmacy_license_no}>
                                            <Input
                                                className="h-11"
                                                placeholder="NMRA/PH/2026/00142"
                                                value={form.data.pharmacy_license_no}
                                                onChange={(e) => form.setData('pharmacy_license_no', e.target.value)}
                                            />
                                        </Field>
                                    ) : (
                                        <div className="flex items-center rounded-2xl border border-dashed border-line bg-paper/70 px-4 py-3 text-xs text-ink-soft">
                                            {t('Tax rates (VAT/SSCL), branches & receipt footer can be customized anytime in Shop Settings.')}
                                        </div>
                                    )}

                                    <Field label={t('Default receipt & interface language')} error={form.errors.locale} className="sm:col-span-2">
                                        <div className="grid grid-cols-3 gap-3">
                                            {Object.entries(locales).map(([code, label]) => {
                                                const picked = form.data.locale === code;
                                                return (
                                                    <button
                                                        type="button"
                                                        key={code}
                                                        lang={code}
                                                        onClick={() => form.setData('locale', code)}
                                                        className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition ${
                                                            picked
                                                                ? 'border-brand-500 bg-brand-50 text-brand-700 shadow-xs ring-2 ring-brand-500/20'
                                                                : 'border-line bg-surface text-ink-soft hover:border-brand-500/40'
                                                        }`}
                                                    >
                                                        {picked && <span className="text-xs text-brand-600">✓</span>}
                                                        <span>{label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </Field>
                                </div>

                                <div className="mt-7 flex items-center justify-between border-t border-line pt-5">
                                    <Button type="button" variant="secondary" className="rounded-full px-5" onClick={() => setStep(1)}>
                                        ← {t('Back')}
                                    </Button>
                                    <Button type="button" size="lg" className="h-11 rounded-full px-7" onClick={() => setStep(3)}>
                                        {t('Continue to Owner Account')} →
                                    </Button>
                                </div>
                            </section>
                        )}

                        {step === 3 && (
                            <section className="fade-up rounded-3xl border border-line/80 bg-surface p-6 shadow-[0_14px_40px_-18px_rgba(16,24,40,0.10)] sm:p-8">
                                <div className="mb-6">
                                    <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">{t('Step 03 of 03')}</div>
                                    <h2 className="mt-0.5 text-xl font-extrabold text-ink">{t('Create Owner Account')}</h2>
                                    <p className="mt-1 text-sm text-ink-soft">
                                        {t('Set up your primary administrator login. You can invite technicians, pharmacists, and cashiers later.')}
                                    </p>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label={t('Your name')} error={form.errors.owner_name}>
                                        <Input
                                            autoFocus
                                            className="h-11"
                                            placeholder="Kasun Perera"
                                            value={form.data.owner_name}
                                            onChange={(e) => form.setData('owner_name', e.target.value)}
                                        />
                                    </Field>
                                    <Field label={t('Email')} error={form.errors.email}>
                                        <Input
                                            type="email"
                                            className="h-11"
                                            placeholder="owner@myshop.lk"
                                            value={form.data.email}
                                            onChange={(e) => form.setData('email', e.target.value)}
                                        />
                                    </Field>
                                    <Field label={t('Password')} error={form.errors.password}>
                                        <div className="relative">
                                            <Input
                                                type={showPassword ? 'text' : 'password'}
                                                className="h-11 pr-14"
                                                value={form.data.password}
                                                onChange={(e) => form.setData('password', e.target.value)}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((prev) => !prev)}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-paper"
                                            >
                                                {showPassword ? t('Hide') : t('Show')}
                                            </button>
                                        </div>
                                        {form.data.password.length > 0 && (
                                            <div className="mt-2 flex items-center gap-1.5">
                                                {[1, 2, 3, 4].map((lvl) => (
                                                    <span
                                                        key={lvl}
                                                        className={`h-1 flex-1 rounded-full transition-colors ${
                                                            passwordScore >= lvl
                                                                ? passwordScore >= 3
                                                                    ? 'bg-emerald-500'
                                                                    : 'bg-amber-400'
                                                                : 'bg-line'
                                                        }`}
                                                    />
                                                ))}
                                            </div>
                                        )}
                                    </Field>
                                    <Field label={t('Confirm password')}>
                                        <Input
                                            type={showPassword ? 'text' : 'password'}
                                            className="h-11"
                                            value={form.data.password_confirmation}
                                            onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                        />
                                    </Field>
                                </div>

                                <div className="mt-7 flex items-center justify-between border-t border-line pt-5">
                                    <Button type="button" variant="secondary" className="rounded-full px-5" onClick={() => setStep(2)}>
                                        ← {t('Back')}
                                    </Button>
                                    <Button type="submit" size="lg" className="h-12 rounded-full px-8" disabled={form.processing}>
                                        {form.processing ? t('Creating shop...') : t('Send for approval')}
                                    </Button>
                                </div>
                            </section>
                        )}
                    </div>

                    {/* Right 4 Columns: Interactive Live Preview Showcase */}
                    <aside className="lg:col-span-4">
                        <div className="sticky top-24 overflow-hidden rounded-3xl border border-line/80 bg-surface shadow-[0_18px_44px_-18px_rgba(16,24,40,0.14)]">
                            {/* Dark Navy Top Strip synced to Selected Industry */}
                            <div className="relative overflow-hidden bg-gradient-to-br from-[#041d3d] to-[#0a2f5c] px-5 py-4 text-white">
                                <div className="tech-grid pointer-events-none absolute inset-0 opacity-35" />
                                <div className="relative flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className={`flex size-8 items-center justify-center rounded-lg bg-gradient-to-br ${currentMeta.gradient} shadow`}>
                                            <IndustryIcon type={form.data.industry} active />
                                        </span>
                                        <div>
                                            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">
                                                {t('Live Print Preview')}
                                            </div>
                                            <div className="text-sm font-extrabold capitalize">{activeIndustryLabel}</div>
                                        </div>
                                    </div>
                                    <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                                        {form.data.locale}
                                    </span>
                                </div>
                            </div>

                            <div className="p-5">
                                {/* Realistic Paper Receipt Card */}
                                <div className="relative rounded-2xl border border-line bg-[#fafcfb] p-4 font-mono text-xs shadow-inner">
                                    <div className="text-center">
                                        <div className="text-sm font-extrabold tracking-tight text-ink">
                                            {form.data.shop_name || currentMeta.defaultTitle}
                                        </div>
                                        <div className="mt-0.5 text-[11px] text-ink-soft">{form.data.phone || '078 335 6601'}</div>
                                        {isPharmacy && form.data.pharmacy_license_no && (
                                            <div className="text-[10px] text-ink-soft">NMRA: {form.data.pharmacy_license_no}</div>
                                        )}
                                    </div>

                                    <div className="my-3 border-t border-dashed border-ink/20" />
                                    <LiveIndustryReceiptBody industry={form.data.industry} locale={form.data.locale} />
                                    <div className="my-3 border-t border-dashed border-ink/20" />

                                    <div className="text-center font-sans text-[11px] font-medium text-ink-soft" lang={form.data.locale}>
                                        {form.data.locale === 'si'
                                            ? 'ස්තූතියි! නැවත එන්න · ALTRIX POS'
                                            : form.data.locale === 'ta'
                                              ? 'நன்றி! மீண்டும் வருக · ALTRIX POS'
                                              : 'Thank you! Powered by ALTRIX POS'}
                                    </div>
                                </div>

                                {/* Auto-Activated Modules */}
                                <div className="mt-5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-extrabold uppercase tracking-wider text-ink">{t('Activated Modules')}</span>
                                        <span className="rounded-full bg-paper px-2 py-0.5 text-[10px] font-bold text-ink-soft">
                                            {selectedFeatures.length} {t('ready')}
                                        </span>
                                    </div>
                                    <ul className="mt-2.5 space-y-1.5 text-xs text-ink-soft">
                                        {selectedFeatures.map((f) => (
                                            <li key={f} className="flex items-center gap-2 rounded-lg bg-paper/70 px-2.5 py-1.5">
                                                <span className={`flex size-4 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${currentMeta.gradient} text-[9px] font-bold text-white`}>
                                                    ✓
                                                </span>
                                                <span className="font-medium text-ink">{t(featureLabels[f] ?? f)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                {/* ALTRIX Support & Sign-in Footer */}
                                <div className="mt-5 rounded-2xl border border-line/70 bg-[#f6f9f8] p-3 text-center text-[11px] text-ink-soft">
                                    <div>
                                        {t('Already have an account?')}{' '}
                                        <Link href="/login" className="font-extrabold text-brand-600 hover:underline">
                                            {t('Sign in')}
                                        </Link>
                                    </div>
                                    <div className="mt-1 text-[10px] text-ink-soft/80">
                                        ALTRIX Support · 078 335 6601 · altix99@gmail.com
                                    </div>
                                </div>
                            </div>
                        </div>
                    </aside>
                </form>
            </main>
        </div>
    );
}
