import { Head, router, useForm } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import SmsGatewayForm from '../../Components/SmsGatewayForm';
import { textareaClass } from '../../Components/SmsPanels';
import { Badge, Button, Card, Checkbox, Empty, Field, Input, Modal, Select, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

const PERIOD_DAYS = 30;

function addDays(date, days) {
    const result = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(result.getTime())) return '';
    result.setUTCDate(result.getUTCDate() + days);
    return result.toISOString().slice(0, 10);
}

function CreateShopForm({ industries, today, onDone }) {
    const { t } = useT();
    const form = useForm({
        shop_name: '',
        industry: industries[0] ?? '',
        locale: 'en',
        phone: '',
        owner_name: '',
        email: '',
        password: '',
        monthly_fee: '',
        starts_at: today,
        ends_at: addDays(today, PERIOD_DAYS),
    });
    const { data, setData, errors } = form;
    const input = (name, label, props = {}) => (
        <Field label={label} error={errors[name]}>
            <Input value={data[name]} onChange={(e) => setData(name, e.target.value)} {...props} />
        </Field>
    );

    return (
        <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
                e.preventDefault();
                form.post('/admin/shops', { preserveScroll: true, onSuccess: onDone });
            }}
        >
            {input('shop_name', t('Shop name'), { required: true })}
            <Field label={t('Business type')} error={errors.industry}>
                <Select value={data.industry} onChange={(e) => setData('industry', e.target.value)} className="capitalize">
                    {industries.map((industry) => (
                        <option key={industry} value={industry}>
                            {industry}
                        </option>
                    ))}
                </Select>
            </Field>
            {input('owner_name', t('Owner name'), { required: true })}
            {input('phone', t('Mobile number for SMS'), { required: true, placeholder: '077 123 4567' })}
            {input('email', t('Login email'), { required: true, type: 'email', autoComplete: 'off' })}
            {input('password', t('Password (at least 8 characters)'), { required: true, type: 'password', autoComplete: 'new-password' })}
            {input('monthly_fee', t('Monthly fee (LKR)'), { required: true, type: 'number', min: 0, step: '0.01' })}
            <Field label={t('Language')} error={errors.locale}>
                <Select value={data.locale} onChange={(e) => setData('locale', e.target.value)}>
                    <option value="en">English</option>
                    <option value="si">සිංහල</option>
                    <option value="ta">தமிழ்</option>
                </Select>
            </Field>
            <Field label={t('Active date')} error={errors.starts_at}>
                <Input
                    type="date"
                    required
                    value={data.starts_at}
                    onChange={(e) => setData({ ...data, starts_at: e.target.value, ends_at: addDays(e.target.value, PERIOD_DAYS) })}
                />
            </Field>
            {input('ends_at', t('End date (30 days)'), { type: 'date' })}
            <div className="flex justify-end sm:col-span-2">
                <Button type="submit" disabled={form.processing}>
                    {t('Create account')}
                </Button>
            </div>
        </form>
    );
}

function ApproveForm({ shop, today, smsReady, onDone }) {
    const { t } = useT();
    const canSms = smsReady && shop.can_receive_sms;
    const form = useForm({ monthly_fee: shop.monthly_fee || '', starts_at: today, ends_at: addDays(today, PERIOD_DAYS), send_sms: canSms });
    const { data, setData, errors } = form;

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(`/admin/shops/${shop.id}/approve`, { preserveScroll: true, onSuccess: onDone });
            }}
        >
            <div className="rounded-xl bg-paper p-3 text-sm">
                <b>{shop.owner_name}</b>
                <div className="text-xs text-ink-soft">
                    {shop.owner_email} · {shop.phone} · <span className="capitalize">{shop.industry}</span>
                </div>
            </div>
            <Field label={t('Monthly fee (LKR)')} error={errors.monthly_fee}>
                <Input type="number" min={0} step="0.01" required value={data.monthly_fee} onChange={(e) => setData('monthly_fee', e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
                <Field label={t('Active date')} error={errors.starts_at}>
                    <Input
                        type="date"
                        required
                        value={data.starts_at}
                        onChange={(e) => setData({ ...data, starts_at: e.target.value, ends_at: addDays(e.target.value, PERIOD_DAYS) })}
                    />
                </Field>
                <Field label={t('End date (30 days)')} error={errors.ends_at}>
                    <Input type="date" required value={data.ends_at} onChange={(e) => setData('ends_at', e.target.value)} />
                </Field>
            </div>
            <Checkbox label={t('Tell the owner by SMS')} checked={data.send_sms} disabled={!canSms} onChange={(e) => setData('send_sms', e.target.checked)} />
            <div className="flex justify-end">
                <Button type="submit" disabled={form.processing}>
                    ✓ {t('Approve shop')}
                </Button>
            </div>
        </form>
    );
}

function PaidForm({ shop, today, smsReady, onDone }) {
    const { t } = useT();
    const canSms = smsReady && shop.can_receive_sms;
    const form = useForm({ months: 1, amount: shop.monthly_fee, note: '', send_sms: canSms, expected_end: shop.subscription_expires_at });
    const { data, setData, errors } = form;
    const from = shop.subscription_expires_at && shop.subscription_expires_at >= today ? shop.subscription_expires_at : today;

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(`/admin/shops/${shop.id}/paid`, { preserveScroll: true, onSuccess: onDone });
            }}
        >
            <div className="grid grid-cols-2 gap-4">
                <Field label={t('Months')} error={errors.months ?? errors.expected_end}>
                    <Input
                        type="number"
                        min={1}
                        max={24}
                        required
                        value={data.months}
                        onChange={(e) => setData({ ...data, months: e.target.value, amount: shop.monthly_fee * Number(e.target.value || 0) })}
                    />
                </Field>
                <Field label={t('Amount paid (LKR)')} error={errors.amount}>
                    <Input type="number" min={0} step="0.01" required value={data.amount} onChange={(e) => setData('amount', e.target.value)} />
                </Field>
            </div>
            <Field label={t('Note (optional)')} error={errors.note}>
                <Input value={data.note} maxLength={255} onChange={(e) => setData('note', e.target.value)} />
            </Field>
            <Checkbox label={t('Send a confirmation SMS')} checked={data.send_sms} disabled={!canSms} onChange={(e) => setData('send_sms', e.target.checked)} />
            <div className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700">
                {t('New end date')}: <b>{addDays(from, PERIOD_DAYS * Number(data.months || 0))}</b>
            </div>
            <div className="flex justify-end">
                <Button type="submit" disabled={form.processing}>
                    ✓ {t('Confirm paid')}
                </Button>
            </div>
            {shop.payments.length > 0 && (
                <div className="border-t border-line pt-3">
                    <div className="mb-2 text-xs font-bold text-ink-soft">{t('Payment history')}</div>
                    <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
                        {shop.payments.map((payment) => (
                            <li key={payment.id} className="flex justify-between gap-3">
                                <span>
                                    {payment.paid_on} · {payment.period_start} → {payment.period_end}
                                    {payment.note ? ` · ${payment.note}` : ''}
                                </span>
                                <b className="tabular whitespace-nowrap">{money(payment.amount)}</b>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </form>
    );
}

function PermissionsForm({ shop, featureLabels, moduleLabels, onDone }) {
    const { t } = useT();
    const stateOf = (key, isModule) => {
        if (shop.blocked_features.includes(key)) return 'blocked';
        return isModule || shop.features.includes(key) ? 'on' : 'off';
    };
    const form = useForm({
        permissions: Object.fromEntries([
            ...Object.keys(featureLabels).map((key) => [key, stateOf(key, false)]),
            ...Object.keys(moduleLabels).map((key) => [key, stateOf(key, true)]),
        ]),
    });
    const { permissions } = form.data;

    const group = (title, labels, isModule) => (
        <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">{title}</h4>
            <ul className="divide-y divide-line rounded-xl border border-line">
                {Object.entries(labels).map(([key, label]) => (
                    <li key={key} className="flex items-center justify-between gap-3 px-3 py-2">
                        <span className={`text-sm ${permissions[key] === 'blocked' ? 'text-ink-soft line-through' : ''}`}>{t(label)}</span>
                        <Select
                            aria-label={label}
                            className="!h-8 !w-44 shrink-0 text-xs"
                            value={permissions[key]}
                            onChange={(e) => form.setData('permissions', { ...permissions, [key]: e.target.value })}
                        >
                            <option value="on">{t('On')}</option>
                            {!isModule && <option value="off">{t('Off (owner can turn on)')}</option>}
                            <option value="blocked">{t('Removed')}</option>
                        </Select>
                    </li>
                ))}
            </ul>
        </div>
    );

    return (
        <form
            className="space-y-5"
            onSubmit={(e) => {
                e.preventDefault();
                form.put(`/admin/shops/${shop.id}/permissions`, { preserveScroll: true, onSuccess: onDone });
            }}
        >
            <div className="max-h-[55vh] space-y-5 overflow-y-auto pr-1">
                {group(t('Main functions'), moduleLabels, true)}
                {group(t('Business functions'), featureLabels, false)}
            </div>
            <div className="flex justify-end">
                <Button type="submit" disabled={form.processing}>
                    {t('Save permissions')}
                </Button>
            </div>
        </form>
    );
}

function WarningForm({ shop, smsReady, onDone }) {
    const { t } = useT();
    const canSms = smsReady && shop.can_receive_sms;
    const form = useForm({ message: '', send_sms: false });

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(`/admin/shops/${shop.id}/warning`, { preserveScroll: true, onSuccess: onDone });
            }}
        >
            <Field label={t('Warning message')} error={form.errors.message} hint={t('Shown at the top of the shop until a manager closes it.')}>
                <textarea
                    rows={4}
                    maxLength={500}
                    required
                    className={textareaClass}
                    value={form.data.message}
                    onChange={(e) => form.setData('message', e.target.value)}
                />
            </Field>
            <Checkbox
                label={canSms ? `${t('Also send as SMS to')} ${shop.phone}` : t('SMS needs your gateway and a mobile number for this shop')}
                checked={form.data.send_sms}
                disabled={!canSms}
                onChange={(e) => form.setData('send_sms', e.target.checked)}
            />
            <div className="flex justify-end">
                <Button type="submit" variant="danger" disabled={form.processing}>
                    {t('Send warning')}
                </Button>
            </div>
        </form>
    );
}

function DetailsForm({ shop, onDone }) {
    const { t } = useT();
    const form = useForm({
        plan: shop.plan,
        monthly_fee: shop.monthly_fee,
        phone: shop.can_receive_sms ? shop.phone : '',
        subscription_starts_at: shop.subscription_starts_at ?? '',
        subscription_expires_at: shop.subscription_expires_at ?? '',
    });
    const { data, setData, errors } = form;

    return (
        <form
            className="grid grid-cols-2 gap-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.put(`/admin/shops/${shop.id}`, { preserveScroll: true, onSuccess: onDone });
            }}
        >
            <Field label={t('Active date')} error={errors.subscription_starts_at}>
                <Input type="date" value={data.subscription_starts_at} onChange={(e) => setData('subscription_starts_at', e.target.value)} />
            </Field>
            <Field label={t('End date')} error={errors.subscription_expires_at} hint={t('Empty = no end date')}>
                <Input type="date" value={data.subscription_expires_at} onChange={(e) => setData('subscription_expires_at', e.target.value)} />
            </Field>
            <Field label={t('Monthly fee (LKR)')} error={errors.monthly_fee}>
                <Input type="number" min={0} step="0.01" value={data.monthly_fee} onChange={(e) => setData('monthly_fee', e.target.value)} />
            </Field>
            <Field label={t('Plan')} error={errors.plan}>
                <Select value={data.plan} onChange={(e) => setData('plan', e.target.value)}>
                    <option value="trial">Trial</option>
                    <option value="starter">Starter</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                </Select>
            </Field>
            <Field
                className="col-span-2"
                label={t('Mobile number for SMS')}
                error={errors.phone}
                hint={!shop.can_receive_sms && shop.phone ? `${shop.phone} ${t('cannot receive SMS')}` : undefined}
            >
                <Input value={data.phone} placeholder="077 123 4567" onChange={(e) => setData('phone', e.target.value)} />
            </Field>
            <div className="col-span-2 flex justify-end">
                <Button type="submit" disabled={form.processing}>
                    {t('Save')}
                </Button>
            </div>
        </form>
    );
}

export default function Shops({ tenants = [], stats = {}, featureLabels = {}, moduleLabels = {}, industries = [], smsReady = false, today }) {
    const { t } = useT();
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [dialog, setDialog] = useState(null);
    const close = () => setDialog(null);
    const pendingCount = tenants.filter((tenant) => tenant.subscription_status === 'pending').length;
    const shop = tenants.find((tenant) => tenant.id === dialog?.shopId);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return tenants.filter((tenant) => {
            if (statusFilter === 'active' && !tenant.is_active_sub) return false;
            if (statusFilter === 'due' && !(tenant.is_active_sub && tenant.days_left !== null && tenant.days_left <= 5)) return false;
            if (statusFilter === 'pending' && tenant.subscription_status !== 'pending') return false;
            if (statusFilter === 'locked' && (tenant.is_active_sub || tenant.subscription_status === 'pending')) return false;
            return !q || [tenant.name, tenant.industry, tenant.phone].some((value) => (value || '').toLowerCase().includes(q));
        });
    }, [tenants, search, statusFilter]);

    const setStatus = (tenant, status) => router.put(`/admin/shops/${tenant.id}`, { subscription_status: status }, { preserveScroll: true });

    const titles = {
        create: t('Create account'),
        approve: `${t('Approve')} · ${shop?.name}`,
        reject: `${t('Reject')} · ${shop?.name}`,
        paid: `${t('Payment')} · ${shop?.name}`,
        permissions: `${t('Permissions')} · ${shop?.name}`,
        warning: `${t('Send warning')} · ${shop?.name}`,
        sms: `${t('SMS gateway')} · ${shop?.name}`,
        details: `${t('Edit subscription')} · ${shop?.name}`,
        deactivate: `${t('Deactivate')} · ${shop?.name}`,
    };

    return (
        <>
            <Head title={t('Super Admin')} />
            <TechHero
                eyebrow={t('SUPER ADMIN')}
                title={t('Shops & Monthly Subscriptions')}
                subtitle={t('Create accounts, choose what each shop can use, record payments and send warnings.')}
                accent="violet"
                stats={[
                    { label: t('Total Client Shops'), value: stats.total_shops ?? 0 },
                    { label: t('Active / Trial'), value: stats.active_shops ?? 0, tone: 'text-emerald-300' },
                    { label: t('Suspended / Expired'), value: stats.suspended_or_expired ?? 0, tone: 'text-rose-400' },
                    { label: t('Platform Sales Volume'), value: money(stats.platform_gmv ?? 0, 'LKR'), tone: 'text-amber-300' },
                ]}
            >
                <Button variant="accent" onClick={() => setDialog({ type: 'create' })}>
                    + {t('Create account')}
                </Button>
            </TechHero>

            {pendingCount > 0 && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/25 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-700">
                    <span>
                        {t('New sign-ups waiting for approval')}: {pendingCount}
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => setStatusFilter('pending')}>
                        {t('Show')}
                    </Button>
                </div>
            )}

            {!smsReady && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-saffron-100 px-4 py-3 text-sm text-saffron-700">
                    <span>{t('Payment reminder SMS are not being sent: your SMS gateway is not set up.')}</span>
                    <Button size="sm" variant="secondary" href="/admin/sms">
                        {t('Set up SMS')}
                    </Button>
                </div>
            )}

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                    {[
                        ['all', `${t('All')} (${tenants.length})`],
                        ['pending', `${t('Waiting for approval')} (${pendingCount})`],
                        ['active', t('Active')],
                        ['due', t('Ending in 5 days')],
                        ['locked', t('Deactivated / Expired')],
                    ].map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setStatusFilter(key)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                                statusFilter === key ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('Search shop name, industry, phone...')}
                    className="!h-9 sm:!w-72"
                />
            </div>

            <Card className="overflow-hidden" padded={false}>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                            <tr>
                                <th className="px-4 py-3">{t('Shop')}</th>
                                <th className="px-4 py-3">{t('Status')}</th>
                                <th className="px-4 py-3">{t('Active date → End date')}</th>
                                <th className="px-4 py-3 text-right">{t('Monthly fee')}</th>
                                <th className="px-4 py-3 text-right">{t('Actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {filtered.map((tenant) => {
                                const ended = tenant.days_left !== null && tenant.days_left < 0;
                                const notApproved = ['pending', 'rejected'].includes(tenant.subscription_status);
                                const open = (type) => () => setDialog({ type, shopId: tenant.id });
                                return (
                                    <tr key={tenant.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-ink">
                                                #{tenant.id} · {tenant.name}
                                            </div>
                                            <div className="text-xs text-ink-soft">
                                                <span className="capitalize">{tenant.industry}</span> · {tenant.phone || '—'} · {tenant.users_count} {t('users')} ·{' '}
                                                {tenant.sales_count} {t('bills')}
                                            </div>
                                            {notApproved && (
                                                <div className="text-xs text-ink-soft">
                                                    {tenant.owner_name} · {tenant.owner_email}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Badge tone={tenant.subscription_status === 'pending' ? 'violet' : !tenant.is_active_sub ? 'danger' : tenant.subscription_status === 'trial' ? 'warn' : 'brand'}>
                                                {notApproved
                                                    ? t(tenant.subscription_status === 'pending' ? 'Waiting for approval' : 'Rejected')
                                                    : tenant.subscription_status === 'suspended'
                                                    ? t('Deactivated')
                                                    : ended
                                                      ? t('Expired')
                                                      : t(tenant.subscription_status === 'trial' ? 'Trial' : 'Active')}
                                            </Badge>
                                            <div className="mt-1 text-xs capitalize text-ink-soft">{tenant.plan}</div>
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <button type="button" disabled={notApproved} className="text-left font-semibold text-ink enabled:hover:underline" onClick={open('details')}>
                                                {tenant.subscription_starts_at ?? '—'} → {tenant.subscription_expires_at ?? t('No end date')}
                                            </button>
                                            {tenant.days_left !== null && (
                                                <div className={tenant.days_left <= 5 ? 'font-bold text-danger-600' : 'text-ink-soft'}>
                                                    {ended ? `${t('Ended')} ${Math.abs(tenant.days_left)} ${t('days ago')}` : `${tenant.days_left} ${t('days left')}`}
                                                </div>
                                            )}
                                        </td>
                                        <td className="tabular px-4 py-3 text-right text-xs font-bold">{money(tenant.monthly_fee)}</td>
                                        <td className="px-4 py-3">
                                            {notApproved ? (
                                            <div className="flex flex-wrap justify-end gap-1.5">
                                                <Button size="sm" onClick={open('approve')}>
                                                    ✓ {t('Approve')}
                                                </Button>
                                                {tenant.subscription_status === 'pending' && (
                                                    <Button size="sm" variant="danger" onClick={open('reject')}>
                                                        {t('Reject')}
                                                    </Button>
                                                )}
                                            </div>
                                            ) : (
                                            <div className="flex flex-wrap justify-end gap-1.5">
                                                <Button size="sm" onClick={open('paid')}>
                                                    ✓ {t('Paid')}
                                                </Button>
                                                <Button size="sm" variant="secondary" onClick={open('permissions')}>
                                                    {t('Permissions')}
                                                </Button>
                                                <Button size="sm" variant="secondary" onClick={open('warning')}>
                                                    {t('Warning')}
                                                </Button>
                                                <Button size="sm" variant="secondary" onClick={open('sms')}>
                                                    {t('SMS')} {tenant.sms_gateway ? '✓' : ''}
                                                </Button>
                                                <Button size="sm" variant="secondary" onClick={open('details')}>
                                                    {t('Edit')}
                                                </Button>
                                                {tenant.subscription_status === 'suspended' ? (
                                                    <Button size="sm" variant="accent" onClick={() => setStatus(tenant, 'active')}>
                                                        {t('Activate')}
                                                    </Button>
                                                ) : (
                                                    <Button size="sm" variant="danger" onClick={open('deactivate')}>
                                                        {t('Deactivate')}
                                                    </Button>
                                                )}
                                            </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {filtered.length === 0 && <Empty>{t('No shops found.')}</Empty>}
                </div>
            </Card>

            <Modal
                open={dialog?.type === 'create' || Boolean(shop)}
                onClose={close}
                title={titles[dialog?.type]}
                wide={['create', 'permissions', 'sms'].includes(dialog?.type)}
            >
                {dialog?.type === 'create' && <CreateShopForm industries={industries} today={today} onDone={close} />}
                {shop && dialog.type === 'approve' && <ApproveForm shop={shop} today={today} smsReady={smsReady} onDone={close} />}
                {shop && dialog.type === 'reject' && (
                    <div className="space-y-5">
                        <p className="text-sm">{t('The shop stays locked. You can still approve it later.')}</p>
                        <div className="flex justify-end gap-2">
                            <Button variant="secondary" onClick={close}>
                                {t('Cancel')}
                            </Button>
                            <Button variant="danger" onClick={() => router.post(`/admin/shops/${shop.id}/reject`, {}, { preserveScroll: true, onFinish: close })}>
                                {t('Reject')}
                            </Button>
                        </div>
                    </div>
                )}
                {shop && dialog.type === 'paid' && <PaidForm shop={shop} today={today} smsReady={smsReady} onDone={close} />}
                {shop && dialog.type === 'permissions' && (
                    <PermissionsForm shop={shop} featureLabels={featureLabels} moduleLabels={moduleLabels} onDone={close} />
                )}
                {shop && dialog.type === 'warning' && <WarningForm shop={shop} smsReady={smsReady} onDone={close} />}
                {shop && dialog.type === 'details' && <DetailsForm shop={shop} onDone={close} />}
                {shop && dialog.type === 'sms' && (
                    <>
                        <p className="mb-4 text-sm text-ink-soft">{t("This is the shop's own gateway, used for messages to its customers.")}</p>
                        <SmsGatewayForm gateway={shop.sms_gateway} action={`/admin/shops/${shop.id}/sms-gateway`} allowCustom onSaved={close} />
                        {shop.sms_gateway && (
                            <button
                                type="button"
                                className="mt-4 text-xs font-semibold text-danger-600 hover:underline"
                                onClick={() => router.delete(`/admin/shops/${shop.id}/sms-gateway`, { preserveScroll: true, onSuccess: close })}
                            >
                                {t('Remove this gateway')}
                            </button>
                        )}
                    </>
                )}
                {shop && dialog.type === 'deactivate' && (
                    <div className="space-y-5">
                        <p className="text-sm">{t('Everyone in this shop will be locked out until you activate it or record a payment. No data is deleted.')}</p>
                        <div className="flex justify-end gap-2">
                            <Button variant="secondary" onClick={close}>
                                {t('Cancel')}
                            </Button>
                            <Button
                                variant="danger"
                                onClick={() => {
                                    setStatus(shop, 'suspended');
                                    close();
                                }}
                            >
                                {t('Deactivate')}
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </>
    );
}
