import { Head, router, useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import { Badge, Button, Card, Field, Input } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

export default function Portal({ gym, member = null, schedules = [], attendances = [] }) {
    const { t } = useT();
    const currency = gym?.currency ?? 'LKR';
    const form = useForm({ identifier: '', pin: '' });

    const handleBack = () => {
        if (window.history.length > 1) window.history.back();
        else window.location.href = `/shop/${gym.id}/login`;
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

    const submitLogin = (e) => {
        e.preventDefault();
        form.post(`/gym/${gym.id}/portal/login`, { onFinish: () => form.reset('pin') });
    };

    return (
        <div className="min-h-screen bg-[#f3f6f5]">
            <Head title={`${gym?.name || 'Gym'} · ${t('Member Portal')}`} />

            <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
                <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={handleBack}
                            title="Alt + ←"
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-ink"
                        >
                            ← {t('Back')}
                        </button>
                        <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-600 to-orange-600 text-lg text-white shadow-sm">
                            🏋️
                        </div>
                        <div>
                            <div className="text-sm font-extrabold text-ink">{gym?.name}</div>
                            <div className="text-[11px] text-ink-soft">{t('Gym Member Self-Service Portal')}</div>
                        </div>
                    </div>
                    {member && (
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => router.post(`/gym/${gym.id}/portal/logout`)}
                        >
                            {t('Sign out')}
                        </Button>
                    )}
                </div>
            </header>

            <main className="mx-auto max-w-5xl px-4 py-8">
                {!member ? (
                    <div className="mx-auto max-w-md">
                        <Card className="p-6 sm:p-8">
                            <div className="text-center">
                                <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-rose-600 to-orange-600 text-2xl text-white shadow-lg">
                                    👆
                                </div>
                                <h1 className="mt-4 text-xl font-extrabold text-ink">{t('Member Portal Login')}</h1>
                                <p className="mt-1 text-xs text-ink-soft">
                                    {t('Enter your Member Code (GYM-00001), Phone, or Fingerprint ID with your 4-6 digit PIN.')}
                                </p>
                            </div>

                            <form onSubmit={submitLogin} className="mt-6 space-y-4">
                                <Field label={t('Member Code / Phone / Fingerprint ID')} error={form.errors.identifier}>
                                    <Input
                                        autoFocus
                                        value={form.data.identifier}
                                        onChange={(e) => form.setData('identifier', e.target.value)}
                                        placeholder="GYM-00001 or FP-101"
                                        required
                                    />
                                </Field>
                                <Field label={t('Portal PIN')} error={form.errors.pin}>
                                    <Input
                                        type="password"
                                        inputMode="numeric"
                                        maxLength={6}
                                        value={form.data.pin}
                                        onChange={(e) => form.setData('pin', e.target.value)}
                                        placeholder="••••"
                                        required
                                    />
                                </Field>
                                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={form.processing}>
                                    {form.processing ? t('Signing in...') : t('View My Workout & Membership')} →
                                </Button>
                            </form>
                        </Card>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {/* Membership Status & Payment Due Card */}
                        <section className="rounded-3xl bg-slate-950 p-6 text-white shadow-xl">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                                <div>
                                    <div className="font-mono text-xs font-bold text-rose-400">{member.member_code}</div>
                                    <h1 className="mt-1 text-2xl font-extrabold">{member.full_name}</h1>
                                    <p className="mt-1 text-xs text-slate-300">
                                        {member.plan_name} · {money(member.plan_fee, currency)}
                                        {member.biometric_template_id ? ` · Fingerprint ${member.biometric_template_id}` : ''}
                                    </p>
                                </div>
                                <div className="text-right">
                                    {member.days_until_expiry < 0 ? (
                                        <span className="inline-flex rounded-full bg-rose-500/20 px-3 py-1 text-xs font-extrabold text-rose-300 ring-1 ring-rose-400/40">
                                            ⚠ {t('Payment Overdue')} ({Math.abs(member.days_until_expiry)}d)
                                        </span>
                                    ) : member.days_until_expiry <= 7 ? (
                                        <span className="inline-flex rounded-full bg-amber-500/20 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-400/40">
                                            🔔 {t('Renewal Due Soon')} ({member.days_until_expiry}d)
                                        </span>
                                    ) : (
                                        <span className="inline-flex rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-extrabold text-emerald-300 ring-1 ring-emerald-400/40">
                                            ✓ {t('Active')} · {member.days_until_expiry} {t('days left')}
                                        </span>
                                    )}
                                    <div className="mt-2 text-xs text-slate-400">
                                        {t('Next Payment Due')}: <b className="text-white">{member.membership_expiry}</b>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <div className="rounded-2xl bg-white/5 p-3">
                                    <div className="text-[11px] text-slate-400">{t('Height')}</div>
                                    <div className="tabular text-lg font-extrabold">{member.height_cm ? `${member.height_cm} cm` : '—'}</div>
                                </div>
                                <div className="rounded-2xl bg-white/5 p-3">
                                    <div className="text-[11px] text-slate-400">{t('Weight')}</div>
                                    <div className="tabular text-lg font-extrabold">{member.weight_kg ? `${member.weight_kg} kg` : '—'}</div>
                                </div>
                                <div className="rounded-2xl bg-white/5 p-3">
                                    <div className="text-[11px] text-slate-400">BMI</div>
                                    <div className="tabular text-lg font-extrabold text-emerald-300">{member.bmi ?? '—'}</div>
                                </div>
                                <div className="rounded-2xl bg-white/5 p-3">
                                    <div className="text-[11px] text-slate-400">{t('Blood Group')}</div>
                                    <div className="text-lg font-extrabold">{member.blood_group || '—'}</div>
                                </div>
                            </div>
                        </section>

                        {/* Personal Workout & Class Schedules */}
                        <Card title={`📅 ${t('My Workout Plan & Gym Classes')}`}>
                            {schedules.length === 0 ? (
                                <p className="text-sm text-ink-soft">{t('No workout schedules assigned yet.')}</p>
                            ) : (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {schedules.map((s) => (
                                        <div key={s.id} className="rounded-2xl border border-line bg-paper/50 p-4">
                                            <div className="flex items-center justify-between gap-2">
                                                <Badge tone={s.gym_member_id ? 'brand' : 'info'}>
                                                    {s.gym_member_id ? t('Personal Plan') : t('Group Class')}
                                                </Badge>
                                                <span className="text-xs font-bold capitalize text-ink-soft">
                                                    {s.day_of_week} {s.start_time ? `· ${s.start_time}` : ''}
                                                </span>
                                            </div>
                                            <div className="mt-2 font-bold text-ink">{s.title}</div>
                                            {s.trainer_name && <div className="text-xs text-ink-soft">{t('Trainer')}: {s.trainer_name}</div>}
                                            {Array.isArray(s.exercises_json) && s.exercises_json.length > 0 && (
                                                <ul className="mt-2 space-y-1 text-xs text-ink">
                                                    {s.exercises_json.map((ex, i) => (
                                                        <li key={i}>• {ex}</li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>

                        {/* Recent Fingerprint / IoT Attendance */}
                        <Card title={`👆 ${t('My Fingerprint Check-in History')}`}>
                            {attendances.length === 0 ? (
                                <p className="text-sm text-ink-soft">{t('No check-ins recorded yet.')}</p>
                            ) : (
                                <div className="divide-y divide-line text-sm">
                                    {attendances.map((a) => (
                                        <div key={a.id} className="flex items-center justify-between py-2.5">
                                            <div>
                                                <div className="font-semibold text-ink">
                                                    {a.check_in_at ? new Date(a.check_in_at).toLocaleString() : '—'}
                                                </div>
                                                <div className="text-xs text-ink-soft">
                                                    {a.device_name} · {a.auth_method}
                                                </div>
                                            </div>
                                            <Badge tone={a.access_granted ? 'brand' : 'danger'}>
                                                {a.access_granted ? '✓ Checked In' : '⛔ Denied'}
                                            </Badge>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>
                    </div>
                )}
            </main>
        </div>
    );
}

Portal.layout = (page) => page;
