import { Head, router, usePage } from '@inertiajs/react';
import { Button, Card } from '../../Components/ui';
import { useT } from '../../lib/i18n';

export default function Expired() {
    const { t } = useT();
    const { tenant } = usePage().props;
    const status = tenant?.subscription_status;

    if (status === 'pending' || status === 'rejected') {
        const waiting = status === 'pending';
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#f3f6f5] p-6">
                <Head title={t(waiting ? 'Waiting for approval' : 'Sign-up not approved')} />
                <Card className="w-full max-w-md p-8 text-center">
                    <h1 className="text-xl font-extrabold text-ink">{t(waiting ? 'Waiting for approval' : 'Sign-up not approved')}</h1>
                    <p className="mt-2 text-sm text-ink-soft">
                        <b>{tenant.name}</b>:{' '}
                        {waiting
                            ? t('we received your sign-up. You can use the shop as soon as we approve it.')
                            : t('your sign-up was not approved. Please contact us.')}
                    </p>
                    {waiting && (
                        <p className="mt-3 text-xs text-ink-soft">
                            {t('Your first manager PIN is 1234. Change it in Settings › Users after approval.')}
                        </p>
                    )}
                    <div className="mt-5 rounded-2xl border border-line bg-paper p-4 text-xs text-ink-soft">
                        <div>078 335 6601 / 070 427 6212</div>
                        <div>altix99@gmail.com</div>
                    </div>
                    <div className="mt-6 flex justify-center gap-2">
                        {waiting && <Button onClick={() => router.visit('/dashboard')}>{t('Check again')}</Button>}
                        <Button variant="secondary" onClick={() => router.post('/logout')}>
                            {t('Log out')}
                        </Button>
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#f3f6f5] p-6">
            <Head title={`${t('Subscription Expired')} · ALTRIX POS`} />
            <Card className="w-full max-w-md p-8 text-center">
                <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-danger-50 text-2xl text-danger-600">
                    🔒
                </div>
                <h1 className="mt-4 text-xl font-extrabold text-ink">{t('Shop Subscription Paused')}</h1>
                <p className="mt-2 text-sm text-ink-soft">
                    <b>{tenant?.name}</b> ({tenant?.plan || 'trial'}) {t('subscription is currently suspended or expired')}
                    {tenant?.subscription_expires_at ? ` (${tenant.subscription_expires_at})` : ''}.
                </p>
                <div className="mt-5 rounded-2xl border border-line bg-paper p-4 text-xs text-ink-soft">
                    <div className="font-bold text-ink">{t('Renew Immediately with ALTRIX POS')}</div>
                    <div className="mt-1">📞 078 335 6601 / 070 427 6212</div>
                    <div>✉ altix99@gmail.com</div>
                </div>
                <div className="mt-6 flex justify-center gap-2">
                    <Button variant="secondary" onClick={() => router.post('/logout')}>
                        {t('Log out')}
                    </Button>
                </div>
            </Card>
        </div>
    );
}

Expired.layout = (page) => page;
