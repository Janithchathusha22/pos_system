import { Head, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Checkbox, Field, Input, Modal, PageHeader, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';

function AdminForm({ admin, isSelf, onDone }) {
    const { t } = useT();
    const form = useForm({
        name: admin?.name ?? '',
        email: admin?.email ?? '',
        phone: admin?.phone ?? '',
        password: '',
        is_active: admin?.is_active ?? true,
    });
    const { data, setData, errors } = form;
    const options = { preserveScroll: true, onSuccess: onDone };

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                if (admin) form.put(`/admin/admins/${admin.id}`, options);
                else form.post('/admin/admins', options);
            }}
        >
            <Field label={t('Name')} error={errors.name}>
                <Input required value={data.name} onChange={(e) => setData('name', e.target.value)} />
            </Field>
            <Field label={t('Login email')} error={errors.email}>
                <Input type="email" required autoComplete="off" value={data.email} onChange={(e) => setData('email', e.target.value)} />
            </Field>
            <Field label={t('Mobile number for SMS')} error={errors.phone} hint={t('Gets an SMS when a new shop signs up. Leave empty for no SMS.')}>
                <Input value={data.phone} placeholder="077 123 4567" onChange={(e) => setData('phone', e.target.value)} />
            </Field>
            <Field
                label={admin ? t('New password') : t('Password')}
                error={errors.password}
                hint={admin ? t('Leave empty to keep the current password.') : t('At least 10 characters')}
            >
                <Input
                    type="password"
                    required={!admin}
                    minLength={10}
                    autoComplete="new-password"
                    value={data.password}
                    onChange={(e) => setData('password', e.target.value)}
                />
            </Field>
            {admin && !isSelf && (
                <Field error={errors.is_active}>
                    <Checkbox label={t('Can sign in')} checked={data.is_active} onChange={(e) => setData('is_active', e.target.checked)} />
                </Field>
            )}
            <div className="flex justify-end">
                <Button type="submit" disabled={form.processing}>
                    {admin ? t('Save') : t('Create super admin')}
                </Button>
            </div>
        </form>
    );
}

export default function Admins({ admins = [] }) {
    const { t } = useT();
    const { auth } = usePage().props;
    const [editing, setEditing] = useState(null);
    const close = () => setEditing(null);
    const noPhones = !admins.some((admin) => admin.is_active && admin.phone);

    return (
        <>
            <Head title={t('Super Admins')} />
            <PageHeader
                title={t('Super Admins')}
                subtitle={t('Each super admin has full access to this panel and gets an SMS when a new shop signs up.')}
                actions={<Button onClick={() => setEditing('new')}>+ {t('Add super admin')}</Button>}
            />
            {noPhones && (
                <div className="mb-4 rounded-xl bg-saffron-100 px-4 py-3 text-sm text-saffron-700">
                    {t('No super admin has a mobile number yet, so nobody gets an SMS for new sign-ups.')}
                </div>
            )}
            <Card padded={false}>
                <Table head={[t('Name'), t('Mobile number'), t('Status'), { label: t('Actions'), right: true }]}>
                    {admins.map((admin) => (
                        <tr key={admin.id}>
                            <td className="px-4 py-3">
                                <div className="font-bold">
                                    {admin.name} {admin.id === auth.user.id && <span className="text-xs font-medium text-ink-soft">({t('you')})</span>}
                                </div>
                                <div className="text-xs text-ink-soft">{admin.email}</div>
                            </td>
                            <td className="tabular px-4 py-3">{admin.phone || <span className="text-ink-soft">{t('No SMS')}</span>}</td>
                            <td className="px-4 py-3">
                                <Badge tone={admin.is_active ? 'brand' : 'danger'}>{t(admin.is_active ? 'Active' : 'Deactivated')}</Badge>
                            </td>
                            <td className="px-4 py-3 text-right">
                                <Button size="sm" variant="secondary" onClick={() => setEditing(admin)}>
                                    {t('Edit')}
                                </Button>
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
            <Modal open={editing !== null} onClose={close} title={editing === 'new' ? t('Add super admin') : t('Edit super admin')}>
                {editing !== null && (
                    <AdminForm admin={editing === 'new' ? null : editing} isSelf={editing?.id === auth.user.id} onDone={close} />
                )}
            </Modal>
        </>
    );
}
