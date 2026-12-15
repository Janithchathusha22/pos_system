import { Head, Link, useForm } from '@inertiajs/react';
import { Button, Field, Input } from '../../Components/ui';
import { LanguageSwitcher } from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';

export default function ResetPassword({ token, email = '' }) {
    const { t } = useT();
    const form = useForm({
        token,
        email,
        password: '',
        password_confirmation: '',
    });

    const submit = (e) => {
        e.preventDefault();
        form.post('/reset-password', {
            onFinish: () => form.reset('password', 'password_confirmation'),
        });
    };

    return (
        <div className="flex min-h-screen flex-col justify-between bg-[#f3f6f5] p-6">
            <Head title={`${t('Set New Password')} · ALTRIX POS`} />

            <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
                <Link href="/login" className="text-sm font-extrabold tracking-wider text-ink">
                    ALTRIX <span className="text-brand-600">POS</span>
                </Link>
                <LanguageSwitcher />
            </header>

            <main className="mx-auto my-auto w-full max-w-md py-8">
                <div className="rounded-3xl border border-line/80 bg-surface p-7 shadow-[0_12px_40px_-12px_rgba(16,24,40,0.08)] sm:p-9">
                    <h1 className="text-2xl font-bold tracking-tight text-ink">{t('Create new password')}</h1>
                    <p className="mt-1 text-sm text-ink-soft">{t('Choose a strong password (minimum 8 characters) to secure your shop.')}</p>

                    <form onSubmit={submit} className="mt-5 space-y-4">
                        <Field label={t('Email')} error={form.errors.email}>
                            <Input
                                type="email"
                                required
                                value={form.data.email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                className="h-11 rounded-xl"
                            />
                        </Field>
                        <Field label={t('New Password')} error={form.errors.password}>
                            <Input
                                type="password"
                                autoFocus
                                required
                                value={form.data.password}
                                onChange={(e) => form.setData('password', e.target.value)}
                                className="h-11 rounded-xl"
                            />
                        </Field>
                        <Field label={t('Confirm Password')}>
                            <Input
                                type="password"
                                required
                                value={form.data.password_confirmation}
                                onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                className="h-11 rounded-xl"
                            />
                        </Field>
                        <Button type="submit" size="lg" className="h-11 w-full rounded-full" disabled={form.processing}>
                            {form.processing ? t('Updating...') : t('Save New Password & Sign In')} →
                        </Button>
                    </form>
                </div>
            </main>

            <footer className="text-center text-xs text-ink-soft/75">ALTRIX POS</footer>
        </div>
    );
}
