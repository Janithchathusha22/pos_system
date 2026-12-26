import { Head, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Checkbox, Empty, Field, Input, PageHeader, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';

function UberKeys({ uber, webhookUrl }) {
    const { t } = useT();
    const form = useForm({ client_id: uber.client_id, client_secret: '', environment: uber.environment, is_enabled: uber.is_enabled });
    const { data, setData, errors } = form;

    return (
        <Card title="Uber Eats">
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.put('/admin/delivery/uber', { preserveScroll: true, onSuccess: () => setData('client_secret', '') });
                }}
            >
                <p className="text-sm text-ink-soft">{t('Uber must approve your company first. Then copy the keys from the Uber developer dashboard.')}</p>
                <Field label={t('Client ID')} error={errors.client_id}>
                    <Input required autoComplete="off" value={data.client_id} onChange={(e) => setData('client_id', e.target.value)} />
                </Field>
                <Field label={t('Client secret')} error={errors.client_secret} hint={uber.has_secret ? t('Saved. Leave empty to keep it.') : undefined}>
                    <Input type="password" autoComplete="new-password" value={data.client_secret} onChange={(e) => setData('client_secret', e.target.value)} />
                </Field>
                <Field label={t('Mode')} error={errors.environment}>
                    <Select value={data.environment} onChange={(e) => setData('environment', e.target.value)}>
                        <option value="sandbox">{t('Test (sandbox)')}</option>
                        <option value="production">{t('Real orders (production)')}</option>
                    </Select>
                </Field>
                <Field label={t('Webhook URL (paste this in the Uber dashboard)')}>
                    <Input readOnly value={webhookUrl} onFocus={(e) => e.target.select()} />
                </Field>
                <Checkbox label={t('Receive orders from Uber Eats')} checked={data.is_enabled} onChange={(e) => setData('is_enabled', e.target.checked)} />
                <div className="flex justify-end gap-2">
                    {uber.has_secret && (
                        <Button variant="secondary" onClick={() => router.post('/admin/delivery/uber/test', {}, { preserveScroll: true })}>
                            {t('Test keys')}
                        </Button>
                    )}
                    <Button type="submit" disabled={form.processing}>
                        {t('Save')}
                    </Button>
                </div>
            </form>
        </Card>
    );
}

function GivePermission({ shops, branches }) {
    const { t } = useT();
    const form = useForm({ platform: 'uber_eats', branch_id: '', external_store_id: '' });
    const { data, setData, errors } = form;
    const [shopId, setShopId] = useState('');
    const shopBranches = branches.filter((branch) => String(branch.tenant_id) === shopId);

    const chooseShop = (id) => {
        setShopId(id);
        const own = branches.filter((branch) => String(branch.tenant_id) === id);
        setData('branch_id', own.length === 1 ? String(own[0].id) : '');
    };

    return (
        <Card title={t('Give a shop permission')}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post('/admin/delivery/connections', {
                        preserveScroll: true,
                        onSuccess: () => {
                            setShopId('');
                            setData({ platform: data.platform, branch_id: '', external_store_id: '' });
                        },
                    });
                }}
            >
                <Field label={t('Platform')} error={errors.platform}>
                    <Select value={data.platform} onChange={(e) => setData((prev) => ({ ...prev, platform: e.target.value, external_store_id: '' }))}>
                        <option value="uber_eats">Uber Eats</option>
                        <option value="pickme">PickMe Food</option>
                    </Select>
                </Field>
                <Field label={t('Shop')}>
                    <Select required value={shopId} onChange={(e) => chooseShop(e.target.value)}>
                        <option value="">{t('Choose...')}</option>
                        {shops.map((shop) => (
                            <option key={shop.id} value={shop.id}>
                                {shop.name}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label={t('Branch')} error={errors.branch_id}>
                    <Select required value={data.branch_id} onChange={(e) => setData('branch_id', e.target.value)}>
                        <option value="">{t('Choose...')}</option>
                        {shopBranches.map((branch) => (
                            <option key={branch.id} value={branch.id}>
                                {branch.name}
                            </option>
                        ))}
                    </Select>
                </Field>
                {data.platform === 'uber_eats' ? (
                    <Field label={t('Uber store ID')} error={errors.external_store_id} hint={t('Needed for automatic orders. You can add it later.')}>
                        <Input value={data.external_store_id} placeholder="00000000-0000-0000-0000-000000000000" onChange={(e) => setData('external_store_id', e.target.value.trim().toLowerCase())} />
                    </Field>
                ) : (
                    <p className="rounded-xl bg-saffron-100 px-3 py-2 text-xs font-semibold text-saffron-700">
                        {t('PickMe has no public order connection. The shop types PickMe orders in the Online Orders screen.')}
                    </p>
                )}
                <div className="flex justify-end">
                    <Button type="submit" disabled={form.processing}>
                        {t('Give permission')}
                    </Button>
                </div>
            </form>
        </Card>
    );
}

function StoreId({ connection }) {
    const { t } = useT();
    const form = useForm({ external_store_id: connection.external_store_id ?? '' });
    if (connection.platform !== 'uber_eats') return <span className="text-xs text-ink-soft">{t('Orders typed by the shop')}</span>;
    const changed = form.data.external_store_id !== (connection.external_store_id ?? '');
    return (
        <form
            className="flex items-start gap-2"
            onSubmit={(e) => {
                e.preventDefault();
                form.put(`/admin/delivery/connections/${connection.id}`, { preserveScroll: true });
            }}
        >
            <Field error={form.errors.external_store_id} className="flex-1">
                <Input aria-label={t('Uber store ID')} value={form.data.external_store_id} placeholder={t('No store ID yet')} onChange={(e) => form.setData('external_store_id', e.target.value.trim().toLowerCase())} />
            </Field>
            {changed && (
                <Button size="sm" type="submit" disabled={form.processing}>
                    {t('Save')}
                </Button>
            )}
        </form>
    );
}

export default function DeliveryPlatforms({ uber, webhookUrl, connections = [], shops = [], branches = [] }) {
    const { t } = useT();
    return (
        <>
            <Head title={t('Uber Eats & PickMe')} />
            <PageHeader title={t('Uber Eats & PickMe')} subtitle={t('Connect Uber Eats and choose which shops may take online orders.')} />
            <div className="grid items-start gap-5 lg:grid-cols-2">
                <UberKeys uber={uber} webhookUrl={webhookUrl} />
                <GivePermission shops={shops} branches={branches} />
            </div>
            <Card title={t('Shops with permission')} padded={false} className="mt-6">
                <Table
                    head={[t('Shop'), t('Platform'), t('Uber store ID'), t('Status'), { label: t('Actions'), right: true }]}
                    empty={connections.length === 0 && <Empty>{t('No shop has permission yet.')}</Empty>}
                >
                    {connections.map((connection) => (
                        <tr key={connection.id}>
                            <td className="px-4 py-3">
                                <div className="font-semibold">{connection.tenant?.name}</div>
                                <div className="text-xs text-ink-soft">{connection.branch?.name}</div>
                            </td>
                            <td className="px-4 py-3">{t(connection.platform)}</td>
                            <td className="min-w-72 px-4 py-3">
                                <StoreId key={connection.external_store_id} connection={connection} />
                            </td>
                            <td className="px-4 py-3">
                                <Badge tone={connection.is_allowed ? 'brand' : 'neutral'}>{t(connection.is_allowed ? 'Allowed' : 'Stopped')}</Badge>
                            </td>
                            <td className="px-4 py-3 text-right">
                                <Button
                                    size="sm"
                                    variant={connection.is_allowed ? 'danger' : 'primary'}
                                    onClick={() => router.put(`/admin/delivery/connections/${connection.id}`, { is_allowed: !connection.is_allowed }, { preserveScroll: true })}
                                >
                                    {t(connection.is_allowed ? 'Stop' : 'Allow')}
                                </Button>
                            </td>
                        </tr>
                    ))}
                </Table>
            </Card>
        </>
    );
}
