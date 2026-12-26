import { Head } from '@inertiajs/react';
import SmsGatewayForm from '../../Components/SmsGatewayForm';
import { SendSmsCard, SmsLogCard } from '../../Components/SmsPanels';
import { Card, PageHeader } from '../../Components/ui';
import { useT } from '../../lib/i18n';

export default function Sms({ gateway, messages = [] }) {
    const { t } = useT();
    return (
        <>
            <Head title={t('Super Admin SMS Gateway')} />
            <PageHeader
                title={t('Super Admin SMS Gateway')}
                subtitle={t('Used for payment reminders (5 days before, 3 days before and when ended), warnings, payment confirmations and new sign-up alerts to super admins.')}
            />
            <div className="grid gap-5 lg:grid-cols-2">
                <Card title={t('Gateway settings')}>
                    <SmsGatewayForm gateway={gateway} action="/admin/sms" allowCustom />
                </Card>
                <SendSmsCard title={t('Send a test SMS')} action="/admin/sms/test" defaultMessage="Test message from ALTRIX POS" />
            </div>
            <SmsLogCard messages={messages} showShop />
        </>
    );
}
