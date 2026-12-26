import { useForm } from '@inertiajs/react';
import { useT } from '../lib/i18n';
import { Button, Checkbox, Field, Input, Select } from './ui';

const PROVIDERS = { notify_lk: 'Notify.lk', text_lk: 'Text.lk', custom: 'Custom HTTP API' };

export default function SmsGatewayForm({ gateway, action, allowCustom = false, onSaved }) {
    const { t } = useT();
    const form = useForm({
        provider: gateway && (allowCustom || gateway.provider !== 'custom') ? gateway.provider : 'notify_lk',
        sender_id: gateway?.sender_id ?? '',
        user_id: gateway?.user_id ?? '',
        api_key: '',
        url: gateway?.url ?? '',
        to_param: gateway?.to_param ?? 'to',
        message_param: gateway?.message_param ?? 'message',
        sender_param: gateway?.sender_param ?? 'sender_id',
        is_active: gateway?.is_active ?? true,
    });
    const { data, setData, errors } = form;
    const isCustom = data.provider === 'custom';
    const keySaved = gateway?.has_api_key && gateway.provider === data.provider;

    const submit = (event) => {
        event.preventDefault();
        form.put(action, {
            preserveScroll: true,
            onSuccess: () => {
                setData('api_key', '');
                onSaved?.();
            },
        });
    };

    return (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <Field label={t('SMS provider')} error={errors.provider}>
                <Select value={data.provider} onChange={(e) => setData('provider', e.target.value)}>
                    {Object.entries(PROVIDERS)
                        .filter(([key]) => allowCustom || key !== 'custom')
                        .map(([key, label]) => (
                            <option key={key} value={key}>
                                {label}
                            </option>
                        ))}
                </Select>
            </Field>
            <Field label={t('Sender ID')} error={errors.sender_id} hint={t('The name approved by your SMS provider')}>
                <Input value={data.sender_id} onChange={(e) => setData('sender_id', e.target.value)} />
            </Field>
            {data.provider === 'notify_lk' && (
                <Field label={t('User ID')} error={errors.user_id}>
                    <Input value={data.user_id} onChange={(e) => setData('user_id', e.target.value)} />
                </Field>
            )}
            {isCustom && (
                <Field label={t('API URL')} error={errors.url} hint={t('Receives a JSON POST request')} className="sm:col-span-2">
                    <Input value={data.url} placeholder="https://" onChange={(e) => setData('url', e.target.value)} />
                </Field>
            )}
            <Field
                label={isCustom ? t('API key (Bearer token, optional)') : t('API key')}
                error={errors.api_key}
                hint={keySaved ? t('A key is saved. Leave empty to keep it.') : undefined}
            >
                <Input type="password" autoComplete="new-password" value={data.api_key} onChange={(e) => setData('api_key', e.target.value)} />
            </Field>
            {isCustom && (
                <>
                    <Field label={t('Phone number field name')} error={errors.to_param}>
                        <Input value={data.to_param} onChange={(e) => setData('to_param', e.target.value)} />
                    </Field>
                    <Field label={t('Message field name')} error={errors.message_param}>
                        <Input value={data.message_param} onChange={(e) => setData('message_param', e.target.value)} />
                    </Field>
                    <Field label={t('Sender ID field name')} error={errors.sender_param}>
                        <Input value={data.sender_param} onChange={(e) => setData('sender_param', e.target.value)} />
                    </Field>
                </>
            )}
            <div className="flex items-center justify-between gap-3 sm:col-span-2">
                <Checkbox label={t('Turn on SMS sending')} checked={data.is_active} onChange={(e) => setData('is_active', e.target.checked)} />
                <Button type="submit" disabled={form.processing}>
                    {t('Save gateway')}
                </Button>
            </div>
        </form>
    );
}
