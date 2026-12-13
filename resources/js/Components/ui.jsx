import { Link } from '@inertiajs/react';
import { useEffect } from 'react';

const buttonStyles = {
    primary:
        'bg-gradient-to-b from-brand-500 to-brand-700 text-white shadow-[0_6px_16px_-6px_rgba(15,106,92,0.65)] hover:brightness-110 disabled:opacity-50 disabled:shadow-none',
    secondary: 'bg-surface text-ink border border-line shadow-xs hover:border-brand-500/40 hover:bg-brand-50/40',
    accent:
        'bg-gradient-to-b from-amber-400 to-saffron-500 text-ink shadow-[0_6px_16px_-6px_rgba(227,148,15,0.7)] hover:brightness-105 disabled:opacity-50 disabled:shadow-none',
    danger: 'bg-gradient-to-b from-red-500 to-danger-600 text-white shadow-[0_6px_16px_-6px_rgba(196,49,49,0.6)] hover:brightness-110',
    ghost: 'text-ink-soft hover:bg-paper hover:text-ink',
    dark: 'bg-slate-900 text-white shadow-[0_6px_16px_-6px_rgba(15,23,42,0.7)] hover:bg-slate-800',
};

export function Button({ variant = 'primary', size = 'md', className = '', href, ...props }) {
    const sizes = { sm: 'h-8 px-3.5 text-xs', md: 'h-10 px-4 text-sm', lg: 'h-13 px-6 text-base' };
    const classes = `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 ${buttonStyles[variant] ?? buttonStyles.primary} ${sizes[size]} ${className}`;
    if (href) return <Link href={href} className={classes} {...props} />;
    return <button type="button" className={classes} {...props} />;
}

export function Card({ title, actions, children, className = '', padded = true }) {
    return (
        <section className={`card-lift rounded-2xl border border-line/80 bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.10)] ${className}`}>
            {(title || actions) && (
                <header className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-3.5">
                    <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight">
                        <span className="h-4 w-1 rounded-full bg-gradient-to-b from-brand-500 to-emerald-300" />
                        {title}
                    </h2>
                    <div className="flex items-center gap-2">{actions}</div>
                </header>
            )}
            <div className={padded ? 'p-5' : ''}>{children}</div>
        </section>
    );
}

export function Field({ label, error, hint, children, className = '' }) {
    return (
        <label className={`block ${className}`}>
            {label && <span className="mb-1 block text-xs font-medium text-ink-soft">{label}</span>}
            {children}
            {hint && !error && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
            {error && <span className="mt-1 block text-xs font-medium text-danger-600">{error}</span>}
        </label>
    );
}

const inputClass =
    'h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm outline-none transition placeholder:text-ink-soft/50 hover:border-ink/20 focus:border-brand-500 focus:ring-4 focus:ring-brand-100';

export function Input({ className = '', ...props }) {
    return <input className={`${inputClass} ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }) {
    return (
        <select className={`${inputClass} ${className}`} {...props}>
            {children}
        </select>
    );
}

export function Checkbox({ label, ...props }) {
    return (
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 rounded border-line accent-brand-600" {...props} />
            {label}
        </label>
    );
}

export function Badge({ tone = 'neutral', children, className = '' }) {
    const tones = {
        neutral: 'bg-paper text-ink-soft ring-line',
        brand: 'bg-brand-50 text-brand-700 ring-brand-500/20',
        warn: 'bg-saffron-100 text-saffron-700 ring-saffron-500/25',
        danger: 'bg-danger-50 text-danger-600 ring-danger-600/20',
        info: 'bg-sky-50 text-sky-700 ring-sky-500/20',
        violet: 'bg-violet-50 text-violet-700 ring-violet-500/20',
    };
    return (
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${tones[tone] ?? tones.neutral} ${className}`}>
            {children}
        </span>
    );
}

export function Modal({ open, onClose, title, children, wide = false }) {
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (event) => event.key === 'Escape' && onClose?.();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;
    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[7vh] backdrop-blur-sm" onMouseDown={onClose}>
            <div
                className={`modal-pop w-full rounded-3xl border border-white/60 bg-surface shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] ${wide ? 'max-w-3xl' : 'max-w-md'}`}
                onMouseDown={(event) => event.stopPropagation()}
                role="dialog"
                aria-modal="true"
            >
                <header className="flex items-center justify-between border-b border-line px-6 py-4">
                    <h3 className="font-bold tracking-tight">{title}</h3>
                    <button type="button" onClick={onClose} className="flex size-8 items-center justify-center rounded-full text-ink-soft transition hover:rotate-90 hover:bg-paper" aria-label="Close">
                        ✕
                    </button>
                </header>
                <div className="p-6">{children}</div>
            </div>
        </div>
    );
}

/**
 * EN / SI / TA tabbed input for trilingual JSONB fields.
 */
export function TrilingualInput({ value = {}, onChange, errors = {}, errorKey = 'name', placeholder = '' }) {
    const languages = [
        ['en', 'English'],
        ['si', 'සිංහල'],
        ['ta', 'தமிழ்'],
    ];
    return (
        <div className="grid gap-2 sm:grid-cols-3">
            {languages.map(([code, label]) => (
                <Field key={code} label={label} error={errors[`${errorKey}.${code}`]}>
                    <Input
                        lang={code}
                        value={value?.[code] ?? ''}
                        placeholder={code === 'en' ? placeholder : ''}
                        onChange={(event) => onChange({ ...value, [code]: event.target.value })}
                    />
                </Field>
            ))}
        </div>
    );
}

export function PageHeader({ title, subtitle, actions }) {
    return (
        <div className="fade-up mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
                <h1 className="bg-gradient-to-r from-ink to-brand-700 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">{title}</h1>
                {subtitle && <p className="mt-1 max-w-2xl text-sm text-ink-soft">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
    );
}

export function Pagination({ links }) {
    if (!links || links.length <= 3) return null;
    return (
        <nav className="mt-4 flex flex-wrap gap-1">
            {links.map((link, index) =>
                link.url ? (
                    <Link
                        key={index}
                        href={link.url}
                        preserveScroll
                        className={`rounded-md px-3 py-1.5 text-sm ${link.active ? 'bg-brand-600 text-white' : 'bg-surface text-ink-soft hover:bg-paper'}`}
                        dangerouslySetInnerHTML={{ __html: link.label }}
                    />
                ) : (
                    <span key={index} className="px-3 py-1.5 text-sm text-ink-soft/50" dangerouslySetInnerHTML={{ __html: link.label }} />
                ),
            )}
        </nav>
    );
}

export function Table({ head, children, empty }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-soft">
                        {head.map((cell, index) => (
                            <th key={index} className={`px-4 py-2.5 font-medium ${cell.right ? 'text-right' : ''}`}>
                                {cell.label ?? cell}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-line">{children}</tbody>
            </table>
            {empty}
        </div>
    );
}

export function Empty({ children }) {
    return (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <div className="flex size-11 items-center justify-center rounded-2xl bg-paper text-lg text-ink-soft/60">◇</div>
            <p className="text-sm text-ink-soft">{children}</p>
        </div>
    );
}

/**
 * Dark "tech" hero banner with glowing grid backdrop — used by Computer Shop modules.
 */
export function TechHero({ eyebrow, title, subtitle, children, stats = [], accent = 'emerald' }) {
    const glow = {
        emerald: 'from-emerald-400/30 via-teal-500/10',
        violet: 'from-violet-500/35 via-fuchsia-500/10',
        sky: 'from-sky-400/35 via-cyan-500/10',
        amber: 'from-amber-400/35 via-orange-500/10',
    }[accent];
    return (
        <section className="fade-up relative mb-6 overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-[0_24px_60px_-24px_rgba(2,6,23,0.75)] sm:p-7">
            <div className="tech-grid pointer-events-none absolute inset-0 opacity-40" />
            <div className={`pointer-events-none absolute -top-24 -right-16 size-80 rounded-full bg-gradient-to-br ${glow} to-transparent blur-3xl`} />
            <div className="pointer-events-none absolute -bottom-28 -left-10 size-72 rounded-full bg-gradient-to-tr from-brand-500/25 to-transparent blur-3xl" />
            <div className="relative flex flex-wrap items-end justify-between gap-5">
                <div className="max-w-2xl">
                    {eyebrow && (
                        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                            <span className="pulse-dot size-1.5 rounded-full bg-emerald-400" />
                            {eyebrow}
                        </div>
                    )}
                    <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
                    {subtitle && <p className="mt-2 text-sm leading-relaxed text-slate-300">{subtitle}</p>}
                </div>
                {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
            </div>
            {stats.length > 0 && (
                <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {stats.map((s) => (
                        <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 backdrop-blur">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.label}</div>
                            <div className={`tabular mt-1 text-xl font-extrabold ${s.tone ?? 'text-white'}`}>{s.value}</div>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
