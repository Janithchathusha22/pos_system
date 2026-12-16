import { Head, useForm } from '@inertiajs/react';
import { Button, Field, Input, Select } from '../../Components/ui';

export default function SalonPublicBooking({ shop, stylists = [], services = [], booking = null }) {
    const form = useForm({
        salon_stylist_id: stylists[0]?.id ? String(stylists[0].id) : '',
        client_name: '',
        client_phone: '',
        service_name: services[0]?.name || 'Executive Haircut & Styling',
        appointment_date: new Date().toISOString().slice(0, 10),
        start_time: '11:00',
        duration_minutes: services[0]?.duration_minutes || 45,
        price: services[0]?.price || 1800,
        notes: '',
    });

    const onServiceChange = (name) => {
        const svc = services.find((s) => s.name === name);
        form.setData((prev) => ({
            ...prev,
            service_name: name,
            duration_minutes: svc?.duration_minutes ?? prev.duration_minutes,
            price: svc?.price ?? prev.price,
        }));
    };

    const submit = (e) => {
        e.preventDefault();
        form.post(`/salon/${shop.id}/book`);
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-rose-50/60 via-white to-fuchsia-50/70 px-4 py-8">
            <Head title={`${shop.name} — Book Appointment`} />
            <div className="mx-auto max-w-2xl">
                <div className="mb-6 flex items-center justify-between rounded-3xl border border-fuchsia-200/70 bg-white px-6 py-4 shadow-sm">
                    <div className="flex items-center gap-3">
                        {shop.logo_path ? (
                            <img src={shop.logo_path} alt={shop.name} className="h-11 w-11 rounded-xl object-contain" />
                        ) : (
                            <div className="grid size-11 place-items-center rounded-2xl bg-fuchsia-600 text-lg text-white">💇</div>
                        )}
                        <div>
                            <h1 className="text-lg font-extrabold text-slate-900">{shop.name}</h1>
                            <p className="text-xs text-slate-500">Online Salon & Spa Appointment Booking</p>
                        </div>
                    </div>
                    {shop.phone && <span className="text-xs font-bold text-fuchsia-700">📞 {shop.phone}</span>}
                </div>

                {booking && (
                    <div className="mb-6 rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-md">
                        <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                            ✓ Appointment Booked · {booking.booking_no}
                        </div>
                        <h2 className="mt-2 text-xl font-black text-slate-900">{booking.service_name}</h2>
                        <p className="mt-1 text-sm text-slate-600">
                            {booking.appointment_date} · {booking.start_time}–{booking.end_time} · Stylist: <b>{booking.stylist_name}</b>
                        </p>
                        <p className="mt-1 text-xs font-bold text-fuchsia-700">
                            Estimated Total: {shop.currency} {booking.price}
                        </p>
                    </div>
                )}

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="text-base font-extrabold text-slate-900">Reserve Your Time Slot</h2>
                    <p className="mt-1 text-xs text-slate-500">Choose your treatment, preferred stylist, date & time — instant slot confirmation with overlap protection.</p>

                    <form onSubmit={submit} className="mt-4 space-y-4">
                        <Field label="Service / Treatment" error={form.errors.service_name}>
                            <Select value={form.data.service_name} onChange={(e) => onServiceChange(e.target.value)} required>
                                {services.map((s) => (
                                    <option key={s.name} value={s.name}>
                                        {s.name} ({s.duration_minutes}m · {shop.currency} {s.price})
                                    </option>
                                ))}
                            </Select>
                        </Field>

                        <Field label="Preferred Stylist" error={form.errors.salon_stylist_id}>
                            <Select value={form.data.salon_stylist_id} onChange={(e) => form.setData('salon_stylist_id', e.target.value)}>
                                <option value="">Any Available Stylist</option>
                                {stylists.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name} {s.specialty ? `· ${s.specialty}` : ''}
                                    </option>
                                ))}
                            </Select>
                        </Field>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Date" error={form.errors.appointment_date}>
                                <Input type="date" value={form.data.appointment_date} onChange={(e) => form.setData('appointment_date', e.target.value)} required />
                            </Field>
                            <Field label="Start Time" error={form.errors.start_time}>
                                <Input type="time" value={form.data.start_time} onChange={(e) => form.setData('start_time', e.target.value)} required />
                            </Field>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Your Name" error={form.errors.client_name}>
                                <Input value={form.data.client_name} onChange={(e) => form.setData('client_name', e.target.value)} required />
                            </Field>
                            <Field label="Mobile Number" error={form.errors.client_phone}>
                                <Input value={form.data.client_phone} placeholder="0771234567" onChange={(e) => form.setData('client_phone', e.target.value)} required />
                            </Field>
                        </div>

                        <Field label="Notes / Requests (Optional)">
                            <Input value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} />
                        </Field>

                        <Button type="submit" size="lg" className="w-full" disabled={form.processing}>
                            {form.processing ? 'Reserving…' : 'Confirm Salon Appointment'}
                        </Button>
                    </form>
                </div>
            </div>
        </div>
    );
}

SalonPublicBooking.layout = (page) => page;
