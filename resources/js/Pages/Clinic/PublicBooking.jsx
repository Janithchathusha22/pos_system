import { Head, useForm } from '@inertiajs/react';
import PatientIdCard from '../../Components/PatientIdCard';
import { Button, Field, Input, Select } from '../../Components/ui';

export default function ClinicPublicBooking({ shop, sessions = [], booking = null }) {
    const form = useForm({
        doctor_session_id: sessions[0]?.id ? String(sessions[0].id) : '',
        patient_name: '',
        patient_phone: '',
        patient_age: '',
        patient_gender: 'male',
        notes: '',
    });

    const submit = (e) => {
        e.preventDefault();
        form.post(`/clinic/${shop.id}/book`);
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/40 to-indigo-50/50 px-4 py-8">
            <Head title={`${shop.name} — Doctor Channeling`} />
            <div className="mx-auto max-w-3xl">
                <div className="mb-6 flex items-center justify-between rounded-3xl border border-teal-200/70 bg-white px-6 py-4 shadow-sm">
                    <div className="flex items-center gap-3">
                        {shop.logo_path ? (
                            <img src={shop.logo_path} alt={shop.name} className="h-11 w-11 rounded-xl object-contain" />
                        ) : (
                            <div className="grid size-11 place-items-center rounded-2xl bg-teal-600 text-lg text-white">🩺</div>
                        )}
                        <div>
                            <h1 className="text-lg font-extrabold text-slate-900">{shop.name}</h1>
                            <p className="text-xs text-slate-500">Online Doctor Channeling & Patient Appointment Portal</p>
                        </div>
                    </div>
                    {shop.phone && <span className="text-xs font-bold text-teal-700">📞 {shop.phone}</span>}
                </div>

                {booking && (
                    <div className="mb-6 rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-md">
                        <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                            ✓ Channeling Confirmed · {booking.appointment_no}
                        </div>
                        <h2 className="mt-2 text-2xl font-black text-slate-900">Your Token Number: #{booking.token_no}</h2>
                        <p className="mt-1 text-sm text-slate-600">
                            {booking.doctor_name} · {booking.appointment_date} ({booking.start_time}) · Fee: {shop.currency} {booking.total_fee}
                        </p>
                        <div className="mt-5">
                            <PatientIdCard
                                patientCode={booking.patient_code}
                                patientName={booking.patient_name}
                                clinicName={shop.name}
                                tokenNo={booking.token_no}
                                doctorName={booking.doctor_name}
                            />
                        </div>
                    </div>
                )}

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="text-base font-extrabold text-slate-900">Book Your Doctor Appointment</h2>
                    <p className="mt-1 text-xs text-slate-500">Select a doctor session below to receive your instant token number & QR Patient ID.</p>

                    {sessions.length === 0 ? (
                        <div className="mt-6 rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                            No upcoming doctor channeling sessions are open right now. Please call {shop.phone || 'the clinic'}.
                        </div>
                    ) : (
                        <form onSubmit={submit} className="mt-4 space-y-4">
                            <Field label="Select Doctor & Session" error={form.errors.doctor_session_id}>
                                <Select value={form.data.doctor_session_id} onChange={(e) => form.setData('doctor_session_id', e.target.value)} required>
                                    {sessions.map((s) => (
                                        <option key={s.id} value={s.id} disabled={s.remaining_tokens <= 0}>
                                            {s.doctor_name} ({s.specialization}) — {s.session_date} · {s.start_time} · Fee: {shop.currency} {s.total_fee} · Next #{s.next_token}
                                        </option>
                                    ))}
                                </Select>
                            </Field>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Patient Full Name" error={form.errors.patient_name}>
                                    <Input value={form.data.patient_name} onChange={(e) => form.setData('patient_name', e.target.value)} required />
                                </Field>
                                <Field label="Mobile Number" error={form.errors.patient_phone}>
                                    <Input value={form.data.patient_phone} placeholder="0771234567" onChange={(e) => form.setData('patient_phone', e.target.value)} required />
                                </Field>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Age">
                                    <Input type="number" min="0" max="120" value={form.data.patient_age} onChange={(e) => form.setData('patient_age', e.target.value)} />
                                </Field>
                                <Field label="Gender">
                                    <Select value={form.data.patient_gender} onChange={(e) => form.setData('patient_gender', e.target.value)}>
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                        <option value="other">Other</option>
                                    </Select>
                                </Field>
                            </div>

                            <Field label="Reason / Symptoms (Optional)">
                                <Input value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} />
                            </Field>

                            <Button type="submit" size="lg" className="w-full" disabled={form.processing}>
                                {form.processing ? 'Booking…' : 'Confirm Channeling Token'}
                            </Button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}

ClinicPublicBooking.layout = (page) => page;
