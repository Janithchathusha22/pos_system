import { Head, Link, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select } from '../../Components/ui';
import { useT } from '../../lib/i18n';

export default function ClinicConsultations({ consultations = [], activeAppointments = [], doctors = [], patients = [], preselectAppointmentId = null }) {
    const { t } = useT();
    const [openModal, setOpenModal] = useState(Boolean(preselectAppointmentId));
    const [selectedConsult, setSelectedConsult] = useState(null);

    const form = useForm({
        clinic_appointment_id: preselectAppointmentId ? String(preselectAppointmentId) : '',
        doctor_id: doctors[0]?.id ? String(doctors[0].id) : '',
        customer_id: '',
        patient_name: '',
        vitals: { bp: '', temp_c: '', pulse: '', weight_kg: '' },
        symptoms: '',
        diagnosis: '',
        medications: [{ name: '', dosage: '1-1-1 After Meal', duration: '5 days' }],
        lab_notes: '',
        follow_up_date: '',
    });

    useEffect(() => {
        if (!preselectAppointmentId) return;
        const appt = activeAppointments.find((a) => a.id === preselectAppointmentId);
        if (appt) {
            form.setData((prev) => ({
                ...prev,
                clinic_appointment_id: String(appt.id),
                doctor_id: String(appt.doctor_id),
                customer_id: appt.customer_id ? String(appt.customer_id) : '',
                patient_name: appt.patient_name,
            }));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [preselectAppointmentId]);

    const selectAppointment = (apptId) => {
        const appt = activeAppointments.find((a) => String(a.id) === apptId);
        form.setData((prev) => ({
            ...prev,
            clinic_appointment_id: apptId,
            doctor_id: appt ? String(appt.doctor_id) : prev.doctor_id,
            customer_id: appt?.customer_id ? String(appt.customer_id) : '',
            patient_name: appt ? appt.patient_name : prev.patient_name,
        }));
    };

    const addMedRow = () => {
        form.setData('medications', [...form.data.medications, { name: '', dosage: '1-0-1 After Meal', duration: '5 days' }]);
    };

    const updateMed = (idx, key, val) => {
        const next = form.data.medications.map((m, i) => (i === idx ? { ...m, [key]: val } : m));
        form.setData('medications', next);
    };

    const submit = (e) => {
        e.preventDefault();
        form.post('/clinic/consultations', {
            preserveScroll: true,
            onSuccess: () => {
                setOpenModal(false);
                form.reset('clinic_appointment_id', 'patient_name', 'symptoms', 'diagnosis', 'lab_notes', 'follow_up_date');
                form.setData('vitals', { bp: '', temp_c: '', pulse: '', weight_kg: '' });
                form.setData('medications', [{ name: '', dosage: '1-1-1 After Meal', duration: '5 days' }]);
            },
        });
    };

    return (
        <>
            <Head title={t('Clinical Consultations & Medical Records')} />
            <PageHeader
                title={t('Clinical Consultations & Patient Records')}
                subtitle={t('Record patient vitals, diagnosis, prescribed medications, and follow-up plans.')}
                actions={
                    <>
                        <Button variant="secondary" size="sm" href="/clinic/channeling">
                            ← {t('Channeling Queue')}
                        </Button>
                        <Button size="sm" onClick={() => setOpenModal(true)}>
                            + {t('New Consultation')}
                        </Button>
                    </>
                }
            />

            <Card title={t('Consultation History')} padded={false}>
                {consultations.length === 0 ? (
                    <Empty>{t('No consultations recorded yet. Click "+ New Consultation" or open from the Channeling Queue.')}</Empty>
                ) : (
                    <div className="divide-y divide-line">
                        {consultations.map((c) => (
                            <div key={c.id} className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-paper/40">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="rounded-lg bg-indigo-50 px-2 py-0.5 font-mono text-xs font-extrabold text-indigo-700">
                                            {c.consultation_no}
                                        </span>
                                        <span className="font-bold text-ink">{c.patient_name}</span>
                                        {c.patient_code && <Badge tone="brand">{c.patient_code}</Badge>}
                                        <span className="text-xs text-ink-soft">· {c.doctor_name}</span>
                                    </div>
                                    <div className="mt-1 text-sm font-medium text-ink">{c.diagnosis}</div>
                                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-ink-soft">
                                        {c.vitals?.bp && <span>BP: <b>{c.vitals.bp}</b></span>}
                                        {c.vitals?.temp_c && <span>Temp: <b>{c.vitals.temp_c}°C</b></span>}
                                        {c.vitals?.pulse && <span>Pulse: <b>{c.vitals.pulse}</b></span>}
                                        {c.vitals?.weight_kg && <span>Wt: <b>{c.vitals.weight_kg}kg</b></span>}
                                        {c.medications?.length > 0 && <span>💊 {c.medications.length} {t('meds')}</span>}
                                        {c.follow_up_date && <span>📅 {t('Review')}: <b>{c.follow_up_date}</b></span>}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button size="sm" variant="secondary" onClick={() => setSelectedConsult(c)}>
                                        {t('View Summary')}
                                    </Button>
                                    <Link
                                        href="/pos"
                                        className="inline-flex h-8 items-center rounded-xl bg-brand-600 px-3 text-xs font-bold text-white hover:bg-brand-700"
                                    >
                                        {t('Dispense in POS')}
                                    </Link>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {/* Record Consultation Modal */}
            <Modal open={openModal} wide title={t('Record Clinical Consultation')} onClose={() => setOpenModal(false)}>
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Link Active Queue Token (Optional)')}>
                            <Select value={form.data.clinic_appointment_id} onChange={(e) => selectAppointment(e.target.value)}>
                                <option value="">{t('Walk-in Consultation')}</option>
                                {activeAppointments.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        #{a.token_no} · {a.patient_name} ({a.doctor_name})
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Consulting Doctor')} error={form.errors.doctor_id}>
                            <Select value={form.data.doctor_id} onChange={(e) => form.setData('doctor_id', e.target.value)} required>
                                <option value="">{t('Select doctor…')}</option>
                                {doctors.map((d) => (
                                    <option key={d.id} value={d.id}>{d.name}</option>
                                ))}
                            </Select>
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Patient Name')} error={form.errors.patient_name}>
                            <Input value={form.data.patient_name} onChange={(e) => form.setData('patient_name', e.target.value)} required />
                        </Field>
                        <Field label={t('Or Pick Existing Patient')}>
                            <Select
                                value={form.data.customer_id}
                                onChange={(e) => {
                                    const p = patients.find((x) => String(x.id) === e.target.value);
                                    form.setData((prev) => ({ ...prev, customer_id: e.target.value, patient_name: p?.name || prev.patient_name }));
                                }}
                            >
                                <option value="">{t('Select patient…')}</option>
                                {patients.map((p) => (
                                    <option key={p.id} value={p.id}>{p.name} ({p.phone})</option>
                                ))}
                            </Select>
                        </Field>
                    </div>

                    <div className="rounded-2xl border border-line bg-paper/50 p-3">
                        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">{t('Patient Vitals')}</div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <Input placeholder="BP (120/80)" value={form.data.vitals.bp} onChange={(e) => form.setData('vitals', { ...form.data.vitals, bp: e.target.value })} />
                            <Input placeholder="Temp °C (37.0)" value={form.data.vitals.temp_c} onChange={(e) => form.setData('vitals', { ...form.data.vitals, temp_c: e.target.value })} />
                            <Input placeholder="Pulse (76 bpm)" value={form.data.vitals.pulse} onChange={(e) => form.setData('vitals', { ...form.data.vitals, pulse: e.target.value })} />
                            <Input placeholder="Weight (kg)" value={form.data.vitals.weight_kg} onChange={(e) => form.setData('vitals', { ...form.data.vitals, weight_kg: e.target.value })} />
                        </div>
                    </div>

                    <Field label={t('Presenting Symptoms')}>
                        <Input value={form.data.symptoms} placeholder="Fever, cough, headache…" onChange={(e) => form.setData('symptoms', e.target.value)} />
                    </Field>
                    <Field label={t('Clinical Diagnosis')} error={form.errors.diagnosis}>
                        <Input value={form.data.diagnosis} placeholder="e.g. Acute Viral Fever" onChange={(e) => form.setData('diagnosis', e.target.value)} required />
                    </Field>

                    <div>
                        <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-ink-soft">{t('Prescribed Medications')}</span>
                            <button type="button" onClick={addMedRow} className="text-xs font-bold text-brand-600 hover:underline">
                                + {t('Add Medicine')}
                            </button>
                        </div>
                        <div className="space-y-2">
                            {form.data.medications.map((m, idx) => (
                                <div key={idx} className="grid grid-cols-12 gap-2">
                                    <Input className="col-span-5" placeholder="Medicine & Strength" value={m.name} onChange={(e) => updateMed(idx, 'name', e.target.value)} />
                                    <Input className="col-span-4" placeholder="1-1-1 After Meal" value={m.dosage} onChange={(e) => updateMed(idx, 'dosage', e.target.value)} />
                                    <Input className="col-span-3" placeholder="5 days" value={m.duration} onChange={(e) => updateMed(idx, 'duration', e.target.value)} />
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Lab / Advice Notes')}>
                            <Input value={form.data.lab_notes} onChange={(e) => form.setData('lab_notes', e.target.value)} />
                        </Field>
                        <Field label={t('Next Follow-Up Date')}>
                            <Input type="date" value={form.data.follow_up_date} onChange={(e) => form.setData('follow_up_date', e.target.value)} />
                        </Field>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setOpenModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{t('Save Consultation')}</Button>
                    </div>
                </form>
            </Modal>

            {/* Consultation Summary Modal */}
            <Modal open={Boolean(selectedConsult)} wide title={`${t('Consultation Summary')} · ${selectedConsult?.consultation_no || ''}`} onClose={() => setSelectedConsult(null)}>
                {selectedConsult && (
                    <div className="space-y-4 text-sm">
                        <div className="flex flex-wrap justify-between gap-2 rounded-2xl bg-paper p-4">
                            <div>
                                <div className="text-xs text-ink-soft">{t('Patient')}</div>
                                <div className="text-base font-bold">{selectedConsult.patient_name} ({selectedConsult.patient_code || '—'})</div>
                            </div>
                            <div className="text-right">
                                <div className="text-xs text-ink-soft">{t('Doctor')}</div>
                                <div className="font-semibold">{selectedConsult.doctor_name}</div>
                            </div>
                        </div>
                        <div>
                            <div className="text-xs font-bold uppercase text-ink-soft">{t('Diagnosis')}</div>
                            <div className="mt-1 font-semibold">{selectedConsult.diagnosis}</div>
                            {selectedConsult.symptoms && <div className="mt-1 text-xs text-ink-soft">{t('Symptoms')}: {selectedConsult.symptoms}</div>}
                        </div>
                        {selectedConsult.medications?.length > 0 && (
                            <div>
                                <div className="mb-1 text-xs font-bold uppercase text-ink-soft">{t('Rx Medications')}</div>
                                <ul className="divide-y divide-line rounded-xl border border-line">
                                    {selectedConsult.medications.map((m, i) => (
                                        <li key={i} className="flex justify-between px-3 py-2 text-xs">
                                            <b>{m.name}</b>
                                            <span className="text-ink-soft">{m.dosage} · {m.duration}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {selectedConsult.lab_notes && (
                            <div className="rounded-xl bg-teal-50 p-3 text-xs text-teal-800">{selectedConsult.lab_notes}</div>
                        )}
                    </div>
                )}
            </Modal>
        </>
    );
}
