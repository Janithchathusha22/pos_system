import { Head, Link, useForm } from '@inertiajs/react';
import { Button, Checkbox, Field, Input } from '../../Components/ui';
import { LanguageSwitcher } from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';

export default function Login() {
    const { t } = useT();
    const form = useForm({ email: '', password: '', remember: true });

    const submit = (event) => {
        event.preventDefault();
        form.post('/login', { onFinish: () => form.reset('password') });
    };

    return (
        <div className="grid min-h-screen lg:grid-cols-2">
            <Head title={t('Sign in')} />
            <div className="hidden flex-col justify-between bg-brand-700 p-10 text-white lg:flex">
                <div className="text-sm font-semibold uppercase tracking-widest text-saffron-100">Lanka POS</div>
                <div>
                    <p className="max-w-md text-3xl font-bold leading-tight">{t('One POS for restaurants, pharmacies, groceries, phone shops and more.')}</p>
                    <p className="mt-4 text-brand-100" lang="si">
                        සිංහල · <span lang="ta">தமிழ்</span> · English
                    </p>
                </div>
                <p className="text-xs text-brand-100/70">{t('Works offline. Prints Sinhala & Tamil receipts.')}</p>
            </div>
            <div className="flex items-center justify-center p-6">
                <form onSubmit={submit} className="w-full max-w-sm space-y-4">
                    <div className="flex items-center justify-between">
                        <h1 className="text-2xl font-bold">{t('Sign in')}</h1>
                        <LanguageSwitcher />
                    </div>
                    <Field label={t('Email')} error={form.errors.email}>
                        <Input type="email" autoFocus autoComplete="username" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} />
                    </Field>
                    <Field label={t('Password')} error={form.errors.password}>
                        <Input type="password" autoComplete="current-password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} />
                    </Field>
                    <Checkbox label={t('Remember me')} checked={form.data.remember} onChange={(e) => form.setData('remember', e.target.checked)} />
                    <Button type="submit" size="lg" className="w-full" disabled={form.processing}>
                        {t('Sign in')}
                    </Button>
                    <p className="text-center text-sm text-ink-soft">
                        {t('New shop?')}{' '}
                        <Link href="/register" className="font-semibold text-brand-600 hover:underline">
                            {t('Create your shop')}
                        </Link>
                    </p>
                    <p className="rounded-lg bg-paper p-3 text-xs text-ink-soft">
                        {t('Demo')}: owner@grocery.demo · owner@pharmacy.demo · owner@restaurant.demo · owner@phone.demo — password: <b>password</b>
                    </p>
                </form>
            </div>
        </div>
    );
}
