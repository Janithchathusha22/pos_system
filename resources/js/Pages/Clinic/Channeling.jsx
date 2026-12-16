import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import PatientIdCard from '../../Components/PatientIdCard';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

function waUrl(phone, text) {
    const clean = String(phone || '').replace(/\D/g, '').replace(/^0/, '94');
    return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

export default function ClinicChanneling({ sessions = [], appointments = [], doctors = [], patients = [], stats = {}, filters = {}, publicBookingUrl }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency || 'LKR';

    const [copiedLink, setCopiedLink] = useState(false);
    const [doctorModal, setDoctorModal] = useState(false);
    const [sessionModal, setSessionModal] = useState(false);
    const [bookModal, setBookModal] = useState(false);
    const [idCardAppt, setIdCardAppt] = useState(null);
    const [search, setSearch] = useState('');

    const doctorForm = useForm({ name: '', slmc_reg_no: '', specialization: '', hospital: '', phone: '' });
    const sessionForm = useForm({
        doctor_id: doctors[0]?.id ? String(doctors[0].id) : '',
        title: 'Evening OPD Channeling',
        session_date: new Date().toISOString().slice(0, 10),
        start_time: '16:30',
        end_time: '19:30',
        room_no: 'Room 01',
        doctor_fee: '2000',
        clinic_fee: '500',
        max_tokens: '25',
    });
    const bookForm = useForm({
        doctor_session_id: sessions[0]?.id ? String(sessions[0].id) : '',
        customer_id: '',
        patient_name: '',
        patient_phone: '',
        patient_age: '',
        patient_gender: 'male',
        check_in_now: false,
        notes: '',
    });

    const filteredAppointments = appointments.filter((a) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return [a.appointment_no, a.patient_code, a.patient_name, a.patient_phone, a.doctor_name]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q);
    });

    const submitDoctor = (e) => {
        e.preventDefault();
        doctorForm.post('/clinic/doctors', {
            preserveScroll: true,
            onSuccess: () => {
                setDoctorModal(false);
                doctorForm.reset();
            },
        });
    };

    const submitSession = (e) => {
        e.preventDefault();
        sessionForm.post('/clinic/sessions', {
            preserveScroll: true,
            onSuccess: () => setSessionModal(false),
        });
    };

    const submitBooking = (e) => {
        e.preventDefault();
        bookForm.post('/clinic/appointments', {
            preserveScroll: true,
            onSuccess: () => {
                setBookModal(false);
                bookForm.reset('customer_id', 'patient_name', 'patient_phone', 'patient_age', 'notes');
            },
        });
    };

    const setStatus = (id, status) => {
        router.patch(`/clinic/appointments/${id}/status`, { status }, { preserveScroll: true });
    };

    const copyPublicUrl = () => {
        navigator.clipboard?.writeText(publicBookingUrl);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
    };

    return (
        <>
            <Head title={t('Doctor Channeling & Appointments')} />
            <PageHeader
                title={t('Doctor Channeling & Patient Queue')}
                subtitle={t('Schedule doctor sessions, issue sequential tokens, inspect Patient QR ID cards, and bill channeling fees in POS.')}
                actions={
                    <>
                        <Button variant="secondary" size="sm" onClick={() => setDoctorModal(true)}>
                            + {t('Add Doctor')}
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => setSessionModal(true)}>
                            + {t('New Session')}
                        </Button>
                        <Button size="sm" onClick={() => setBookModal(true)} disabled={sessions.length === 0}>
                            🩺 + {t('Book Patient')}
                        </Button>
                        <Button variant="dark" size="sm" href="/clinic/consultations">
                            📋 {t('Consultations')}
                        </Button>
                    </>
                }
            />

            {/* KPI Strip */}
            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                    { label: t("Today's Channeling"), value: stats.today_bookings ?? 0, tone: 'text-indigo-700 bg-indigo-50' },
                    { label: t('Waiting in Queue'), value: stats.waiting ?? 0, tone: 'text-amber-700 bg-amber-50' },
                    { label: t('With Doctor'), value: stats.with_doctor ?? 0, tone: 'text-teal-700 bg-teal-50' },
                    { label: t('Completed Today'), value: stats.completed_today ?? 0, tone: 'text-emerald-700 bg-emerald-50' },
                ].map((k) => (
                    <div key={k.label} className="rounded-2xl border border-line bg-surface p-4 shadow-2xs">
                        <div className="text-xs font-semibold text-ink-soft">{k.label}</div>
                        <div className={`tabular mt-2 inline-block rounded-xl px-2.5 py-0.5 text-2xl font-extrabold ${k.tone}`}>{k.value}</div>
                    </div>
                ))}
            </div>

            {/* Public Patient Online Booking Link */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-500/25 bg-gradient-to-r from-teal-50/80 via-white to-indigo-50/70 p-4">
                <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-teal-700">🌐 {t('Online Patient Channeling Link')}</div>
                    <div className="mt-0.5 text-xs text-ink-soft">{t('Share this URL on WhatsApp or your clinic website so patients can book tokens directly.')}</div>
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
                        className="inline-flex h-8 items-center rounded-xl bg-teal-600 px-3 text-xs font-bold text-white hover:bg-teal-700"
                    >
                        {t('Open Portal')} ↗
                    </a>
                </div>
            </div>

            {/* Doctor Channeling Sessions */}
            <Card title={t('Active & Upcoming Doctor Sessions')} className="mb-5">
                {sessions.length === 0 ? (
                    <Empty>{t('No doctor sessions scheduled yet. Add a doctor and click "+ New Session".')}</Empty>
                ) : (
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {sessions.map((s) => (
                            <div key={s.id} className="flex flex-col justify-between rounded-2xl border border-line bg-paper/50 p-4">
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="text-sm font-bold text-ink">{s.doctor_name}</div>
                                            <div className="text-xs text-ink-soft">{s.specialization} {s.slmc_reg_no ? `· ${s.slmc_reg_no}` : ''}</div>
                                        </div>
                                        <Badge tone={s.status === 'in_progress' ? 'brand' : s.status === 'completed' ? 'neutral' : 'warn'}>
                                            {s.status.replace('_', ' ')}
                                        </Badge>
                                    </div>
                                    <div className="mt-2 text-xs font-semibold text-ink">{s.title}</div>
                                    <div className="mt-1 text-xs text-ink-soft">
                                        📅 {s.session_date} · ⏰ {s.start_time}–{s.end_time} {s.room_no ? `· ${s.room_no}` : ''}
                                    </div>
                                </div>
                                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-xs">
                                    <span>
                                        {t('Tokens')}: <b className="tabular text-teal-700">{s.booked_count} / {s.max_tokens}</b> · <b>{money(s.total_fee, currency)}</b>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            bookForm.setData('doctor_session_id', String(s.id));
                                            setBookModal(true);
                                        }}
                                        className="rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-brand-700"
                                    >
                                        + {t('Issue Token')}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {/* Token Queue */}
            <Card
                title={t('Patient Token Queue & Channeling Bookings')}
                padded={false}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('Search patient, code, phone…')}
                            className="h-8 w-56 text-xs"
                        />
                        <input
                            type="date"
                            value={filters.date || ''}
                            onChange={(e) => router.get('/clinic/channeling', { date: e.target.value }, { preserveState: true })}
                            className="h-8 rounded-xl border border-line bg-white px-2 text-xs"
                        />
                    </div>
                }
            >
                {filteredAppointments.length === 0 ? (
                    <Empty>{t('No channeling appointments found.')}</Empty>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-line text-left text-xs uppercase text-ink-soft">
                                    <th className="px-4 py-2.5">{t('Token')}</th>
                                    <th className="px-4 py-2.5">{t('Patient')}</th>
                                    <th className="px-4 py-2.5">{t('Doctor & Session')}</th>
                                    <th className="px-4 py-2.5">{t('Status')}</th>
                                    <th className="px-4 py-2.5 text-right">{t('Fee')}</th>
                                    <th className="px-4 py-2.5 text-right">{t('Actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {filteredAppointments.map((a) => (
                                    <tr key={a.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-teal-50 font-mono text-sm font-black text-teal-700 ring-1 ring-teal-500/20">
                                                #{a.token_no}
                                            </span>
                                            <div className="mt-1 font-mono text-[10px] text-ink-soft">{a.appointment_no}</div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-ink">
                                                {a.patient_name}{' '}
                                                <span className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                                                    {a.patient_code}
                                                </span>
                                            </div>
                                            <div className="text-xs text-ink-soft">
                                                {a.patient_phone} {a.patient_age ? `· ${a.patient_age}y` : ''} {a.source === 'online' ? '· 🌐 Online' : ''}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <div className="font-semibold text-ink">{a.doctor_name}</div>
                                            <div className="text-ink-soft">{a.appointment_date} · {a.session_time} {a.room_no ? `· ${a.room_no}` : ''}</div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex flex-col gap-1">
                                                <Badge tone={a.status === 'completed' ? 'brand' : a.status === 'cancelled' ? 'danger' : a.status === 'in_consultation' ? 'warn' : 'neutral'}>
                                                    {a.status.replace('_', ' ')}
                                                </Badge>
                                                <Badge tone={a.payment_status === 'paid' ? 'brand' : 'warn'}>
                                                    {a.payment_status === 'paid' ? `✓ ${a.invoice_no || 'Paid'}` : t('Unpaid')}
                                                </Badge>
                                            </div>
                                        </td>
                                        <td className="tabular px-4 py-3 text-right font-bold">{money(a.total_fee, currency)}</td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex flex-wrap justify-end gap-1.5">
                                                {a.status === 'booked' && (
                                                    <Button size="sm" variant="secondary" onClick={() => setStatus(a.id, 'checked_in')}>
                                                        {t('Check In')}
                                                    </Button>
                                                )}
                                                {a.status === 'checked_in' && (
                                                    <Button size="sm" variant="accent" onClick={() => setStatus(a.id, 'in_consultation')}>
                                                        {t('With Doctor')}
                                                    </Button>
                                                )}
                                                <Link
                                                    href={`/clinic/consultations?appointment=${a.id}`}
                                                    className="inline-flex h-8 items-center rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-ink hover:border-brand-500"
                                                >
                                                    📋 Rx
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => setIdCardAppt(a)}
                                                    className="inline-flex h-8 items-center rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                                                    title={t('Patient QR ID Card')}
                                                >
                                                    🪪 QR
                                                </button>
                                                <a
                                                    href={waUrl(a.patient_phone, `Hello ${a.patient_name}, your channeling token at ${tenant?.name} is #${a.token_no} with ${a.doctor_name} on ${a.appointment_date} (${a.session_time || ''}). Patient ID: ${a.patient_code}.`)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex h-8 items-center rounded-xl bg-emerald-600 px-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                                                >
                                                    💬
                                                </a>
                                                {a.payment_status !== 'paid' && a.status !== 'cancelled' && (
                                                    <Link
                                                        href={`/pos?clinic_appointment=${a.id}`}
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

            {/* Add Doctor Modal */}
            <Modal open={doctorModal} title={t('Add Doctor Profile')} onClose={() => setDoctorModal(false)}>
                <form onSubmit={submitDoctor} className="space-y-3">
                    <Field label={t('Doctor Name')} error={doctorForm.errors.name}>
                        <Input value={doctorForm.data.name} placeholder="Dr. Saman Kumara" onChange={(e) => doctorForm.setData('name', e.target.value)} required />
                    </Field>
                    <Field label={t('SLMC Reg No')} error={doctorForm.errors.slmc_reg_no}>
                        <Input value={doctorForm.data.slmc_reg_no} placeholder="SLMC-24810" onChange={(e) => doctorForm.setData('slmc_reg_no', e.target.value)} required />
                    </Field>
                    <Field label={t('Specialization')}>
                        <Input value={doctorForm.data.specialization} placeholder="Consultant Physician / Paediatrician" onChange={(e) => doctorForm.setData('specialization', e.target.value)} />
                    </Field>
                    <Field label={t('Phone')}>
                        <Input value={doctorForm.data.phone} placeholder="0771234567" onChange={(e) => doctorForm.setData('phone', e.target.value)} />
                    </Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setDoctorModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={doctorForm.processing}>{t('Save Doctor')}</Button>
                    </div>
                </form>
            </Modal>

            {/* New Session Modal */}
            <Modal open={sessionModal} title={t('Schedule Doctor Session')} onClose={() => setSessionModal(false)}>
                <form onSubmit={submitSession} className="space-y-3">
                    <Field label={t('Doctor')} error={sessionForm.errors.doctor_id}>
                        <Select value={sessionForm.data.doctor_id} onChange={(e) => sessionForm.setData('doctor_id', e.target.value)} required>
                            <option value="">{t('Select doctor…')}</option>
                            {doctors.map((d) => (
                                <option key={d.id} value={d.id}>{d.name} ({d.specialization || d.slmc_reg_no})</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Session Title')} error={sessionForm.errors.title}>
                        <Input value={sessionForm.data.title} onChange={(e) => sessionForm.setData('title', e.target.value)} required />
                    </Field>
                    <div className="grid grid-cols-3 gap-2">
                        <Field label={t('Date')}><Input type="date" value={sessionForm.data.session_date} onChange={(e) => sessionForm.setData('session_date', e.target.value)} required /></Field>
                        <Field label={t('Start')}><Input type="time" value={sessionForm.data.start_time} onChange={(e) => sessionForm.setData('start_time', e.target.value)} required /></Field>
                        <Field label={t('End')}><Input type="time" value={sessionForm.data.end_time} onChange={(e) => sessionForm.setData('end_time', e.target.value)} required /></Field>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <Field label={t('Doctor Fee')}><Input type="number" min="0" value={sessionForm.data.doctor_fee} onChange={(e) => sessionForm.setData('doctor_fee', e.target.value)} required /></Field>
                        <Field label={t('Clinic Fee')}><Input type="number" min="0" value={sessionForm.data.clinic_fee} onChange={(e) => sessionForm.setData('clinic_fee', e.target.value)} required /></Field>
                        <Field label={t('Max Tokens')}><Input type="number" min="1" value={sessionForm.data.max_tokens} onChange={(e) => sessionForm.setData('max_tokens', e.target.value)} required /></Field>
                    </div>
                    <Field label={t('Room No')}><Input value={sessionForm.data.room_no} onChange={(e) => sessionForm.setData('room_no', e.target.value)} /></Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setSessionModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={sessionForm.processing}>{t('Create Session')}</Button>
                    </div>
                </form>
            </Modal>

            {/* Book Patient Modal */}
            <Modal open={bookModal} title={t('Book Channeling Token')} onClose={() => setBookModal(false)}>
                <form onSubmit={submitBooking} className="space-y-3">
                    <Field label={t('Doctor Session')} error={bookForm.errors.doctor_session_id}>
                        <Select value={bookForm.data.doctor_session_id} onChange={(e) => bookForm.setData('doctor_session_id', e.target.value)} required>
                            {sessions.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.doctor_name} · {s.session_date} ({s.start_time}) · {s.booked_count}/{s.max_tokens}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Existing Patient (Optional)')}>
                        <Select
                            value={bookForm.data.customer_id}
                            onChange={(e) => {
                                const id = e.target.value;
                                const p = patients.find((x) => String(x.id) === id);
                                bookForm.setData((prev) => ({
                                    ...prev,
                                    customer_id: id,
                                    patient_name: p ? p.name : prev.patient_name,
                                    patient_phone: p?.phone ? p.phone : prev.patient_phone,
                                    patient_age: p?.age ?? prev.patient_age,
                                    patient_gender: p?.gender ?? prev.patient_gender,
                                }));
                            }}
                        >
                            <option value="">{t('New / Walk-in Patient')}</option>
                            {patients.map((p) => (
                                <option key={p.id} value={p.id}>{p.name} ({p.phone || '—'})</option>
                            ))}
                        </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Patient Name')} error={bookForm.errors.patient_name}>
                            <Input value={bookForm.data.patient_name} onChange={(e) => bookForm.setData('patient_name', e.target.value)} required />
                        </Field>
                        <Field label={t('Phone')} error={bookForm.errors.patient_phone}>
                            <Input value={bookForm.data.patient_phone} onChange={(e) => bookForm.setData('patient_phone', e.target.value)} required />
                        </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Age')}><Input type="number" min="0" max="120" value={bookForm.data.patient_age} onChange={(e) => bookForm.setData('patient_age', e.target.value)} /></Field>
                        <Field label={t('Gender')}>
                            <Select value={bookForm.data.patient_gender} onChange={(e) => bookForm.setData('patient_gender', e.target.value)}>
                                <option value="male">{t('Male')}</option>
                                <option value="female">{t('Female')}</option>
                                <option value="other">{t('Other')}</option>
                            </Select>
                        </Field>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                        <input type="checkbox" checked={bookForm.data.check_in_now} onChange={(e) => bookForm.setData('check_in_now', e.target.checked)} className="accent-brand-600" />
                        {t('Patient is already at counter (Check in immediately)')}
                    </label>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setBookModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={bookForm.processing}>{t('Confirm & Issue Token')}</Button>
                    </div>
                </form>
            </Modal>

            {/* Digital Patient ID Card & QR Modal (Aspire Style) */}
            <Modal open={Boolean(idCardAppt)} title={t('Digital Patient ID Card')} onClose={() => setIdCardAppt(null)}>
                {idCardAppt && (
                    <div className="space-y-4 text-center">
                        <PatientIdCard
                            printable
                            patientCode={idCardAppt.patient_code}
                            patientName={idCardAppt.patient_name}
                            phone={idCardAppt.patient_phone}
                            clinicName={tenant?.name}
                            tokenNo={idCardAppt.token_no}
                            doctorName={idCardAppt.doctor_name}
                        />
                        <div className="flex justify-center gap-2">
                            <Button variant="secondary" onClick={() => window.print()}>
                                🖨 {t('Print Patient ID Card')}
                            </Button>
                            <Button onClick={() => setIdCardAppt(null)}>{t('Close')}</Button>
                        </div>
                    </div>
                )}
            </Modal>
        </>
    );
}
