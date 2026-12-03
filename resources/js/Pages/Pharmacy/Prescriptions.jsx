import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Pagination, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';

export default function Prescriptions({ prescriptions, patients, doctors, filters }) {
    const { t } = useT();
    const [search, setSearch] = useState(filters.search ?? '');
    const [open, setOpen] = useState(false);
    const [previewImage, setPreviewImage] = useState(null);

    const form = useForm({
        patient_id: '',
        doctor_id: '',
        doctor_name_manual: '',
        slmc_no: '',
        notes: '',
        image: null,
    });

    const onDoctorSelect = (id) => {
        const doc = doctors.find((d) => String(d.id) === String(id));
        form.setData((prev) => ({
            ...prev,
            doctor_id: id,
            doctor_name_manual: doc ? doc.name : prev.doctor_name_manual,
            slmc_no: doc ? doc.slmc_reg_no : prev.slmc_no,
        }));
    };

    const submit = (e) => {
        e.preventDefault();
        form.post('/pharmacy/prescriptions', {
            forceFormData: true,
            onSuccess: () => {
                form.reset();
                setOpen(false);
            },
        });
    };

    const applySearch = (e) => {
        e.preventDefault();
        router.get('/pharmacy/prescriptions', { search }, { preserveState: true, replace: true });
    };

    return (
        <>
            <Head title={t('Prescriptions (Rx)')} />
            <PageHeader
                title={t('Prescriptions (Rx)')}
                subtitle={t('Dispensed prescription log with SLMC verification and scanned Rx attachments.')}
                actions={<Button onClick={() => setOpen(true)}>+ {t('Record Prescription')}</Button>}
            />

            <Card padded={false}>
                <form onSubmit={applySearch} className="flex gap-2 border-b border-line p-3">
                    <Input placeholder={t('Search patient, doctor, or SLMC No...')} value={search} onChange={(e) => setSearch(e.target.value)} />
                    <Button type="submit" variant="secondary">{t('Search')}</Button>
                </form>

                <Table
                    head={[t('Date'), t('Patient'), t('Doctor & SLMC'), t('Notes'), t('Linked Invoice'), t('Rx Image')]}
                    empty={prescriptions.data.length === 0 && <Empty>{t('No prescriptions recorded yet.')}</Empty>}
                >
                    {prescriptions.data.map((rx) => (
                        <tr key={rx.id} className="hover:bg-paper/60">
                            <td className="px-4 py-3 text-xs text-ink-soft">{new Date(rx.created_at).toLocaleString()}</td>
                            <td className="px-4 py-3">
                                <div className="font-medium">{rx.patient?.name || t('Walk-in Patient')}</div>
                                {rx.patient?.allergies && (
                                    <div className="text-[11px] font-semibold text-danger-600">{t('Allergy')}: {rx.patient.allergies}</div>
                                )}
                            </td>
                            <td className="px-4 py-3">
                                <div className="font-medium">{rx.doctor?.name || rx.doctor_name_manual || '—'}</div>
                                <Badge tone="brand">{rx.slmc_no || rx.doctor?.slmc_reg_no || 'N/A'}</Badge>
                            </td>
                            <td className="max-w-xs truncate px-4 py-3 text-xs text-ink-soft">{rx.notes || '—'}</td>
                            <td className="px-4 py-3">
                                {rx.sales?.length > 0 ? (
                                    rx.sales.map((s) => (
                                        <Link key={s.id} href={`/pos/sales/${s.id}`} className="mr-2 text-xs font-semibold text-brand-600 hover:underline">
                                            {s.invoice_no}
                                        </Link>
                                    ))
                                ) : (
                                    <span className="text-xs text-ink-soft">—</span>
                                )}
                            </td>
                            <td className="px-4 py-3">
                                {rx.image_path ? (
                                    <button type="button" onClick={() => setPreviewImage(rx.image_path)} className="text-xs font-semibold text-brand-600 hover:underline">
                                        {t('View Rx')}
                                    </button>
                                ) : (
                                    <span className="text-xs text-ink-soft">—</span>
                                )}
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={prescriptions.links} />

            <Modal open={open} onClose={() => setOpen(false)} title={t('Record Prescription')}>
                <form onSubmit={submit} className="space-y-3">
                    <Field label={t('Patient')} error={form.errors.patient_id}>
                        <Select value={form.data.patient_id} onChange={(e) => form.setData('patient_id', e.target.value)}>
                            <option value="">{t('Walk-in Patient')}</option>
                            {patients.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name} {p.phone ? `(${p.phone})` : ''}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Registered Doctor')} error={form.errors.doctor_id}>
                        <Select value={form.data.doctor_id} onChange={(e) => onDoctorSelect(e.target.value)}>
                            <option value="">{t('Enter manually below')}</option>
                            {doctors.map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.name} ({d.slmc_reg_no})
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={t('Doctor Name')} error={form.errors.doctor_name_manual}>
                            <Input value={form.data.doctor_name_manual} onChange={(e) => form.setData('doctor_name_manual', e.target.value)} />
                        </Field>
                        <Field label={t('SLMC No')} error={form.errors.slmc_no}>
                            <Input value={form.data.slmc_no} onChange={(e) => form.setData('slmc_no', e.target.value)} />
                        </Field>
                    </div>
                    <Field label={t('Prescription Image')} error={form.errors.image}>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => form.setData('image', e.target.files?.[0] ?? null)}
                            className="w-full text-xs text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-700"
                        />
                    </Field>
                    <Field label={t('Clinical Notes')} error={form.errors.notes}>
                        <Input value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} />
                    </Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setOpen(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{t('Save')}</Button>
                    </div>
                </form>
            </Modal>

            <Modal open={Boolean(previewImage)} onClose={() => setPreviewImage(null)} title={t('Prescription Image')} wide>
                {previewImage && <img src={previewImage} alt="Prescription" className="mx-auto max-h-[70vh] rounded-lg object-contain" />}
            </Modal>
        </>
    );
}
