import { Head, Link, useForm } from '@inertiajs/react';
import { Button, Field, Input } from '../../Components/ui';

export default function Register({ professions = [], defaultProfession = 'photography', freePlan }) {
    const form = useForm({
        name: '',
        business_name: '',
        profession: defaultProfession,
        phone: '',
        email: '',
        password: '',
        password_confirmation: '',
        locale: 'en',
    });

    const { data, setData, errors, processing } = form;

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#f3f6f5] px-4 py-10">
            <Head title="Start Free — ALTRIX Invoice Studio (3 Free Invoices)" />
            <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-line bg-white shadow-xl">
                <div className="bg-gradient-to-r from-[#041d3d] via-[#062852] to-[#0f6a5c] px-8 py-6 text-white">
                    <Link href="/invoices" className="text-xs font-bold text-amber-300 hover:underline">
                        ← Back to Invoice Studio Preview
                    </Link>
                    <h1 className="mt-2 text-2xl font-black tracking-tight">
                        Create Your Free Invoice Studio Account
                    </h1>
                    <p className="mt-1 text-xs text-blue-100/85">
                        No POS shop required! Includes <strong>{freePlan?.invoice_limit ?? 3} free customized invoices</strong> with all 5 templates, custom colors, logo &amp; signature.
                    </p>
                </div>

                <form
                    className="space-y-5 p-8"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/invoice-studio/register');
                    }}
                >
                    <div>
                        <label className="mb-2 block text-xs font-bold text-ink">Select Your Profession / Business Type</label>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {professions.map((prof) => (
                                <button
                                    key={prof.key}
                                    type="button"
                                    onClick={() => setData('profession', prof.key)}
                                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                                        data.profession === prof.key
                                            ? 'border-brand-600 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20'
                                            : 'border-line bg-paper/50 text-ink-soft hover:border-brand-400'
                                    }`}
                                >
                                    <span className="text-base">{prof.icon}</span>
                                    <span className="leading-tight">{prof.label}</span>
                                </button>
                            ))}
                        </div>
                        {errors.profession && <p className="mt-1 text-xs text-danger-600">{errors.profession}</p>}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Your Name" error={errors.name}>
                            <Input value={data.name} onChange={(e) => setData('name', e.target.value)} placeholder="e.g. Kasun Perera" required />
                        </Field>
                        <Field label="Studio / Brand / Business Name" error={errors.business_name}>
                            <Input value={data.business_name} onChange={(e) => setData('business_name', e.target.value)} placeholder="e.g. Luminary Photography" required />
                        </Field>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Email Address" error={errors.email}>
                            <Input type="email" value={data.email} onChange={(e) => setData('email', e.target.value)} placeholder="you@example.com" required />
                        </Field>
                        <Field label="Phone / WhatsApp" error={errors.phone}>
                            <Input value={data.phone} onChange={(e) => setData('phone', e.target.value)} placeholder="077 123 4567" />
                        </Field>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Password" error={errors.password}>
                            <Input type="password" value={data.password} onChange={(e) => setData('password', e.target.value)} placeholder="Minimum 8 characters" required />
                        </Field>
                        <Field label="Confirm Password" error={errors.password_confirmation}>
                            <Input type="password" value={data.password_confirmation} onChange={(e) => setData('password_confirmation', e.target.value)} required />
                        </Field>
                    </div>

                    <Button type="submit" size="lg" className="w-full" disabled={processing}>
                        {processing ? 'Creating Account…' : '✨ Start Free — Get 3 Free Invoices'}
                    </Button>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-soft">
                        <span>
                            Already have an account?{' '}
                            <Link href="/login" className="font-bold text-brand-600 hover:underline">Sign in</Link>
                        </span>
                        <Link href="/register" className="font-semibold text-ink-soft hover:text-ink">
                            Need a full POS Shop instead? →
                        </Link>
                    </div>
                </form>
            </div>
        </div>
    );
}

Register.layout = (page) => page;
