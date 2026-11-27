import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { Button, Field, Input } from '../../Components/ui';
import { LanguageSwitcher } from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';

const INDUSTRY_ICONS = {
    restaurant: '🍛',
    hotel: '🏨',
    pharmacy: '💊',
    grocery: '🛒',
    clothing: '👕',
    phone: '📱',
    supermarket: '🏬',
    hardware: '🔨',
};

export default function Register({ industries, featureLabels }) {
    const { t } = useT();
    const { locales, locale } = usePage().props;
    const form = useForm({
        shop_name: '',
        industry: 'grocery',
        locale,
        phone: '',
        owner_name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const submit = (event) => {
        event.preventDefault();
        form.post('/register');
    };

    return (
        <div className="mx-auto max-w-4xl p-4 lg:p-8">
            <Head title={t('Create your shop')} />
            <div className="mb-6 flex items-center justify-between">
                <div>
                    <div className="text-xs font-semibold uppercase tracking-widest text-brand-600">Lanka POS</div>
                    <h1 className="text-2xl font-bold">{t('Create your shop')}</h1>
                </div>
                <LanguageSwitcher />
            </div>

            <form onSubmit={submit} className="space-y-6">
                <section>
                    <h2 className="mb-1 font-semibold">1. {t('Choose your business type')}</h2>
                    <p className="mb-3 text-sm text-ink-soft">{t('We switch on the right modules for you. You can change them later.')}</p>
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        {Object.entries(industries).map(([key, features]) => (
                            <button
                                type="button"
                                key={key}
                                onClick={() => form.setData('industry', key)}
                                className={`rounded-xl border p-3 text-left transition ${
                                    form.data.industry === key ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100' : 'border-line bg-surface hover:border-brand-500/50'
                                }`}
                            >
                                <div className="text-2xl" aria-hidden>
                                    {INDUSTRY_ICONS[key]}
                                </div>
                                <div className="mt-1 font-semibold capitalize">{t(key)}</div>
                                <div className="mt-1 text-xs leading-snug text-ink-soft">{features.map((f) => t(featureLabels[f])).join(' · ')}</div>
                            </button>
                        ))}
                    </div>
                </section>

                <section className="grid gap-4 rounded-xl border border-line bg-surface p-4 md:grid-cols-2">
                    <h2 className="font-semibold md:col-span-2">2. {t('Shop details')}</h2>
                    <Field label={t('Shop name')} error={form.errors.shop_name}>
                        <Input value={form.data.shop_name} onChange={(e) => form.setData('shop_name', e.target.value)} />
                    </Field>
                    <Field label={t('Phone')} error={form.errors.phone}>
                        <Input value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                    </Field>
                    <Field label={t('Default language')} error={form.errors.locale} className="md:col-span-2">
                        <div className="flex gap-2">
                            {Object.entries(locales).map(([code, label]) => (
                                <button
                                    type="button"
                                    key={code}
                                    lang={code}
                                    onClick={() => form.setData('locale', code)}
                                    className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${
                                        form.data.locale === code ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </Field>
                </section>

                <section className="grid gap-4 rounded-xl border border-line bg-surface p-4 md:grid-cols-2">
                    <h2 className="font-semibold md:col-span-2">3. {t('Owner account')}</h2>
                    <Field label={t('Your name')} error={form.errors.owner_name}>
                        <Input value={form.data.owner_name} onChange={(e) => form.setData('owner_name', e.target.value)} />
                    </Field>
                    <Field label={t('Email')} error={form.errors.email}>
                        <Input type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} />
                    </Field>
                    <Field label={t('Password')} error={form.errors.password}>
                        <Input type="password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} />
                    </Field>
                    <Field label={t('Confirm password')}>
                        <Input type="password" value={form.data.password_confirmation} onChange={(e) => form.setData('password_confirmation', e.target.value)} />
                    </Field>
                </section>

                <div className="flex items-center justify-between">
                    <Link href="/login" className="text-sm font-semibold text-brand-600 hover:underline">
                        {t('Already have an account? Sign in')}
                    </Link>
                    <Button type="submit" size="lg" disabled={form.processing}>
                        {t('Create shop')}
                    </Button>
                </div>
            </form>
        </div>
    );
}
