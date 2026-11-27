import { Link } from '@inertiajs/react';
import { useEffect } from 'react';

const buttonStyles = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-600/50',
    secondary: 'bg-surface text-ink border border-line hover:bg-paper',
    accent: 'bg-saffron-500 text-ink hover:bg-saffron-500/90',
    danger: 'bg-danger-600 text-white hover:bg-danger-600/90',
    ghost: 'text-ink-soft hover:bg-paper hover:text-ink',
};

export function Button({ variant = 'primary', size = 'md', className = '', href, ...props }) {
    const sizes = { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4 text-sm', lg: 'h-14 px-6 text-base' };
    const classes = `inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed ${buttonStyles[variant]} ${sizes[size]} ${className}`;
    if (href) return <Link href={href} className={classes} {...props} />;
    return <button type="button" className={classes} {...props} />;
}

export function Card({ title, actions, children, className = '', padded = true }) {
    return (
        <section className={`rounded-xl border border-line bg-surface ${className}`}>
            {(title || actions) && (
                <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                    <h2 className="text-sm font-semibold">{title}</h2>
                    <div className="flex items-center gap-2">{actions}</div>
                </header>
            )}
            <div className={padded ? 'p-4' : ''}>{children}</div>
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
    'h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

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

export function Badge({ tone = 'neutral', children }) {
    const tones = {
        neutral: 'bg-paper text-ink-soft',
        brand: 'bg-brand-50 text-brand-700',
        warn: 'bg-saffron-100 text-saffron-700',
        danger: 'bg-danger-50 text-danger-600',
    };
    return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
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
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[8vh]" onMouseDown={onClose}>
            <div
                className={`w-full rounded-xl bg-surface shadow-xl ${wide ? 'max-w-3xl' : 'max-w-md'}`}
                onMouseDown={(event) => event.stopPropagation()}
                role="dialog"
                aria-modal="true"
            >
                <header className="flex items-center justify-between border-b border-line px-5 py-3">
                    <h3 className="font-semibold">{title}</h3>
                    <button type="button" onClick={onClose} className="rounded p-1 text-ink-soft hover:bg-paper" aria-label="Close">
                        ✕
                    </button>
                </header>
                <div className="p-5">{children}</div>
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
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
                <h1 className="text-xl font-bold tracking-tight">{title}</h1>
                {subtitle && <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p>}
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
    return <p className="px-4 py-10 text-center text-sm text-ink-soft">{children}</p>;
}
