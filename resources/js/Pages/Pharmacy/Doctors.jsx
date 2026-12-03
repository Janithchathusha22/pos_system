import { Head, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Pagination, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';

export default function Doctors({ doctors, filters }) {
    const { t } = useT();
    const [search, setSearch] = useState(filters.search ?? '');
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(null);

    const form = useForm({
        name: '',
        slmc_reg_no: '',
        specialization: '',
        hospital: '',
        phone: '',
    });

    const openCreate = () => {
        setEditing(null);
        form.reset();
        setOpen(true);
    };

    const openEdit = (doc) => {
        setEditing(doc);
        form.setData({
            name: doc.name ?? '',
            slmc_reg_no: doc.slmc_reg_no ?? '',
            specialization: doc.specialization ?? '',
            hospital: doc.hospital ?? '',
            phone: doc.phone ?? '',
        });
        setOpen(true);
    };

    const submit = (e) => {
        e.preventDefault();
        if (editing) {
            form.put(`/pharmacy/doctors/${editing.id}`, { onSuccess: () => setOpen(false) });
        } else {
            form.post('/pharmacy/doctors', { onSuccess: () => setOpen(false) });
        }
    };

    const applySearch = (e) => {
        e.preventDefault();
        router.get('/pharmacy/doctors', { search }, { preserveState: true, replace: true });
    };

    return (
        <>
            <Head title={t('Doctors')} />
            <PageHeader
                title={t('Doctors')}
                subtitle={t('SLMC registered prescribers for Rx and Controlled Drug compliance.')}
                actions={<Button onClick={openCreate}>+ {t('Add Doctor')}</Button>}
            />

            <Card padded={false}>
                <form onSubmit={applySearch} className="flex gap-2 border-b border-line p-3">
                    <Input placeholder={t('Search by doctor name, SLMC No, or specialization...')} value={search} onChange={(e) => setSearch(e.target.value)} />
                    <Button type="submit" variant="secondary">{t('Search')}</Button>
                </form>

                <Table
                    head={[t('Doctor'), t('SLMC Reg No'), t('Specialization'), t('Hospital'), t('Phone'), { label: t('Rx Count'), right: true }, '']}
                    empty={doctors.data.length === 0 && <Empty>{t('No doctors registered yet.')}</Empty>}
                >
                    {doctors.data.map((doc) => (
                        <tr key={doc.id} className="hover:bg-paper/60">
                            <td className="px-4 py-3 font-medium">{doc.name}</td>
                            <td className="px-4 py-3">
                                <Badge tone="brand">{doc.slmc_reg_no || '—'}</Badge>
                            </td>
                            <td className="px-4 py-3 text-ink-soft">{doc.specialization || '—'}</td>
                            <td className="px-4 py-3 text-ink-soft">{doc.hospital || '—'}</td>
                            <td className="px-4 py-3 text-ink-soft">{doc.phone || '—'}</td>
                            <td className="tabular px-4 py-3 text-right font-semibold">{doc.prescriptions_count ?? 0}</td>
                            <td className="px-4 py-3 text-right">
                                <button type="button" onClick={() => openEdit(doc)} className="text-xs font-semibold text-brand-600 hover:underline">
                                    {t('Edit')}
                                </button>
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Pagination links={doctors.links} />

            <Modal open={open} onClose={() => setOpen(false)} title={editing ? t('Edit Doctor') : t('Add Doctor')}>
                <form onSubmit={submit} className="space-y-3">
                    <Field label={t('Doctor Name')} error={form.errors.name}>
                        <Input placeholder="Dr. Nalin Wijesinghe" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
                    </Field>
                    <Field label={t('SLMC Reg No')} error={form.errors.slmc_reg_no}>
                        <Input placeholder="SLMC-24810" value={form.data.slmc_reg_no} onChange={(e) => form.setData('slmc_reg_no', e.target.value)} />
                    </Field>
                    <Field label={t('Specialization')} error={form.errors.specialization}>
                        <Input placeholder="General Physician / Cardiologist" value={form.data.specialization} onChange={(e) => form.setData('specialization', e.target.value)} />
                    </Field>
                    <Field label={t('Hospital / Clinic')} error={form.errors.hospital}>
                        <Input placeholder="National Hospital Colombo" value={form.data.hospital} onChange={(e) => form.setData('hospital', e.target.value)} />
                    </Field>
                    <Field label={t('Phone')} error={form.errors.phone}>
                        <Input placeholder="0771 234 567" value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                    </Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setOpen(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{t('Save')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
