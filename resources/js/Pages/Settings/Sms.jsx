import { Head } from '@inertiajs/react';
import SmsGatewayForm from '../../Components/SmsGatewayForm';
import { SendSmsCard, SmsLogCard } from '../../Components/SmsPanels';
import { Card, PageHeader } from '../../Components/ui';
import { useT } from '../../lib/i18n';

export default function Sms({ gateway, messages = [] }) {
    const { t } = useT();
    return (
        <>
            <Head title={t('SMS Gateway')} />
            <PageHeader title={t('SMS Gateway')} subtitle={t('Connect your own SMS account to send messages to your customers.')} />
            <div className="grid gap-5 lg:grid-cols-2">
                <Card title={t('Gateway settings')}>
                    {gateway?.provider === 'custom' && (
                        <p className="mb-4 rounded-xl bg-saffron-100 p-3 text-xs text-saffron-700">
                            {t('Your gateway was set up by the super admin. Saving here replaces it.')}
                        </p>
                    )}
                    <SmsGatewayForm gateway={gateway} action="/settings/sms" />
                </Card>
                <SendSmsCard title={t('Send SMS')} action="/settings/sms/send" />
            </div>
            <SmsLogCard messages={messages} />
        </>
    );
}
