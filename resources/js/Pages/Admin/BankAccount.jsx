import { Head, router, useForm } from '@inertiajs/react';
import { Badge, Button, Card, Field, Input, PageHeader } from '../../Components/ui';
import { useT } from '../../lib/i18n';

export default function BankAccount({ account }) {
    const { t } = useT();
    const form = useForm({
        bank_name: account?.bank_name ?? '',
        branch: account?.branch ?? '',
        account_name: account?.account_name ?? '',
        account_number: account?.account_number ?? '',
    });
    const { data, setData, errors } = form;

    const input = (key, label, required = true) => (
        <Field label={label} error={errors[key]}>
            <Input required={required} value={data[key]} onChange={(e) => setData(key, e.target.value)} />
        </Field>
    );

    return (
        <>
            <Head title={t('Bank Account')} />
            <PageHeader title={t('Bank Account')} subtitle={t('Users pay to this account when they buy a design or an Invoice Studio plan.')} />

            <div className="max-w-2xl space-y-5">
                <Card title={t('Show to users')}>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <Badge tone={account?.is_published ? 'brand' : 'neutral'}>{t(account?.is_published ? 'Published' : 'Not published')}</Badge>
                            <p className="mt-2 text-sm text-ink-soft">
                                {!account
                                    ? t('Save the bank account first, then publish it.')
                                    : account.is_published
                                      ? t('Users can see the account number and pay.')
                                      : t('Users cannot see the account number or start a new payment.')}
                            </p>
                        </div>
                        {account && (
                            <Button
                                variant={account.is_published ? 'danger' : 'primary'}
                                onClick={() => router.post('/admin/bank-account/publish', { is_published: !account.is_published }, { preserveScroll: true })}
                            >
                                {t(account.is_published ? 'Unpublish' : 'Publish')}
                            </Button>
                        )}
                    </div>
                </Card>

                <Card title={t('Account details')}>
                    <form
                        className="space-y-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.put('/admin/bank-account', { preserveScroll: true });
                        }}
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            {input('bank_name', t('Bank'))}
                            {input('branch', t('Branch'), false)}
                            {input('account_name', t('Account name'))}
                            {input('account_number', t('Account number'))}
                        </div>
                        <div className="flex items-center justify-between gap-4">
                            <p className="text-xs text-ink-soft">{account && `${t('Last changed')}: ${new Date(account.updated_at).toLocaleString('en-GB', { timeZone: 'Asia/Colombo' })}${account.updated_by ? ` · ${account.updated_by}` : ''}`}</p>
                            <Button type="submit" disabled={form.processing}>
                                {t('Save')}
                            </Button>
                        </div>
                    </form>
                </Card>
            </div>
        </>
    );
}
