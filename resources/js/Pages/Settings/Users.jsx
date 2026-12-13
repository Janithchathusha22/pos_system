import { Head, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Checkbox, Field, Input, Modal, PageHeader, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';

const blank = { name: '', email: '', password: '', pin: '', role: 'cashier', branch_id: '', locale: 'en', is_active: true };

export default function Users({ users, roles }) {
    const { t } = useT();
    const { branches, locales, auth } = usePage().props;
    const [editing, setEditing] = useState(null);
    const [branchModal, setBranchModal] = useState(false);
    const form = useForm(blank);
    const branchForm = useForm({ name: '', code: '', address: '' });

    const open = (user) => {
        form.clearErrors();
        form.setData(user ? { ...blank, ...user, password: '', pin: '' } : { ...blank, branch_id: branches[0]?.id ?? '' });
        setEditing(user ?? 'new');
    };

    const submit = (event) => {
        event.preventDefault();
        const options = { preserveScroll: true, onSuccess: () => setEditing(null) };
        if (editing === 'new') form.post('/settings/users', options);
        else form.put(`/settings/users/${editing.id}`, options);
    };

    return (
        <>
            <Head title={t('Users')} />
            <PageHeader
                title={t('Users & branches')}
                actions={
                    <>
                        {(auth?.user?.is_owner || auth?.user?.roles?.includes?.('owner')) && (
                            <Button variant="secondary" onClick={() => setBranchModal(true)}>
                                + {t('Branch')}
                            </Button>
                        )}
                        <Button onClick={() => open(null)}>+ {t('Add user')}</Button>
                    </>
                }
            />
            <Card padded={false}>
                <Table head={[t('Name'), t('Email'), t('Role'), t('Branch'), t('Language'), '']}>
                    {users.map((user) => (
                        <tr key={user.id} className={user.is_active ? '' : 'opacity-50'}>
                            <td className="px-4 py-2.5 font-semibold">{user.name}</td>
                            <td className="px-4 py-2.5">{user.email}</td>
                            <td className="px-4 py-2.5">
                                <Badge tone={user.role === 'owner' ? 'brand' : 'neutral'}>{t(user.role)}</Badge>
                            </td>
                            <td className="px-4 py-2.5">{user.branch}</td>
                            <td className="px-4 py-2.5">{locales[user.locale]}</td>
                            <td className="px-4 py-2.5 text-right">
                                <button type="button" onClick={() => open(user)} className="font-semibold text-brand-700 hover:underline">
                                    {t('Edit')}
                                </button>
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>

            <Modal open={Boolean(editing)} title={editing === 'new' ? t('Add user') : t('Edit user')} onClose={() => setEditing(null)}>
                <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
                    <Field label={t('Name')} error={form.errors.name}>
                        <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
                    </Field>
                    <Field label={t('Email')} error={form.errors.email}>
                        <Input type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} />
                    </Field>
                    <Field label={t('Password')} hint={editing !== 'new' ? t('Leave blank to keep') : ''} error={form.errors.password}>
                        <Input type="password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} />
                    </Field>
                    <Field label={t('PIN (voids & approvals)')} hint={t('4–6 digits')} error={form.errors.pin}>
                        <Input type="password" inputMode="numeric" value={form.data.pin} onChange={(e) => form.setData('pin', e.target.value)} />
                    </Field>
                    <Field label={t('Role')} error={form.errors.role}>
                        <Select value={form.data.role ?? ''} onChange={(e) => form.setData('role', e.target.value)}>
                            {roles.map((role) => (
                                <option key={role} value={role}>
                                    {t(role)}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Branch')} error={form.errors.branch_id}>
                        <Select value={form.data.branch_id ?? ''} onChange={(e) => form.setData('branch_id', e.target.value)}>
                            {branches.map((branch) => (
                                <option key={branch.id} value={branch.id}>
                                    {branch.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Language')}>
                        <Select value={form.data.locale} onChange={(e) => form.setData('locale', e.target.value)}>
                            {Object.entries(locales).map(([code, label]) => (
                                <option key={code} value={code}>
                                    {label}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <div className="flex items-end pb-2">
                        <Checkbox label={t('Active')} checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                    </div>
                    <Button type="submit" className="sm:col-span-2" disabled={form.processing}>
                        {t('Save')}
                    </Button>
                </form>
            </Modal>

            <Modal open={branchModal} title={t('Add branch')} onClose={() => setBranchModal(false)}>
                <form
                    className="space-y-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        branchForm.post('/settings/branches', { onSuccess: () => (setBranchModal(false), branchForm.reset()) });
                    }}
                >
                    <Field label={t('Branch name')} error={branchForm.errors.name}>
                        <Input value={branchForm.data.name} onChange={(e) => branchForm.setData('name', e.target.value)} placeholder="Kandy" />
                    </Field>
                    <Field label={t('Code (used in invoice numbers)')} error={branchForm.errors.code}>
                        <Input value={branchForm.data.code} onChange={(e) => branchForm.setData('code', e.target.value)} placeholder="KDY" />
                    </Field>
                    <Field label={t('Address')}>
                        <Input value={branchForm.data.address} onChange={(e) => branchForm.setData('address', e.target.value)} />
                    </Field>
                    <Button type="submit" className="w-full" disabled={branchForm.processing}>
                        {t('Save')}
                    </Button>
                </form>
            </Modal>
        </>
    );
}
