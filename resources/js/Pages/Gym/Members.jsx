import { Head, useForm, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

function todayIso() {
    return new Date().toISOString().slice(0, 10);
}

function addDaysIso(startStr, days) {
    const d = startStr ? new Date(`${startStr}T00:00:00`) : new Date();
    if (Number.isNaN(d.getTime())) return todayIso();
    d.setDate(d.getDate() + Math.max(1, Number(days) || 30));
    return d.toISOString().slice(0, 10);
}

function buildReminderWhatsApp(member, gymName, currency) {
    const raw = String(member.phone || '').replace(/\D/g, '');
    const phone = raw.startsWith('0') ? `94${raw.slice(1)}` : raw.startsWith('94') ? raw : raw ? `94${raw}` : '';
    const overdue = member.days_until_expiry < 0;
    const lines = [
        `*${gymName || 'ALTRIX GYM & FITNESS'}* 🏋️`,
        overdue ? `⚠️ *Membership Payment Overdue Reminder*` : `🔔 *Membership Renewal Reminder*`,
        `Hi ${member.full_name} (${member.member_code}),`,
        overdue
            ? `Your *${member.plan_name}* plan expired on *${member.membership_expiry}* (${Math.abs(member.days_until_expiry)} days ago). Fingerprint door access is paused until renewal.`
            : `Your *${member.plan_name}* plan expires on *${member.membership_expiry}* (${member.days_until_expiry} days left).`,
        `Renewal Fee: *${money(member.plan_fee, currency)}*`,
        `Please renew at the front desk to keep your fingerprint access active. Thank you!`,
    ];
    return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export default function Members({ members = [], plans = {}, portalUrl = '', stats = {} }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency ?? 'LKR';
    const planNames = Object.keys(plans);

    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [copiedPortal, setCopiedPortal] = useState(false);

    const form = useForm({
        full_name: '',
        phone: '',
        email: '',
        nic_no: '',
        gender: 'male',
        date_of_birth: '',
        emergency_contact: '',
        blood_group: '',
        height_cm: '',
        weight_kg: '',
        medical_notes: '',
        plan_name: planNames[0] || 'Monthly',
        plan_fee: 5500,
        plan_days: plans[planNames[0]] || 30,
        membership_start: todayIso(),
        membership_expiry: addDaysIso(todayIso(), 30),
        status: 'active',
        biometric_template_id: '',
        rfid_card_uid: '',
        portal_pin: '',
        notes: '',
    });

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return members.filter((m) => {
            if (filter !== 'all' && m.payment_status !== filter) return false;
            if (!q) return true;
            return (
                (m.full_name || '').toLowerCase().includes(q) ||
                (m.member_code || '').toLowerCase().includes(q) ||
                (m.phone || '').toLowerCase().includes(q) ||
                (m.biometric_template_id || '').toLowerCase().includes(q) ||
                (m.rfid_card_uid || '').toLowerCase().includes(q)
            );
        });
    }, [members, filter, search]);

    const openCreate = () => {
        setEditing(null);
        form.reset();
        form.clearErrors();
        const start = todayIso();
        form.setData({
            full_name: '',
            phone: '',
            email: '',
            nic_no: '',
            gender: 'male',
            date_of_birth: '',
            emergency_contact: '',
            blood_group: '',
            height_cm: '',
            weight_kg: '',
            medical_notes: '',
            plan_name: 'Monthly',
            plan_fee: 5500,
            plan_days: 30,
            membership_start: start,
            membership_expiry: addDaysIso(start, 30),
            status: 'active',
            biometric_template_id: '',
            rfid_card_uid: '',
            portal_pin: '1234',
            notes: '',
        });
        setModalOpen(true);
    };

    const openEdit = (m) => {
        setEditing(m);
        form.clearErrors();
        form.setData({
            full_name: m.full_name || '',
            phone: m.phone || '',
            email: m.email || '',
            nic_no: m.nic_no || '',
            gender: m.gender || 'male',
            date_of_birth: m.date_of_birth || '',
            emergency_contact: m.emergency_contact || '',
            blood_group: m.blood_group || '',
            height_cm: m.height_cm ?? '',
            weight_kg: m.weight_kg ?? '',
            medical_notes: m.medical_notes || '',
            plan_name: m.plan_name || 'Monthly',
            plan_fee: m.plan_fee || 0,
            plan_days: m.plan_days || 30,
            membership_start: m.membership_start || todayIso(),
            membership_expiry: m.membership_expiry || todayIso(),
            status: m.status || 'active',
            biometric_template_id: m.biometric_template_id || '',
            rfid_card_uid: m.rfid_card_uid || '',
            portal_pin: '',
            notes: m.notes || '',
        });
        setModalOpen(true);
    };

    const submit = (e) => {
        e.preventDefault();
        if (editing) {
            form.put(`/gym/members/${editing.id}`, {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        } else {
            form.post('/gym/members', {
                preserveScroll: true,
                onSuccess: () => setModalOpen(false),
            });
        }
    };

    return (
        <>
            <Head title={t('Gym Members & Payment Reminders')} />

            <TechHero
                eyebrow={t('GYM & FITNESS SUITE')}
                title={t('Gym Members & Payment Reminders')}
                subtitle={t('Track member profiles, biometric Fingerprint/RFID IDs, automated expiry alerts, 1-click WhatsApp fee reminders, and POS renewals.')}
                accent="amber"
                stats={[
                    { label: t('Total Members'), value: stats.total_members ?? 0 },
                    { label: t('Active'), value: stats.active_count ?? 0, tone: 'text-emerald-300' },
                    { label: t('Due ≤ 7 Days'), value: stats.due_soon_count ?? 0, tone: 'text-amber-300' },
                    { label: t('Overdue / Expired'), value: stats.overdue_count ?? 0, tone: 'text-rose-400' },
                ]}
            >
                <Button
                    variant="secondary"
                    onClick={() => {
                        navigator.clipboard?.writeText(portalUrl);
                        setCopiedPortal(true);
                        setTimeout(() => setCopiedPortal(false), 2500);
                    }}
                >
                    {copiedPortal ? `✓ ${t('Portal Link Copied')}` : `🔗 ${t('Copy Member Portal')}`}
                </Button>
                <a
                    href={portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/20"
                >
                    {t('Member Login')} ↗
                </a>
                <Button variant="accent" onClick={openCreate}>
                    + {t('Add Member')}
                </Button>
            </TechHero>

            {/* Filter Pills & Search */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                    {[
                        { key: 'all', label: `${t('All')} (${members.length})` },
                        { key: 'overdue', label: `🔴 ${t('Payment Overdue')} (${stats.overdue_count ?? 0})` },
                        { key: 'due_soon', label: `🟠 ${t('Due ≤ 7 Days')} (${stats.due_soon_count ?? 0})` },
                        { key: 'active', label: `🟢 ${t('Active')} (${stats.active_count ?? 0})` },
                        { key: 'frozen', label: `❄ ${t('Frozen')}` },
                    ].map((pill) => (
                        <button
                            key={pill.key}
                            type="button"
                            onClick={() => setFilter(pill.key)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                                filter === pill.key
                                    ? 'bg-slate-900 text-white shadow-xs'
                                    : 'border border-line bg-white text-ink-soft hover:text-ink'
                            }`}
                        >
                            {pill.label}
                        </button>
                    ))}
                </div>
                <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('Search GYM-, name, phone, FP-ID, RFID...')}
                    className="h-9 w-72"
                />
            </div>

            <Card className="overflow-hidden" padded={false}>
                {filtered.length === 0 ? (
                    <div className="p-6 text-center">
                        <Empty>{t('No gym members found. Register your first member with Fingerprint ID & payment due date.')}</Empty>
                        <div className="pb-6">
                            <Button variant="primary" onClick={openCreate}>
                                + {t('Register First Member')}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">{t('Member')}</th>
                                    <th className="px-4 py-3">{t('Biometric / IoT ID')}</th>
                                    <th className="px-4 py-3">{t('Plan & Fee')}</th>
                                    <th className="px-4 py-3">{t('Expiry & Reminder')}</th>
                                    <th className="px-4 py-3 text-right">{t('Actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {filtered.map((m) => (
                                    <tr key={m.id} className="hover:bg-paper/40">
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono text-xs font-extrabold text-rose-700">{m.member_code}</span>
                                                <span className="font-bold text-ink">{m.full_name}</span>
                                            </div>
                                            <div className="text-xs text-ink-soft">
                                                {m.phone || '—'} {m.blood_group ? `· ${m.blood_group}` : ''} {m.weight_kg ? `· ${m.weight_kg}kg` : ''}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <div className="flex flex-wrap gap-1">
                                                {m.biometric_template_id ? (
                                                    <Badge tone="info">👆 {m.biometric_template_id}</Badge>
                                                ) : (
                                                    <Badge tone="neutral">{t('No FP ID')}</Badge>
                                                )}
                                                {m.rfid_card_uid && <Badge tone="violet">💳 {m.rfid_card_uid}</Badge>}
                                                {m.has_pin && <Badge tone="brand">PIN ✓</Badge>}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <div className="font-bold text-ink">{m.plan_name}</div>
                                            <div className="tabular text-ink-soft">{money(m.plan_fee, currency)} · {m.plan_days}d</div>
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <div className="font-semibold text-ink">{m.membership_expiry}</div>
                                            <div className="mt-0.5">
                                                {m.payment_status === 'overdue' ? (
                                                    <Badge tone="danger">{t('Overdue')} {Math.abs(m.days_until_expiry)}d</Badge>
                                                ) : m.payment_status === 'due_soon' ? (
                                                    <Badge tone="warn">
                                                        {m.days_until_expiry === 0 ? t('Due Today') : `${t('Due in')} ${m.days_until_expiry}d`}
                                                    </Badge>
                                                ) : m.payment_status === 'frozen' ? (
                                                    <Badge tone="neutral">{t('Frozen')}</Badge>
                                                ) : (
                                                    <Badge tone="brand">{m.days_until_expiry} {t('days left')}</Badge>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex flex-wrap justify-end gap-1.5">
                                                <Button size="sm" variant="accent" href={`/pos?gym_member=${m.id}`}>
                                                    {t('Renew in POS')}
                                                </Button>
                                                {m.phone && (
                                                    <a
                                                        href={buildReminderWhatsApp(m, tenant?.name, currency)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex h-8 items-center rounded-xl border border-emerald-600/30 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                                                    >
                                                        💬 {t('Remind')}
                                                    </a>
                                                )}
                                                <Button size="sm" variant="secondary" onClick={() => openEdit(m)}>
                                                    {t('Edit')}
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            {/* Add / Edit Gym Member Modal */}
            <Modal open={modalOpen} wide onClose={() => setModalOpen(false)} title={editing ? `${t('Edit Member')}: ${editing.member_code}` : t('Register Gym Member')}>
                <form onSubmit={submit} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field label={t('Full Name')} error={form.errors.full_name} className="sm:col-span-2">
                            <Input value={form.data.full_name} onChange={(e) => form.setData('full_name', e.target.value)} required />
                        </Field>
                        <Field label={t('Phone (WhatsApp)')} error={form.errors.phone}>
                            <Input value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} placeholder="0771234567" />
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                        <Field label={t('NIC No')}>
                            <Input value={form.data.nic_no} onChange={(e) => form.setData('nic_no', e.target.value)} />
                        </Field>
                        <Field label={t('Gender')}>
                            <Select value={form.data.gender} onChange={(e) => form.setData('gender', e.target.value)}>
                                <option value="male">Male</option>
                                <option value="female">Female</option>
                                <option value="other">Other</option>
                            </Select>
                        </Field>
                        <Field label={t('Height (cm)')}>
                            <Input type="number" step="0.1" value={form.data.height_cm} onChange={(e) => form.setData('height_cm', e.target.value)} placeholder="175" />
                        </Field>
                        <Field label={t('Weight (kg)')}>
                            <Input type="number" step="0.1" value={form.data.weight_kg} onChange={(e) => form.setData('weight_kg', e.target.value)} placeholder="72" />
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                        <Field label={t('Membership Plan')}>
                            <Select
                                value={form.data.plan_name}
                                onChange={(e) => {
                                    const plan = e.target.value;
                                    const days = plans[plan] || 30;
                                    form.setData((prev) => ({
                                        ...prev,
                                        plan_name: plan,
                                        plan_days: days,
                                        membership_expiry: addDaysIso(prev.membership_start, days),
                                    }));
                                }}
                            >
                                {planNames.map((p) => (
                                    <option key={p} value={p}>{p} ({plans[p]}d)</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Plan Fee (LKR)')} error={form.errors.plan_fee}>
                            <Input type="number" min="0" value={form.data.plan_fee} onChange={(e) => form.setData('plan_fee', e.target.value)} required />
                        </Field>
                        <Field label={t('Start Date')} error={form.errors.membership_start}>
                            <Input
                                type="date"
                                value={form.data.membership_start}
                                onChange={(e) => {
                                    const start = e.target.value;
                                    form.setData((prev) => ({
                                        ...prev,
                                        membership_start: start,
                                        membership_expiry: addDaysIso(start, prev.plan_days),
                                    }));
                                }}
                                required
                            />
                        </Field>
                        <Field label={t('Expiry / Next Due')} error={form.errors.membership_expiry}>
                            <Input type="date" value={form.data.membership_expiry} onChange={(e) => form.setData('membership_expiry', e.target.value)} required />
                        </Field>
                    </div>

                    <div className="grid gap-3 rounded-2xl border border-line bg-paper/60 p-3 sm:grid-cols-4">
                        <Field label={t('Fingerprint Slot ID (IoT)')}>
                            <Input value={form.data.biometric_template_id} onChange={(e) => form.setData('biometric_template_id', e.target.value)} placeholder="FP-101" />
                        </Field>
                        <Field label={t('RFID Card UID')}>
                            <Input value={form.data.rfid_card_uid} onChange={(e) => form.setData('rfid_card_uid', e.target.value)} placeholder="RFID-8841" />
                        </Field>
                        <Field label={t('Member Portal PIN (4-6 digits)')} error={form.errors.portal_pin}>
                            <Input
                                type="password"
                                inputMode="numeric"
                                maxLength={6}
                                value={form.data.portal_pin}
                                onChange={(e) => form.setData('portal_pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                                placeholder={editing ? '•••• (leave blank)' : '1234'}
                            />
                        </Field>
                        {editing && (
                            <Field label={t('Status')}>
                                <Select value={form.data.status} onChange={(e) => form.setData('status', e.target.value)}>
                                    <option value="active">Active</option>
                                    <option value="frozen">Frozen</option>
                                    <option value="expired">Expired</option>
                                </Select>
                            </Field>
                        )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Emergency Contact')}>
                            <Input value={form.data.emergency_contact} onChange={(e) => form.setData('emergency_contact', e.target.value)} placeholder="Name & Phone" />
                        </Field>
                        <Field label={t('Blood Group & Medical Notes')}>
                            <Input value={form.data.medical_notes} onChange={(e) => form.setData('medical_notes', e.target.value)} placeholder="O+ · No injuries" />
                        </Field>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setModalOpen(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{editing ? t('Save Member') : t('Register Member')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
