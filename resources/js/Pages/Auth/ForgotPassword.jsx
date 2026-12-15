import { Head, Link, useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import { Button, Field, Input } from '../../Components/ui';
import { LanguageSwitcher } from '../../Layouts/AppLayout';
import { useT } from '../../lib/i18n';

export default function ForgotPassword({ mailDriver = 'log' }) {
    const { t } = useT();
    const form = useForm({ email: '' });

    const handleBack = () => {
        if (window.history.length > 1) window.history.back();
        else window.location.href = '/login';
    };

    useEffect(() => {
        const onKey = (event) => {
            if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'Backspace')) {
                event.preventDefault();
                handleBack();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const submit = (e) => {
        e.preventDefault();
        form.post('/forgot-password');
    };

    return (
        <div className="flex min-h-screen flex-col justify-between bg-[#f3f6f5] p-6">
            <Head title={`${t('Forgot Password')} · ALTRIX POS`} />

            <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
                <div className="flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={handleBack}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-ink shadow-2xs"
                    >
                        ← {t('Back')} <kbd className="hidden rounded bg-paper px-1 font-mono text-[9px] text-ink-soft ring-1 ring-line sm:inline">Alt+←</kbd>
                    </button>
                    <Link href="/login" className="text-sm font-extrabold tracking-wider text-ink">
                        ALTRIX <span className="text-brand-600">POS</span>
                    </Link>
                </div>
                <LanguageSwitcher />
            </header>

            <main className="mx-auto my-auto w-full max-w-md py-8">
                <div className="rounded-3xl border border-line/80 bg-surface p-7 shadow-[0_12px_40px_-12px_rgba(16,24,40,0.08)] sm:p-9">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                        🔐 {t('Account Recovery')}
                    </span>
                    <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink">{t('Reset your password')}</h1>
                    <p className="mt-1 text-sm text-ink-soft">
                        {t('Enter your registered owner or staff email address and we will send a password reset link.')}
                    </p>

                    {form.recentlySuccessful && (
                        <div className="mt-4 rounded-xl border border-brand-500/30 bg-brand-50 p-3 text-xs font-semibold text-brand-700">
                            ✓ {t('Reset link dispatched! Check your inbox (or storage/logs/laravel.log in local mode).')}
                        </div>
                    )}

                    <form onSubmit={submit} className="mt-5 space-y-4">
                        <Field label={t('Email')} error={form.errors.email}>
                            <Input
                                type="email"
                                autoFocus
                                required
                                value={form.data.email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                placeholder="owner@yourshop.lk"
                                className="h-11 rounded-xl"
                            />
                        </Field>

                        <Button type="submit" size="lg" className="h-11 w-full rounded-full" disabled={form.processing}>
                            {form.processing ? t('Sending link...') : t('Send Password Reset Link')} →
                        </Button>
                    </form>

                    {mailDriver === 'log' && (
                        <p className="mt-4 rounded-xl bg-saffron-100/80 p-2.5 text-[11px] text-saffron-700">
                            {t('Local mode (MAIL_MAILER=log): Reset links are written to storage/logs/laravel.log. Set SMTP in .env for production emails.')}
                        </p>
                    )}

                    <div className="mt-5 text-center text-xs text-ink-soft">
                        <Link href="/login" className="font-bold text-brand-600 hover:underline">
                            ← {t('Back to Sign In')}
                        </Link>
                    </div>
                </div>
            </main>

            <footer className="text-center text-xs text-ink-soft/75">ALTRIX POS · Smarter Business Solutions</footer>
        </div>
    );
}
