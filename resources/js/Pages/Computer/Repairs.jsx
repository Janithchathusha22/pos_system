import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, Pagination, Select, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money } from '../../lib/util';

const STAGES = [
    { key: 'received', label: 'Received', dot: 'bg-sky-500', ring: 'ring-sky-500/30', chip: 'bg-sky-50 text-sky-700' },
    { key: 'diagnosing', label: 'Diagnosing', dot: 'bg-violet-500', ring: 'ring-violet-500/30', chip: 'bg-violet-50 text-violet-700' },
    { key: 'waiting_parts', label: 'Waiting Parts', dot: 'bg-amber-500', ring: 'ring-amber-500/30', chip: 'bg-amber-50 text-amber-700' },
    { key: 'ready', label: 'Ready for Pickup', dot: 'bg-emerald-500', ring: 'ring-emerald-500/30', chip: 'bg-emerald-50 text-emerald-700' },
    { key: 'collected', label: 'Collected', dot: 'bg-slate-400', ring: 'ring-slate-400/30', chip: 'bg-slate-100 text-slate-600' },
];
const STAGE = Object.fromEntries([...STAGES, { key: 'cancelled', label: 'Cancelled', dot: 'bg-red-500', chip: 'bg-red-50 text-red-700' }].map((s) => [s.key, s]));
const DEVICE_TYPES = ['Laptop', 'Desktop PC', 'All-in-One', 'Monitor', 'Printer', 'Console', 'Other'];

function waLink(phone, text) {
    const digits = String(phone || '').replace(/\D/g, '');
    const intl = digits.startsWith('0') ? `94${digits.slice(1)}` : digits;
    return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

export default function Repairs({ jobs, counts = {}, filters = {}, customers = [] }) {
    const { t } = useT();
    const { tenant, auth } = usePage().props;
    const isOwner = Boolean(auth?.user?.is_owner);
    const currency = tenant?.currency ?? 'LKR';
    const [seeding, setSeeding] = useState(false);
    const [intakeOpen, setIntakeOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [slip, setSlip] = useState(null);
    const [search, setSearch] = useState(filters.search ?? '');
    const [view, setView] = useState('board');

    const list = jobs?.data ?? [];

    const intake = useForm({
        customer_id: '',
        customer_name: '',
        customer_phone: '',
        device_type: 'Laptop',
        device_brand_model: '',
        device_serial: '',
        accessories_received: 'Charger',
        reported_issue: '',
        estimated_cost: '',
        advance_paid: '',
        promised_date: '',
    });

    const edit = useForm({ status: '', diagnosis_notes: '', final_cost: '', advance_paid: '', promised_date: '' });

    const openEdit = (job) => {
        setEditing(job);
        edit.setData({
            status: job.status,
            diagnosis_notes: job.diagnosis_notes ?? '',
            final_cost: job.final_cost ?? '',
            advance_paid: job.advance_paid ?? '',
            promised_date: job.promised_date?.slice(0, 10) ?? '',
        });
    };

    const filter = (status) => router.get('/computer/repairs', { status, search }, { preserveState: true, preserveScroll: true });

    const quickMove = (job, status) => router.put(`/computer/repairs/${job.id}`, { status }, { preserveScroll: true });

    const nextStage = (status) => {
        const idx = STAGES.findIndex((s) => s.key === status);
        return idx >= 0 && idx < STAGES.length - 1 ? STAGES[idx + 1] : null;
    };

    const JobCard = ({ job }) => {
        const stage = STAGE[job.status] ?? STAGE.received;
        const balance = Math.max(0, Number(job.final_cost || job.estimated_cost || 0) - Number(job.advance_paid || 0));
        const overdue = job.promised_date && !['ready', 'collected', 'cancelled'].includes(job.status) && new Date(job.promised_date) < new Date(new Date().toDateString());
        const next = nextStage(job.status);
        return (
            <div className="group rounded-2xl border border-line bg-surface p-3.5 shadow-xs transition hover:-translate-y-0.5 hover:border-brand-500/40 hover:shadow-[0_12px_24px_-12px_rgba(16,24,40,0.25)]">
                <div className="flex items-start justify-between gap-2">
                    <button type="button" onClick={() => openEdit(job)} className="font-mono text-[11px] font-bold text-ink-soft hover:text-brand-700">
                        {job.job_no}
                    </button>
                    {overdue && <Badge tone="danger">{t('Overdue')}</Badge>}
                </div>
                <div className="mt-1 text-sm font-bold leading-snug text-ink">{job.device_brand_model}</div>
                <div className="text-[11px] text-ink-soft">
                    {job.device_type} {job.device_serial ? `· S/N ${job.device_serial}` : ''}
                </div>
                <p className="mt-2 line-clamp-2 rounded-xl bg-paper px-2.5 py-1.5 text-[11px] text-ink-soft">{job.diagnosis_notes || job.reported_issue}</p>
                <div className="mt-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-emerald-400 text-[10px] font-extrabold text-white">
                            {(job.customer_name || '?').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                            <div className="truncate text-[11px] font-semibold">{job.customer_name}</div>
                            <div className="text-[10px] text-ink-soft">{job.customer_phone}</div>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="tabular text-xs font-extrabold text-ink">{money(job.final_cost || job.estimated_cost || 0, currency)}</div>
                        {balance > 0 && <div className="tabular text-[10px] font-semibold text-amber-700">Due {money(balance, '')}</div>}
                    </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line/70 pt-2.5">
                    {next && (
                        <button
                            type="button"
                            onClick={() => quickMove(job, next.key)}
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${next.chip} transition hover:brightness-95`}
                        >
                            → {t(next.label)}
                        </button>
                    )}
                    <button type="button" onClick={() => setSlip(job)} className="rounded-full bg-paper px-2.5 py-1 text-[10px] font-bold text-ink-soft hover:text-ink">
                        🖨 {t('Slip')}
                    </button>
                    {job.status === 'ready' && job.customer_phone && (
                        <a
                            href={waLink(job.customer_phone, `Hi ${job.customer_name}, your ${job.device_brand_model} (Job ${job.job_no}) is READY for pickup at ${tenant?.name}. Balance: ${currency} ${balance.toFixed(2)}. Thank you!`)}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-600"
                        >
                            WhatsApp
                        </a>
                    )}
                    {job.sale_id ? (
                        <a href={`/pos/sales/${job.sale_id}`} className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-bold text-brand-700 ring-1 ring-brand-500/25 hover:bg-brand-100">
                            ✓ {t('Invoice')}
                        </a>
                    ) : (
                        ['ready', 'collected'].includes(job.status) && (
                            <a href={`/pos?repair=${job.id}`} className="rounded-full bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-700">
                                ⚡ {t('Bill')}
                            </a>
                        )
                    )}
                </div>
            </div>
        );
    };

    return (
        <>
            <Head title={t('Repair Jobs')} />
            <TechHero
                eyebrow={t('Service Bench')}
                accent="violet"
                title={t('Tech Repair & Laptop Servicing')}
                subtitle={t('Check devices in, track diagnosis through every bench stage, notify customers on WhatsApp, and bill the job in POS.')}
                stats={[
                    { label: t('On the Bench'), value: (counts.received ?? 0) + (counts.diagnosing ?? 0), tone: 'text-violet-300' },
                    { label: t('Waiting Parts'), value: counts.waiting_parts ?? 0, tone: 'text-amber-300' },
                    { label: t('Ready for Pickup'), value: counts.ready ?? 0, tone: 'text-emerald-300' },
                    { label: t('Total Jobs'), value: counts.all ?? 0 },
                ]}
            >
                <Button variant="accent" onClick={() => setIntakeOpen(true)}>
                    + {t('New Repair Intake')}
                </Button>
            </TechHero>

            {/* Filter / search bar */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1.5 rounded-2xl border border-line bg-surface p-1.5 shadow-xs">
                    {[{ key: 'all', label: 'All', dot: 'bg-ink' }, ...STAGES].map((s) => (
                        <button
                            key={s.key}
                            type="button"
                            onClick={() => filter(s.key)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                                (filters.status ?? 'all') === s.key ? 'bg-slate-900 text-white shadow' : 'text-ink-soft hover:bg-paper'
                            }`}
                        >
                            <span className={`size-1.5 rounded-full ${s.dot}`} />
                            {t(s.label)}
                            <span className="tabular opacity-70">{counts[s.key] ?? 0}</span>
                        </button>
                    ))}
                </div>
                <form
                    className="ml-auto flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        filter(filters.status ?? 'all');
                    }}
                >
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Job no, name, phone, S/N…')} className="w-60" />
                    <div className="inline-flex rounded-xl border border-line bg-surface p-1">
                        {['board', 'list'].map((v) => (
                            <button
                                key={v}
                                type="button"
                                onClick={() => setView(v)}
                                className={`rounded-lg px-2.5 text-xs font-semibold ${view === v ? 'bg-brand-600 text-white' : 'text-ink-soft'}`}
                            >
                                {v === 'board' ? t('Board') : t('List')}
                            </button>
                        ))}
                    </div>
                </form>
            </div>

            {list.length === 0 ? (
                <Card>
                    <Empty>{t('No repair jobs yet. Click “New Repair Intake” to check in a device.')}</Empty>
                    {isOwner && (
                        <div className="mt-2 flex justify-center pb-4">
                            <Button
                                variant="secondary"
                                disabled={seeding}
                                onClick={() => {
                                    setSeeding(true);
                                    router.post('/settings/sample-data', {}, { preserveScroll: true, onFinish: () => setSeeding(false) });
                                }}
                            >
                                ✨ {seeding ? t('Loading Sample Data…') : t('Load Sample Computer Shop Data')}
                            </Button>
                        </div>
                    )}
                </Card>
            ) : view === 'board' ? (
                <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-5">
                    {STAGES.map((stage) => {
                        const col = list.filter((j) => j.status === stage.key);
                        return (
                            <div key={stage.key} className="min-w-[230px] rounded-3xl border border-line/70 bg-white/60 p-2.5 backdrop-blur">
                                <div className="mb-2.5 flex items-center justify-between px-1.5">
                                    <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink">
                                        <span className={`size-2 rounded-full ${stage.dot} ring-4 ${stage.ring}`} />
                                        {t(stage.label)}
                                    </span>
                                    <span className="tabular rounded-full bg-paper px-2 text-[11px] font-bold text-ink-soft">{col.length}</span>
                                </div>
                                <div className="stagger space-y-2.5">
                                    {col.length === 0 && <div className="rounded-2xl border border-dashed border-line py-6 text-center text-[11px] text-ink-soft">—</div>}
                                    {col.map((job) => (
                                        <JobCard key={job.id} job={job} />
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {list.map((job) => (
                        <div key={job.id} className="relative">
                            <span className={`absolute top-3.5 right-3.5 z-10 rounded-full px-2 py-0.5 text-[10px] font-bold ${STAGE[job.status]?.chip}`}>{t(STAGE[job.status]?.label)}</span>
                            <JobCard job={job} />
                        </div>
                    ))}
                </div>
            )}
            <Pagination links={jobs?.links} />

            {/* Intake Modal */}
            <Modal open={intakeOpen} wide title={t('New Repair Intake')} onClose={() => setIntakeOpen(false)}>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        intake.post('/computer/repairs', {
                            preserveScroll: true,
                            onSuccess: () => {
                                intake.reset();
                                setIntakeOpen(false);
                            },
                        });
                    }}
                >
                    <div className="rounded-2xl bg-paper p-3.5">
                        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-soft">1 · {t('Customer')}</div>
                        <div className="grid gap-3 sm:grid-cols-3">
                            <Field label={t('Existing customer')}>
                                <Select
                                    value={intake.data.customer_id}
                                    onChange={(e) => {
                                        const c = customers.find((x) => String(x.id) === e.target.value);
                                        intake.setData((d) => ({ ...d, customer_id: e.target.value, customer_name: c?.name ?? d.customer_name, customer_phone: c?.phone ?? d.customer_phone }));
                                    }}
                                >
                                    <option value="">{t('New / walk-in')}</option>
                                    {customers.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label={t('Name')} error={intake.errors.customer_name}>
                                <Input value={intake.data.customer_name} onChange={(e) => intake.setData('customer_name', e.target.value)} />
                            </Field>
                            <Field label={t('Phone / WhatsApp')}>
                                <Input value={intake.data.customer_phone} onChange={(e) => intake.setData('customer_phone', e.target.value)} placeholder="077 123 4567" />
                            </Field>
                        </div>
                    </div>

                    <div className="rounded-2xl bg-paper p-3.5">
                        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-soft">2 · {t('Device')}</div>
                        <div className="mb-3 flex flex-wrap gap-1.5">
                            {DEVICE_TYPES.map((d) => (
                                <button
                                    key={d}
                                    type="button"
                                    onClick={() => intake.setData('device_type', d)}
                                    className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset transition ${
                                        intake.data.device_type === d ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-ink-soft ring-line hover:ring-violet-400'
                                    }`}
                                >
                                    {d}
                                </button>
                            ))}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                            <Field label={t('Brand & Model')} error={intake.errors.device_brand_model} className="sm:col-span-2">
                                <Input value={intake.data.device_brand_model} onChange={(e) => intake.setData('device_brand_model', e.target.value)} placeholder="HP Pavilion 15 / ASUS TUF F15" />
                            </Field>
                            <Field label={t('Device S/N')}>
                                <Input value={intake.data.device_serial} onChange={(e) => intake.setData('device_serial', e.target.value)} />
                            </Field>
                            <Field label={t('Accessories received')} className="sm:col-span-3">
                                <Input value={intake.data.accessories_received} onChange={(e) => intake.setData('accessories_received', e.target.value)} placeholder="Charger, Bag, Mouse" />
                            </Field>
                            <Field label={t('Reported issue')} error={intake.errors.reported_issue} className="sm:col-span-3">
                                <textarea
                                    rows={2}
                                    value={intake.data.reported_issue}
                                    onChange={(e) => intake.setData('reported_issue', e.target.value)}
                                    className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                                    placeholder="No display, overheating, keyboard not working…"
                                />
                            </Field>
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field label={t('Estimated cost')}>
                            <Input type="number" min="0" value={intake.data.estimated_cost} onChange={(e) => intake.setData('estimated_cost', e.target.value)} />
                        </Field>
                        <Field label={t('Advance paid')}>
                            <Input type="number" min="0" value={intake.data.advance_paid} onChange={(e) => intake.setData('advance_paid', e.target.value)} />
                        </Field>
                        <Field label={t('Promised date')}>
                            <Input type="date" value={intake.data.promised_date} onChange={(e) => intake.setData('promised_date', e.target.value)} />
                        </Field>
                    </div>
                    <Button type="submit" size="lg" className="w-full" disabled={intake.processing}>
                        {t('Check In Device')}
                    </Button>
                </form>
            </Modal>

            {/* Update Modal */}
            <Modal open={Boolean(editing)} title={editing ? `${editing.job_no} · ${editing.device_brand_model}` : ''} onClose={() => setEditing(null)}>
                {editing && (
                    <form
                        className="space-y-3"
                        onSubmit={(e) => {
                            e.preventDefault();
                            edit.put(`/computer/repairs/${editing.id}`, { preserveScroll: true, onSuccess: () => setEditing(null) });
                        }}
                    >
                        <div className="grid grid-cols-2 gap-1.5">
                            {[...STAGES, STAGE.cancelled].map((s) => (
                                <button
                                    key={s.key}
                                    type="button"
                                    onClick={() => edit.setData('status', s.key)}
                                    className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ring-1 ring-inset transition ${
                                        edit.data.status === s.key ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-ink-soft ring-line hover:ring-ink/30'
                                    }`}
                                >
                                    <span className={`size-2 rounded-full ${s.dot}`} />
                                    {t(s.label)}
                                </button>
                            ))}
                        </div>
                        <Field label={t('Diagnosis / technician notes')}>
                            <textarea
                                rows={3}
                                value={edit.data.diagnosis_notes}
                                onChange={(e) => edit.setData('diagnosis_notes', e.target.value)}
                                className="w-full rounded-xl border border-line px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                            />
                        </Field>
                        <div className="grid grid-cols-3 gap-2">
                            <Field label={t('Final cost')}>
                                <Input type="number" min="0" value={edit.data.final_cost} onChange={(e) => edit.setData('final_cost', e.target.value)} />
                            </Field>
                            <Field label={t('Advance')}>
                                <Input type="number" min="0" value={edit.data.advance_paid} onChange={(e) => edit.setData('advance_paid', e.target.value)} />
                            </Field>
                            <Field label={t('Promised')}>
                                <Input type="date" value={edit.data.promised_date} onChange={(e) => edit.setData('promised_date', e.target.value)} />
                            </Field>
                        </div>
                        <Button type="submit" className="w-full" disabled={edit.processing}>
                            {t('Update Job')}
                        </Button>
                    </form>
                )}
            </Modal>

            {/* Printable Intake Slip */}
            <Modal open={Boolean(slip)} title={t('Job Intake Slip')} onClose={() => setSlip(null)}>
                {slip && (
                    <>
                        <div className="print-area mx-auto w-[76mm] rounded-xl border border-dashed border-ink/30 bg-white p-3 font-receipt text-[11px] text-ink print:border-0">
                            <div className="text-center">
                                <div className="text-sm font-extrabold">{tenant?.name}</div>
                                {tenant?.phone && <div>{tenant.phone}</div>}
                                <div className="mt-1 inline-block rounded bg-ink px-2 py-0.5 text-[10px] font-bold text-white">REPAIR JOB SLIP</div>
                            </div>
                            <div className="mt-2 text-center font-mono text-base font-extrabold">{slip.job_no}</div>
                            <div className="mt-2 space-y-0.5 border-y border-dashed border-ink/30 py-2">
                                <Row k="Customer" v={slip.customer_name} />
                                <Row k="Phone" v={slip.customer_phone} />
                                <Row k="Device" v={`${slip.device_type} · ${slip.device_brand_model}`} />
                                <Row k="S/N" v={slip.device_serial} />
                                <Row k="Accessories" v={slip.accessories_received} />
                                <Row k="Promised" v={slip.promised_date?.slice(0, 10)} />
                            </div>
                            <div className="mt-2">
                                <b>Issue:</b> {slip.reported_issue}
                            </div>
                            <div className="mt-2 space-y-0.5 border-t border-dashed border-ink/30 pt-2">
                                <Row k="Estimate" v={money(slip.estimated_cost, currency)} />
                                <Row k="Advance" v={money(slip.advance_paid, currency)} />
                            </div>
                            <p className="mt-2 text-[9px] leading-snug text-ink-soft">
                                Please bring this slip when collecting. Devices not collected within 60 days of the ready notice may be disposed. Data backup is the customer's responsibility.
                            </p>
                        </div>
                        <Button className="mt-4 w-full" onClick={() => window.print()}>
                            🖨 {t('Print Slip')}
                        </Button>
                    </>
                )}
            </Modal>
        </>
    );
}

function Row({ k, v }) {
    if (!v) return null;
    return (
        <div className="flex justify-between gap-2">
            <span className="text-ink-soft">{k}</span>
            <span className="text-right font-semibold">{v}</span>
        </div>
    );
}
