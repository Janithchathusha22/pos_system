import React, { useMemo, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Badge, Button, Card, Checkbox, Empty, Field, Input, Modal, PageHeader, Select } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { getPosShortcuts } from '../../lib/posShortcuts';
import { money } from '../../lib/util';

function Keycap({ children, tone = 'slate' }) {
    const styles = {
        slate: 'border-line bg-paper text-ink shadow-[0_2px_0_0_rgba(19,32,31,0.16)]',
        brand: 'border-brand-500/40 bg-brand-50 text-brand-700 shadow-[0_2px_0_0_rgba(15,106,92,0.22)]',
        saffron: 'border-saffron-500/40 bg-saffron-100 text-saffron-700 shadow-[0_2px_0_0_rgba(154,95,0,0.2)]',
        danger: 'border-danger-600/35 bg-danger-50 text-danger-600 shadow-[0_2px_0_0_rgba(196,49,49,0.2)]',
    };

    return (
        <kbd
            className={`inline-flex shrink-0 items-center justify-center rounded-lg border px-2.5 py-1 font-mono text-xs font-extrabold tracking-tight ${
                styles[tone] || styles.slate
            }`}
        >
            {children}
        </kbd>
    );
}

export default function Cashiers({ cashiers = [], branches = [], roles = ['cashier'], canManage = false }) {
    const { t } = useT();
    const { tenant, auth, locales = { en: 'English', si: 'සිංහල', ta: 'தமிழ்' } } = usePage().props;
    const industry = tenant?.industry || 'retail';
    const features = tenant?.features ?? [];
    const isOwner = Boolean(auth?.user?.is_owner);

    const [tab, setTab] = useState(canManage ? 'cashiers' : 'shortcuts');
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState(null);
    const [creating, setCreating] = useState(false);

    const shortcuts = useMemo(() => getPosShortcuts(industry, features), [industry, features]);

    const form = useForm({
        name: '',
        email: '',
        password: '',
        pin: '',
        role: 'cashier',
        branch_id: branches[0]?.id || auth?.user?.branch_id || '',
        locale: auth?.user?.locale || 'en',
        is_active: true,
    });

    const filteredCashiers = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return cashiers;
        return cashiers.filter(
            (c) =>
                (c.name || '').toLowerCase().includes(q) ||
                (c.email || '').toLowerCase().includes(q) ||
                (c.role || '').toLowerCase().includes(q) ||
                (c.branch || '').toLowerCase().includes(q)
        );
    }, [cashiers, search]);

    const summary = useMemo(() => {
        const activeCount = cashiers.filter((c) => c.is_active).length;
        const openShifts = cashiers.filter((c) => c.open_shift).length;
        const todayRevenue = cashiers.reduce((acc, c) => acc + Number(c.today_revenue || 0), 0);
        const withPin = cashiers.filter((c) => c.has_pin).length;
        return { activeCount, openShifts, todayRevenue, withPin };
    }, [cashiers]);

    function openCreate() {
        form.reset();
        form.clearErrors();
        form.setData({
            name: '',
            email: '',
            password: '',
            pin: '',
            role: 'cashier',
            branch_id: branches[0]?.id || auth?.user?.branch_id || '',
            locale: 'en',
            is_active: true,
        });
        setEditing(null);
        setCreating(true);
    }

    function openEdit(user) {
        form.clearErrors();
        form.setData({
            name: user.name || '',
            email: user.email || '',
            password: '',
            pin: '',
            role: user.role || 'cashier',
            branch_id: user.branch_id || branches[0]?.id || '',
            locale: user.locale || 'en',
            is_active: Boolean(user.is_active),
        });
        setCreating(false);
        setEditing(user);
    }

    function closeModal() {
        setCreating(false);
        setEditing(null);
    }

    function submitUser(e) {
        e.preventDefault();
        if (editing) {
            form.put(`/settings/users/${editing.id}`, {
                preserveScroll: true,
                onSuccess: () => closeModal(),
            });
        } else {
            form.post('/settings/users', {
                preserveScroll: true,
                onSuccess: () => closeModal(),
            });
        }
    }

    function printCheatSheet() {
        setTab('shortcuts');
        setTimeout(() => window.print(), 120);
    }

    const totalShortcuts =
        shortcuts.core.length +
        shortcuts.navigation.length +
        shortcuts.admin.length +
        shortcuts.industrySpecific.length;

    return (
        <>
            <Head title={t('Cashiers & Shortcuts Hub')} />
            <PageHeader
                title={t('Cashiers & Shortcuts Hub')}
                subtitle={t('Manage billing staff, counter PINs, live shifts, and complete keyboard shortcuts for faster checkout.')}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" onClick={printCheatSheet}>
                            {t('Print Counter Cheat Sheet')}
                        </Button>
                        <Button variant="secondary" href="/pos">
                            {t('Open POS Terminal')}
                        </Button>
                        {canManage && (
                            <Button variant="primary" onClick={openCreate}>
                                + {t('Add Cashier / Staff')}
                            </Button>
                        )}
                    </div>
                }
            />

            {/* Top KPI Strip */}
            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card className="p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">{t('Active Staff')}</div>
                    <div className="tabular mt-1 text-2xl font-extrabold text-ink">{summary.activeCount}</div>
                    <div className="mt-1 text-xs text-ink-soft">
                        {cashiers.length} {t('total accounts')}
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">{t('Live Open Shifts')}</div>
                    <div className="tabular mt-1 flex items-center gap-2 text-2xl font-extrabold text-brand-700">
                        {summary.openShifts}
                        {summary.openShifts > 0 && <span className="pulse-dot h-2.5 w-2.5 rounded-full bg-emerald-500" />}
                    </div>
                    <div className="mt-1 text-xs text-ink-soft">{t('Counters actively billing')}</div>
                </Card>
                <Card className="p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">{t("Today's Staff Sales")}</div>
                    <div className="tabular mt-1 text-2xl font-extrabold text-ink">{money(summary.todayRevenue)}</div>
                    <div className="mt-1 text-xs text-ink-soft">{t('Completed invoices today')}</div>
                </Card>
                <Card className="p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">{t('POS Hotkeys Active')}</div>
                    <div className="tabular mt-1 text-2xl font-extrabold text-saffron-700">{totalShortcuts}</div>
                    <div className="mt-1 text-xs text-ink-soft">
                        {summary.withPin}/{cashiers.length} {t('staff have counter PIN')}
                    </div>
                </Card>
            </div>

            {/* Hub Tabs */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-line bg-white p-1 shadow-xs">
                    <button
                        type="button"
                        onClick={() => setTab('cashiers')}
                        className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                            tab === 'cashiers' ? 'bg-brand-600 text-white shadow-xs' : 'text-ink-soft hover:text-ink'
                        }`}
                    >
                        {t('Cashier Management')} ({cashiers.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('shortcuts')}
                        className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                            tab === 'shortcuts' ? 'bg-brand-600 text-white shadow-xs' : 'text-ink-soft hover:text-ink'
                        }`}
                    >
                        {t('Cashier Keyboard Shortcuts Guide')} ({totalShortcuts})
                    </button>
                </div>

                {tab === 'cashiers' && (
                    <div className="flex items-center gap-2">
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('Search cashier, email, branch...')}
                            className="h-9 w-64"
                        />
                        {isOwner && (
                            <Button size="sm" variant="secondary" href="/settings/audit-log">
                                {t('Audit Log')}
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {/* TAB 1: CASHIER MANAGEMENT */}
            {tab === 'cashiers' && (
                <Card className="overflow-hidden">
                    {filteredCashiers.length === 0 ? (
                        <div className="p-8">
                            <Empty>
                                {canManage
                                    ? t('Add a cashier with a 4-6 digit PIN for fast Lock/Unlock & override approvals.')
                                    : t('Your cashier account summary appears here.')}
                            </Empty>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                    <tr>
                                        <th className="px-4 py-3">{t('Staff Member')}</th>
                                        <th className="px-4 py-3">{t('Role & Branch')}</th>
                                        <th className="px-4 py-3">{t('Counter Security')}</th>
                                        <th className="px-4 py-3">{t('Shift Status')}</th>
                                        <th className="px-4 py-3 text-right">{t("Today's Sales")}</th>
                                        <th className="px-4 py-3 text-right">{t('Discounts')}</th>
                                        <th className="px-4 py-3 text-right">{t('Actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {filteredCashiers.map((c) => (
                                        <tr key={c.id} className="hover:bg-paper/40">
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-xs font-extrabold text-white">
                                                        {(c.name || 'U').slice(0, 2).toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-1.5 font-semibold text-ink">
                                                            {c.name}
                                                            {!c.is_active && <Badge tone="danger">{t('Disabled')}</Badge>}
                                                        </div>
                                                        <div className="text-xs text-ink-soft">{c.email}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge tone={c.role === 'owner' ? 'warn' : c.role === 'manager' ? 'brand' : 'neutral'}>
                                                        {c.role}
                                                    </Badge>
                                                    <span className="text-xs text-ink-soft">{c.branch || '—'}</span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                {c.has_pin ? (
                                                    <Badge tone="brand">{t('PIN Set')} ✓</Badge>
                                                ) : (
                                                    <Badge tone="warn">{t('No Counter PIN')}</Badge>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                {c.open_shift ? (
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                                                        <span className="pulse-dot h-2 w-2 rounded-full bg-emerald-500" />
                                                        {t('Shift Open')}
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-ink-soft">{t('Off Shift')}</span>
                                                )}
                                            </td>
                                            <td className="tabular px-4 py-3 text-right">
                                                <div className="font-bold text-ink">{money(c.today_revenue)}</div>
                                                <div className="text-[11px] text-ink-soft">
                                                    {c.today_sales} {t('bills')}
                                                </div>
                                            </td>
                                            <td className="tabular px-4 py-3 text-right text-xs font-medium text-ink-soft">
                                                {money(c.today_discounts)}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                {canManage ? (
                                                    <div className="flex justify-end gap-2">
                                                        <Button size="sm" variant="secondary" onClick={() => openEdit(c)}>
                                                            {t('Edit / Set PIN')}
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <Button size="sm" variant="secondary" href="/pos/shift">
                                                        {t('My Shift')}
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>
            )}

            {/* TAB 2: COMPLETE SHORTCUT REFERENCE (+ PRINTABLE A4 CHEAT SHEET) */}
            {tab === 'shortcuts' && (
                <div className="print-area space-y-5">
                    <div className="hidden border-b border-line pb-3 print:flex print:items-center print:justify-between">
                        <div>
                            <div className="text-lg font-extrabold text-ink">{tenant?.name || 'ALTRIX POS'} — Counter Shortcut Guide</div>
                            <div className="text-xs text-ink-soft">Keep laminated at the cashier terminal for fast, accurate billing.</div>
                        </div>
                        <div className="text-xs font-semibold text-ink-soft uppercase">{industry}</div>
                    </div>

                    {/* Section 1: Core Billing Shortcuts (Function Keys) */}
                    <Card className="p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                            <div>
                                <h2 className="text-base font-bold text-ink">1. {t('Core Billing Shortcuts (Function Keys)')}</h2>
                                <p className="text-xs text-ink-soft">
                                    {t('Single-key speed buttons for the cashier. F5 (Refresh) and F11 (Fullscreen) are intentionally excluded.')}
                                </p>
                            </div>
                            <Badge tone="brand">{t('1-Key Billing')}</Badge>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                            {shortcuts.core.map((s) => (
                                <div key={s.key} className="flex items-start gap-3 rounded-xl border border-line/80 bg-paper/45 p-3">
                                    <Keycap tone={s.key === 'F12' || s.key === 'F10' ? 'saffron' : 'brand'}>{s.key}</Keycap>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-sm font-bold text-ink">{s.label}</span>
                                            {s.badge && <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-ink-soft ring-1 ring-line">{s.badge}</span>}
                                        </div>
                                        <p className="mt-0.5 text-xs text-ink-soft">{s.description}</p>
                                        <p className="mt-1 text-[11px] font-medium text-brand-700">{s.singlish}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    {/* Section 2: Cart Navigation & Fast Quantity */}
                    <Card className="p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                            <div>
                                <h2 className="text-base font-bold text-ink">2. {t('Cart Navigation & Fast Quantity (Numpad & Arrows)')}</h2>
                                <p className="text-xs text-ink-soft">
                                    {t('Ideal when scanning with the left hand and adjusting quantities on the right-hand Numpad.')}
                                </p>
                            </div>
                            <Badge tone="slate">{t('Numpad Flow')}</Badge>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                            {shortcuts.navigation.map((s) => (
                                <div key={s.key} className="flex items-start gap-3 rounded-xl border border-line/80 bg-paper/45 p-3">
                                    <Keycap tone="slate">{s.key}</Keycap>
                                    <div className="min-w-0 flex-1">
                                        <div className="text-sm font-bold text-ink">{s.label}</div>
                                        <p className="mt-0.5 text-xs text-ink-soft">{s.description}</p>
                                        <p className="mt-1 text-[11px] font-medium text-brand-700">{s.singlish}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    {/* Section 3: Sensitive & Admin Actions (Alt + Key) */}
                    <Card className="p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                            <div>
                                <h2 className="text-base font-bold text-ink">3. {t('Sensitive & Admin Actions (Combo Keys)')}</h2>
                                <p className="text-xs text-ink-soft">
                                    {t('Uses Alt + [Key] so critical actions never fire by accident and never clash with browser Ctrl shortcuts.')}
                                </p>
                            </div>
                            <Badge tone="danger">{t('Protected Actions')}</Badge>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                            {shortcuts.admin.map((s) => (
                                <div key={s.key} className="flex items-start gap-3 rounded-xl border border-line/80 bg-paper/45 p-3">
                                    <Keycap tone={s.sensitive ? 'danger' : 'slate'}>{s.key}</Keycap>
                                    <div className="min-w-0 flex-1">
                                        <div className="text-sm font-bold text-ink">{s.label}</div>
                                        <p className="mt-0.5 text-xs text-ink-soft">{s.description}</p>
                                        <p className="mt-1 text-[11px] font-medium text-brand-700">{s.singlish}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    {/* Section 4: Industry-Specific & Browser Safety Rules */}
                    <div className="grid gap-4 lg:grid-cols-2">
                        {shortcuts.industrySpecific.length > 0 && (
                            <Card className="p-5">
                                <h2 className="mb-3 text-base font-bold text-ink">
                                    4. {t('Industry-Specific Hotkeys')} ({industry.toUpperCase()})
                                </h2>
                                <div className="space-y-2.5">
                                    {shortcuts.industrySpecific.map((s) => (
                                        <div key={s.key} className="flex items-start gap-3 rounded-xl border border-brand-500/20 bg-brand-50/40 p-3">
                                            <Keycap tone="brand">{s.key}</Keycap>
                                            <div>
                                                <div className="text-sm font-bold text-ink">{s.label}</div>
                                                <p className="text-xs text-ink-soft">{s.description}</p>
                                                <p className="mt-0.5 text-[11px] font-medium text-brand-700">{s.singlish}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        )}

                        <Card className={`p-5 ${shortcuts.industrySpecific.length === 0 ? 'lg:col-span-2' : ''}`}>
                            <h2 className="mb-3 text-base font-bold text-ink">{t('Browser Safety & Training Rules')}</h2>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                                {shortcuts.safetyRules.map((rule) => (
                                    <div key={rule.title} className="rounded-xl border border-line bg-paper/50 p-3">
                                        <div className="text-xs font-bold text-ink">{rule.title}</div>
                                        <p className="mt-1 text-xs leading-relaxed text-ink-soft">{rule.detail}</p>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    </div>
                </div>
            )}

            {/* Add / Edit Cashier Modal */}
            <Modal
                open={creating || Boolean(editing)}
                onClose={closeModal}
                title={editing ? `${t('Edit Staff')}: ${editing.name}` : t('Add Cashier / Staff Member')}
            >
                <form onSubmit={submitUser} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Full Name')} error={form.errors.name}>
                            <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} required />
                        </Field>
                        <Field label={t('Email (Login ID)')} error={form.errors.email}>
                            <Input type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} required />
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field
                            label={editing ? t('New Password (leave blank to keep)') : t('Password (min 8 chars)')}
                            error={form.errors.password}
                        >
                            <Input
                                type="password"
                                value={form.data.password}
                                onChange={(e) => form.setData('password', e.target.value)}
                                required={!editing}
                            />
                        </Field>
                        <Field
                            label={t('Counter PIN (4-6 digits for Alt+L Unlock)')}
                            error={form.errors.pin}
                        >
                            <Input
                                type="password"
                                inputMode="numeric"
                                maxLength={6}
                                placeholder={editing?.has_pin ? '•••• (leave blank to keep)' : 'e.g. 1234'}
                                value={form.data.pin}
                                onChange={(e) => form.setData('pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                            />
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field label={t('Role')} error={form.errors.role}>
                            <Select value={form.data.role} onChange={(e) => form.setData('role', e.target.value)}>
                                {roles.map((r) => (
                                    <option key={r} value={r}>
                                        {r}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Assigned Branch')} error={form.errors.branch_id}>
                            <Select value={form.data.branch_id} onChange={(e) => form.setData('branch_id', e.target.value)}>
                                {branches.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.name}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('POS Language')} error={form.errors.locale}>
                            <Select value={form.data.locale} onChange={(e) => form.setData('locale', e.target.value)}>
                                {Object.entries(locales).map(([code, name]) => (
                                    <option key={code} value={code}>
                                        {name}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                    </div>

                    <Checkbox
                        label={t('Active account (can log in and bill at POS)')}
                        checked={Boolean(form.data.is_active)}
                        onChange={(e) => form.setData('is_active', e.target.checked)}
                    />

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="secondary" onClick={closeModal}>
                            {t('Cancel')}
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {editing ? t('Save Cashier Changes') : t('Create Cashier')}
                        </Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
