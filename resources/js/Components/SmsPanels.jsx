import { useForm } from '@inertiajs/react';
import { useT } from '../lib/i18n';
import { Badge, Button, Card, Empty, Field, Input, Table } from './ui';

export const textareaClass =
    'w-full rounded-xl border border-line bg-surface p-3 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100';

export function SendSmsCard({ title, action, defaultMessage = '' }) {
    const { t } = useT();
    const form = useForm({ to: '', message: defaultMessage });

    return (
        <Card title={title}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(action, { preserveScroll: true });
                }}
            >
                <Field label={t('Mobile number')} error={form.errors.to}>
                    <Input value={form.data.to} placeholder="077 123 4567" onChange={(e) => form.setData('to', e.target.value)} />
                </Field>
                <Field label={t('Message')} error={form.errors.message} hint={`${form.data.message.length}/600`}>
                    <textarea
                        rows={4}
                        maxLength={600}
                        className={textareaClass}
                        value={form.data.message}
                        onChange={(e) => form.setData('message', e.target.value)}
                    />
                </Field>
                <Button type="submit" disabled={form.processing || !form.data.to || !form.data.message}>
                    {t('Send SMS')}
                </Button>
            </form>
        </Card>
    );
}

export function SmsLogCard({ messages = [], showShop = false }) {
    const { t } = useT();
    const head = [t('Time'), ...(showShop ? [t('Shop')] : []), t('Mobile number'), t('Message'), t('Status')];

    return (
        <Card title={t('Last 50 messages')} padded={false} className="mt-5">
            <Table head={head} empty={messages.length === 0 && <Empty>{t('No SMS sent yet.')}</Empty>}>
                {messages.map((sms) => (
                    <tr key={sms.id} className="align-top">
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs text-ink-soft">{new Date(sms.created_at).toLocaleString('en-LK')}</td>
                        {showShop && <td className="px-4 py-2.5 text-xs font-semibold">{sms.shop ?? '—'}</td>}
                        <td className="tabular px-4 py-2.5 text-xs">{sms.recipient}</td>
                        <td className="px-4 py-2.5 text-xs">{sms.message}</td>
                        <td className="px-4 py-2.5">
                            <Badge tone={sms.status === 'sent' ? 'brand' : 'danger'}>{t(sms.status === 'sent' ? 'Sent' : 'Failed')}</Badge>
                            {sms.error && <div className="mt-1 text-xs text-danger-600">{sms.error}</div>}
                        </td>
                    </tr>
                ))}
            </Table>
        </Card>
    );
}
