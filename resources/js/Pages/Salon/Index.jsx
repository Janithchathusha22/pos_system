import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

function waUrl(phone, text) {
    const clean = String(phone || '').replace(/\D/g, '').replace(/^0/, '94');
    return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

export default function SalonIndex({ stylists = [], appointments = [], customers = [], stats = {}, filters = {}, publicBookingUrl }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency || 'LKR';

    const [tab, setTab] = useState('appointments');
    const [copiedLink, setCopiedLink] = useState(false);
    const [stylistModal, setStylistModal] = useState(false);
    const [bookModal, setBookModal] = useState(false);

    const stylistForm = useForm({
        name: '',
        phone: '',
        specialty: '',
        commission_rate: '20',
        working_hours: '09:00 - 19:00',
    });

    const bookForm = useForm({
        salon_stylist_id: stylists[0]?.id ? String(stylists[0].id) : '',
        customer_id: '',
        client_name: '',
        client_phone: '',
        service_name: 'Executive Haircut & Blow Dry',
        appointment_date: new Date().toISOString().slice(0, 10),
        start_time: '10:00',
        duration_minutes: '45',
        price: '1800',
        notes: '',
    });

    const submitStylist = (e) => {
        e.preventDefault();
        stylistForm.post('/salon/stylists', {
            preserveScroll: true,
            onSuccess: () => {
                setStylistModal(false);
                stylistForm.reset();
            },
        });
    };

    const submitBooking = (e) => {
        e.preventDefault();
        bookForm.post('/salon/appointments', {
            preserveScroll: true,
            onSuccess: () => {
                setBookModal(false);
                bookForm.reset('customer_id', 'client_name', 'client_phone', 'notes');
            },
        });
    };

    const setStatus = (id, status) => {
        router.patch(`/salon/appointments/${id}/status`, { status }, { preserveScroll: true });
    };

    const copyPublicUrl = () => {
        navigator.clipboard?.writeText(publicBookingUrl);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
    };

    return (
        <>
            <Head title={t('Salon Appointments & Stylists')} />
            <PageHeader
                title={t('Salon Appointments & Stylists')}
                subtitle={t('Manage time-slot bookings with double-booking protection, stylist commissions, WhatsApp reminders, and 1-click POS billing.')}
                actions={
                    <>
                        <Button variant="secondary" size="sm" onClick={() => setStylistModal(true)}>
                            + {t('Add Stylist')}
                        </Button>
                        <Button size="sm" onClick={() => setBookModal(true)}>
                            💇 + {t('New Appointment')}
                        </Button>
                    </>
                }
            />

            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                    { label: t("Today's Bookings"), value: stats.today_bookings ?? 0, tone: 'text-fuchsia-700 bg-fuchsia-50' },
                    { label: t('In Chair Now'), value: stats.in_chair ?? 0, tone: 'text-amber-700 bg-amber-50' },
                    { label: t('Completed Today'), value: stats.completed_today ?? 0, tone: 'text-emerald-700 bg-emerald-50' },
                    { label: t('Month Commissions'), value: money(stats.commissions_month ?? 0, currency), tone: 'text-indigo-700 bg-indigo-50' },
                ].map((k) => (
                    <div key={k.label} className="rounded-2xl border border-line bg-surface p-4 shadow-2xs">
                        <div className="text-xs font-semibold text-ink-soft">{k.label}</div>
                        <div className={`tabular mt-2 inline-block rounded-xl px-2.5 py-0.5 text-2xl font-extrabold ${k.tone}`}>{k.value}</div>
                    </div>
                ))}
            </div>

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-fuchsia-500/25 bg-gradient-to-r from-fuchsia-50/80 via-white to-rose-50/70 p-4">
                <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-fuchsia-700">🌐 {t('Online Client Salon Booking Link')}</div>
                    <div className="mt-0.5 text-xs text-ink-soft">{t('Share this link on Instagram bio or WhatsApp so clients can pick a service, stylist & time slot.')}</div>
                    <div className="mt-1 font-mono text-xs font-semibold text-ink">{publicBookingUrl}</div>
                </div>
                <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={copyPublicUrl}>
                        {copiedLink ? `✓ ${t('Copied!')}` : t('Copy Booking Link')}
                    </Button>
                    <a
                        href={publicBookingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center rounded-xl bg-fuchsia-600 px-3 text-xs font-bold text-white hover:bg-fuchsia-700"
                    >
                        {t('Open Portal')} ↗
                    </a>
                </div>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-line bg-surface p-1">
                    <button
                        type="button"
                        onClick={() => setTab('appointments')}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${tab === 'appointments' ? 'bg-brand-600 text-white' : 'text-ink-soft'}`}
                    >
                        📅 {t('Appointments')} ({appointments.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('stylists')}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${tab === 'stylists' ? 'bg-brand-600 text-white' : 'text-ink-soft'}`}
                    >
                        ✂ {t('Stylists & Commissions')} ({stylists.length})
                    </button>
                </div>

                {tab === 'appointments' && (
                    <input
                        type="date"
                        value={filters.date || ''}
                        onChange={(e) => router.get('/salon/appointments', { date: e.target.value }, { preserveState: true })}
                        className="h-9 rounded-xl border border-line bg-white px-3 text-xs"
                    />
                )}
            </div>

            {tab === 'appointments' ? (
                <Card padded={false}>
                    {appointments.length === 0 ? (
                        <Empty>{t('No salon appointments booked yet. Click "+ New Appointment".')}</Empty>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-line text-left text-xs uppercase text-ink-soft">
                                        <th className="px-4 py-2.5">{t('Time & Booking')}</th>
                                        <th className="px-4 py-2.5">{t('Client')}</th>
                                        <th className="px-4 py-2.5">{t('Service & Stylist')}</th>
                                        <th className="px-4 py-2.5">{t('Status')}</th>
                                        <th className="px-4 py-2.5 text-right">{t('Price')}</th>
                                        <th className="px-4 py-2.5 text-right">{t('Actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {appointments.map((a) => (
                                        <tr key={a.id} className="hover:bg-paper/40">
                                            <td className="px-4 py-3 text-xs">
                                                <div className="font-mono font-bold text-fuchsia-700">{a.appointment_date} · {a.start_time}–{a.end_time}</div>
                                                <div className="font-mono text-ink-soft">{a.booking_no} {a.source === 'online' ? '· 🌐 Online' : ''}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-ink">{a.client_name}</div>
                                                <div className="text-xs text-ink-soft">{a.client_phone}</div>
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                <div className="font-semibold text-ink">{a.service_name}</div>
                                                <div className="text-ink-soft">✂ {a.stylist_name || t('Any Stylist')} · {a.duration_minutes}m</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-col gap-1">
                                                    <Badge tone={a.status === 'completed' ? 'brand' : a.status === 'cancelled' ? 'danger' : a.status === 'in_chair' ? 'warn' : 'neutral'}>
                                                        {a.status.replace('_', ' ')}
                                                    </Badge>
                                                    <Badge tone={a.payment_status === 'paid' ? 'brand' : 'warn'}>
                                                        {a.payment_status === 'paid' ? `✓ ${a.invoice_no || 'Paid'}` : t('Unpaid')}
                                                    </Badge>
                                                </div>
                                            </td>
                                            <td className="tabular px-4 py-3 text-right">
                                                <div className="font-bold">{money(a.price, currency)}</div>
                                                {a.commission_amount > 0 && (
                                                    <div className="text-[10.5px] text-ink-soft">Comm: {money(a.commission_amount, currency)}</div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="flex flex-wrap justify-end gap-1.5">
                                                    {a.status === 'booked' && (
                                                        <Button size="sm" variant="secondary" onClick={() => setStatus(a.id, 'confirmed')}>
                                                            {t('Confirm')}
                                                        </Button>
                                                    )}
                                                    {(a.status === 'booked' || a.status === 'confirmed') && (
                                                        <Button size="sm" variant="accent" onClick={() => setStatus(a.id, 'in_chair')}>
                                                            {t('Start')}
                                                        </Button>
                                                    )}
                                                    <a
                                                        href={waUrl(a.client_phone, `Hi ${a.client_name}, reminder for your appointment (${a.booking_no}) at ${tenant?.name}: ${a.service_name}${a.stylist_name ? ` with ${a.stylist_name}` : ''} on ${a.appointment_date} at ${a.start_time}.`)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex h-8 items-center rounded-xl bg-emerald-600 px-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                                                    >
                                                        💬
                                                    </a>
                                                    {a.payment_status !== 'paid' && a.status !== 'cancelled' && (
                                                        <Link
                                                            href={`/pos?salon_appointment=${a.id}`}
                                                            className="inline-flex h-8 items-center rounded-xl bg-brand-600 px-2.5 text-xs font-bold text-white hover:bg-brand-700"
                                                        >
                                                            {t('Bill POS')}
                                                        </Link>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {stylists.length === 0 ? (
                        <Card className="col-span-full"><Empty>{t('No stylists added yet.')}</Empty></Card>
                    ) : stylists.map((s) => (
                        <Card key={s.id} title={s.name}>
                            <div className="space-y-1.5 text-xs text-ink-soft">
                                <div>{t('Specialty')}: <b className="text-ink">{s.specialty || '—'}</b></div>
                                <div>{t('Hours')}: <b>{s.working_hours || '09:00 - 19:00'}</b></div>
                                <div>{t('Commission Rate')}: <b className="text-fuchsia-700">{s.commission_rate}%</b></div>
                                <div>{t("Today's Clients")}: <b>{s.today_count}</b> · {t('Month Comm.')}: <b className="text-emerald-700">{money(s.month_commission, currency)}</b></div>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            {/* Add Stylist Modal */}
            <Modal open={stylistModal} title={t('Add Stylist / Beautician')} onClose={() => setStylistModal(false)}>
                <form onSubmit={submitStylist} className="space-y-3">
                    <Field label={t('Name')} error={stylistForm.errors.name}>
                        <Input value={stylistForm.data.name} onChange={(e) => stylistForm.setData('name', e.target.value)} required />
                    </Field>
                    <Field label={t('Specialty')}>
                        <Input value={stylistForm.data.specialty} placeholder="Bridal, Hair Color & Cuts" onChange={(e) => stylistForm.setData('specialty', e.target.value)} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Commission %')} error={stylistForm.errors.commission_rate}>
                            <Input type="number" min="0" max="100" step="0.5" value={stylistForm.data.commission_rate} onChange={(e) => stylistForm.setData('commission_rate', e.target.value)} required />
                        </Field>
                        <Field label={t('Working Hours')}>
                            <Input value={stylistForm.data.working_hours} onChange={(e) => stylistForm.setData('working_hours', e.target.value)} />
                        </Field>
                    </div>
                    <Field label={t('Phone')}><Input value={stylistForm.data.phone} onChange={(e) => stylistForm.setData('phone', e.target.value)} /></Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setStylistModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={stylistForm.processing}>{t('Save Stylist')}</Button>
                    </div>
                </form>
            </Modal>

            {/* Book Salon Appointment Modal */}
            <Modal open={bookModal} title={t('New Salon Appointment')} onClose={() => setBookModal(false)}>
                <form onSubmit={submitBooking} className="space-y-3">
                    <Field label={t('Existing Client (Optional)')}>
                        <Select
                            value={bookForm.data.customer_id}
                            onChange={(e) => {
                                const c = customers.find((x) => String(x.id) === e.target.value);
                                bookForm.setData((prev) => ({
                                    ...prev,
                                    customer_id: e.target.value,
                                    client_name: c ? c.name : prev.client_name,
                                    client_phone: c?.phone || prev.client_phone,
                                }));
                            }}
                        >
                            <option value="">{t('Walk-in / New Client')}</option>
                            {customers.map((c) => (
                                <option key={c.id} value={c.id}>{c.name} ({c.phone || '—'})</option>
                            ))}
                        </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Client Name')} error={bookForm.errors.client_name}>
                            <Input value={bookForm.data.client_name} onChange={(e) => bookForm.setData('client_name', e.target.value)} required />
                        </Field>
                        <Field label={t('Phone')} error={bookForm.errors.client_phone}>
                            <Input value={bookForm.data.client_phone} onChange={(e) => bookForm.setData('client_phone', e.target.value)} required />
                        </Field>
                    </div>
                    <Field label={t('Service / Package')} error={bookForm.errors.service_name}>
                        <Input value={bookForm.data.service_name} onChange={(e) => bookForm.setData('service_name', e.target.value)} required />
                    </Field>
                    <Field label={t('Stylist')}>
                        <Select value={bookForm.data.salon_stylist_id} onChange={(e) => bookForm.setData('salon_stylist_id', e.target.value)}>
                            <option value="">{t('Any Available Stylist')}</option>
                            {stylists.filter((s) => s.is_active).map((s) => (
                                <option key={s.id} value={s.id}>{s.name} ({s.specialty || `${s.commission_rate}%`})</option>
                            ))}
                        </Select>
                    </Field>
                    <div className="grid grid-cols-3 gap-2">
                        <Field label={t('Date')} error={bookForm.errors.appointment_date}>
                            <Input type="date" value={bookForm.data.appointment_date} onChange={(e) => bookForm.setData('appointment_date', e.target.value)} required />
                        </Field>
                        <Field label={t('Start Time')} error={bookForm.errors.start_time}>
                            <Input type="time" value={bookForm.data.start_time} onChange={(e) => bookForm.setData('start_time', e.target.value)} required />
                        </Field>
                        <Field label={t('Duration (m)')}>
                            <Input type="number" min="15" step="15" value={bookForm.data.duration_minutes} onChange={(e) => bookForm.setData('duration_minutes', e.target.value)} required />
                        </Field>
                    </div>
                    <Field label={t('Price (LKR)')} error={bookForm.errors.price}>
                        <Input type="number" min="0" value={bookForm.data.price} onChange={(e) => bookForm.setData('price', e.target.value)} required />
                    </Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setBookModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={bookForm.processing}>{t('Book Appointment')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
