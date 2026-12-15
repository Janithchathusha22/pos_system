import { Head, router, useForm } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';

const TYPE_META = {
    workout_plan: { label: 'Workout Plan', tone: 'brand' },
    group_class: { label: 'Group Class', tone: 'info' },
    personal_training: { label: 'Personal Training', tone: 'warn' },
};

export default function Schedules({ schedules = [], members = [], days = [], types = [] }) {
    const { t } = useT();
    const [dayFilter, setDayFilter] = useState('all');
    const [modalOpen, setModalOpen] = useState(false);

    const form = useForm({
        title: '',
        schedule_type: 'workout_plan',
        gym_member_id: '',
        trainer_name: '',
        day_of_week: 'monday',
        start_time: '06:30',
        end_time: '07:30',
        exercises_text: '',
        is_active: true,
    });

    const filtered = useMemo(() => {
        if (dayFilter === 'all') return schedules;
        return schedules.filter((s) => s.day_of_week === dayFilter || s.day_of_week === 'daily');
    }, [schedules, dayFilter]);

    const submit = (e) => {
        e.preventDefault();
        form.post('/gym/schedules', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setModalOpen(false);
            },
        });
    };

    return (
        <>
            <Head title={t('Workout & Class Schedules')} />

            <TechHero
                eyebrow={t('TRAINING & TIMETABLE')}
                title={t('Workout Plans & Class Schedules')}
                subtitle={t('Assign personalized member workout splits, group fitness classes (Zumba, HIIT, Yoga), and personal training slots — visible live in the Member Portal.')}
                accent="violet"
                stats={[
                    { label: t('Total Schedules'), value: schedules.length },
                    { label: t('Group Classes'), value: schedules.filter((s) => s.schedule_type === 'group_class').length, tone: 'text-sky-300' },
                    { label: t('Workout Plans'), value: schedules.filter((s) => s.schedule_type === 'workout_plan').length, tone: 'text-emerald-300' },
                    { label: t('PT Sessions'), value: schedules.filter((s) => s.schedule_type === 'personal_training').length, tone: 'text-amber-300' },
                ]}
            >
                <Button variant="accent" onClick={() => setModalOpen(true)}>
                    + {t('Add Schedule')}
                </Button>
            </TechHero>

            <div className="mb-5 flex flex-wrap gap-1.5">
                <button
                    type="button"
                    onClick={() => setDayFilter('all')}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                        dayFilter === 'all' ? 'bg-slate-900 text-white' : 'border border-line bg-white text-ink-soft hover:text-ink'
                    }`}
                >
                    {t('All Days')} ({schedules.length})
                </button>
                {days.map((d) => (
                    <button
                        key={d}
                        type="button"
                        onClick={() => setDayFilter(d)}
                        className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize transition ${
                            dayFilter === d ? 'bg-brand-600 text-white' : 'border border-line bg-white text-ink-soft hover:text-ink'
                        }`}
                    >
                        {d}
                    </button>
                ))}
            </div>

            {filtered.length === 0 ? (
                <Card className="text-center">
                    <Empty>{t('No schedules created for this day yet. Add a group class or personalized member workout split.')}</Empty>
                    <Button variant="primary" onClick={() => setModalOpen(true)}>+ {t('Add Schedule')}</Button>
                </Card>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filtered.map((s) => {
                        const meta = TYPE_META[s.schedule_type] || TYPE_META.workout_plan;
                        return (
                            <Card key={s.id} className="flex flex-col justify-between">
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <Badge tone={meta.tone}>{t(meta.label)}</Badge>
                                        <span className="rounded-full bg-paper px-2.5 py-0.5 text-[11px] font-bold capitalize text-ink-soft">
                                            {s.day_of_week} {s.start_time ? `· ${s.start_time}` : ''} {s.end_time ? `– ${s.end_time}` : ''}
                                        </span>
                                    </div>
                                    <h3 className="mt-2.5 text-base font-extrabold text-ink">{s.title}</h3>
                                    <div className="mt-1 space-y-0.5 text-xs text-ink-soft">
                                        {s.trainer_name && <div>🏋️ {t('Trainer')}: <b className="text-ink">{s.trainer_name}</b></div>}
                                        <div>👤 {s.member_label ? s.member_label : t('Open to All Members')}</div>
                                    </div>

                                    {Array.isArray(s.exercises_json) && s.exercises_json.length > 0 && (
                                        <ul className="mt-3 space-y-1 rounded-xl bg-paper p-3 text-xs text-ink">
                                            {s.exercises_json.map((ex, i) => (
                                                <li key={i} className="flex items-start gap-1.5">
                                                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-brand-600" />
                                                    <span>{ex}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                                <div className="mt-4 flex justify-end border-t border-line/70 pt-3">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => router.delete(`/gym/schedules/${s.id}`, { preserveScroll: true })}
                                    >
                                        {t('Remove')}
                                    </Button>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            <Modal open={modalOpen} wide onClose={() => setModalOpen(false)} title={t('Create Workout Plan / Class Schedule')}>
                <form onSubmit={submit} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Title')} error={form.errors.title}>
                            <Input value={form.data.title} onChange={(e) => form.setData('title', e.target.value)} placeholder="Push Day — Chest & Triceps" required />
                        </Field>
                        <Field label={t('Schedule Type')}>
                            <Select value={form.data.schedule_type} onChange={(e) => form.setData('schedule_type', e.target.value)}>
                                {types.map((tp) => (
                                    <option key={tp} value={tp}>{TYPE_META[tp]?.label || tp}</option>
                                ))}
                            </Select>
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Assign to Member (Blank = All Members)')}>
                            <Select value={form.data.gym_member_id} onChange={(e) => form.setData('gym_member_id', e.target.value)}>
                                <option value="">{t('All Gym Members (Group Class)')}</option>
                                {members.map((m) => (
                                    <option key={m.id} value={m.id}>{m.member_code} · {m.full_name}</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Trainer / Coach')}>
                            <Input value={form.data.trainer_name} onChange={(e) => form.setData('trainer_name', e.target.value)} placeholder="Coach Chamara" />
                        </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field label={t('Day of Week')}>
                            <Select value={form.data.day_of_week} onChange={(e) => form.setData('day_of_week', e.target.value)}>
                                {days.map((d) => (
                                    <option key={d} value={d}>{d}</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={t('Start Time')}>
                            <Input type="time" value={form.data.start_time} onChange={(e) => form.setData('start_time', e.target.value)} />
                        </Field>
                        <Field label={t('End Time')}>
                            <Input type="time" value={form.data.end_time} onChange={(e) => form.setData('end_time', e.target.value)} />
                        </Field>
                    </div>

                    <Field label={t('Exercises / Routine (one per line)')}>
                        <textarea
                            rows={4}
                            value={form.data.exercises_text}
                            onChange={(e) => form.setData('exercises_text', e.target.value)}
                            placeholder={"Bench Press — 4 × 10\nIncline Dumbbell Press — 3 × 12\nTricep Rope Pushdown — 3 × 15"}
                            className="w-full rounded-xl border border-line bg-surface p-3 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                        />
                    </Field>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setModalOpen(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{t('Save Schedule')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
