import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Pagination, Select, Table, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { num } from '../../lib/util';

export default function AuditLog({ filters, actions = {}, staff = [], stats, logs }) {
    const { t } = useT();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [action, setAction] = useState(filters.action);
    const [userId, setUserId] = useState(filters.user_id);
    const [severity, setSeverity] = useState(filters.severity);

    const apply = (e) => {
        e.preventDefault();
        router.get('/settings/audit-log', { from, to, action, user_id: userId, severity }, { preserveState: true, replace: true });
    };

    const exportUrl = `/settings/audit-log?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&action=${encodeURIComponent(action)}&user_id=${encodeURIComponent(userId)}&severity=${encodeURIComponent(severity)}&export=csv`;

    const toneFor = (sev) => (sev === 'danger' ? 'danger' : sev === 'warn' ? 'warn' : 'brand');

    return (
        <>
            <Head title={t('Owner Audit Trail')} />
            <TechHero
                eyebrow={t('Anti-Theft & Accountability')}
                accent="amber"
                title={t('Staff Activity & Owner Audit Trail')}
                subtitle={t('Every price edit, stock adjustment, discount, invoice void, sales return, and backup download is permanently logged with staff user & timestamp.')}
                stats={[
                    { label: t('Total Events'), value: num(stats?.total ?? 0, 0) },
                    { label: t('High-Risk (Voids / Deletes)'), value: num(stats?.danger ?? 0, 0), tone: 'text-rose-300' },
                    { label: t('Warnings (Discounts / Adj.)'), value: num(stats?.warn ?? 0, 0), tone: 'text-amber-300' },
                    { label: t('Price Changes'), value: num(stats?.price_changes ?? 0, 0), tone: 'text-sky-300' },
                ]}
            >
                <a
                    href={exportUrl}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                    ⬇ {t('Export Excel (CSV)')}
                </a>
                <Button variant="accent" href="/settings/shop">
                    {t('Shop Settings & Backup')}
                </Button>
            </TechHero>

            <form onSubmit={apply} className="mb-4 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
                <Field label={t('From')}>
                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </Field>
                <Field label={t('To')}>
                    <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </Field>
                <Field label={t('Event Type')}>
                    <Select value={action} onChange={(e) => setAction(e.target.value)} className="w-52">
                        <option value="all">{t('All Events')}</option>
                        {Object.entries(actions).map(([key, label]) => (
                            <option key={key} value={key}>
                                {t(label)}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label={t('Staff Member')}>
                    <Select value={userId} onChange={(e) => setUserId(e.target.value)} className="w-44">
                        <option value="all">{t('All Staff')}</option>
                        {staff.map((u) => (
                            <option key={u.id} value={u.id}>
                                {u.name}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label={t('Severity')}>
                    <Select value={severity} onChange={(e) => setSeverity(e.target.value)} className="w-32">
                        <option value="all">{t('All')}</option>
                        <option value="danger">{t('High Risk')}</option>
                        <option value="warn">{t('Warning')}</option>
                        <option value="info">{t('Info')}</option>
                    </Select>
                </Field>
                <Button type="submit">{t('Apply')}</Button>
            </form>

            <Card padded={false}>
                <Table
                    head={[t('Timestamp'), t('Staff Member'), t('Event'), t('Summary & Details'), t('IP')]}
                    empty={(logs?.data?.length ?? 0) === 0 && <Empty>{t('No audit events recorded for this filter.')}</Empty>}
                >
                    {(logs?.data ?? []).map((log) => (
                        <tr key={log.id} className={log.severity === 'danger' ? 'bg-danger-50/35 hover:bg-danger-50/60' : 'hover:bg-paper/60'}>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-soft">
                                {log.created_at ? new Date(log.created_at).toLocaleString('en-GB') : '—'}
                            </td>
                            <td className="px-4 py-3 text-xs">
                                <div className="font-bold text-ink">{log.user?.name || 'System'}</div>
                                {log.branch?.name && <div className="text-[11px] text-ink-soft">{log.branch.name}</div>}
                            </td>
                            <td className="px-4 py-3">
                                <Badge tone={toneFor(log.severity)}>{t(actions[log.action] ?? log.action)}</Badge>
                            </td>
                            <td className="px-4 py-3 text-xs">
                                <div className="font-semibold text-ink">{log.summary}</div>
                                {log.meta && Object.keys(log.meta).length > 0 && (
                                    <div className="mt-1 flex flex-wrap gap-1">
                                        {Object.entries(log.meta).map(([k, v]) => (
                                            <span key={k} className="rounded bg-paper px-1.5 py-0.5 font-mono text-[10px] text-ink-soft ring-1 ring-line">
                                                {k}: {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-ink-soft">{log.ip_address || '—'}</td>
                        </tr>
                    ))}
                </Table>
                <div className="px-4 pb-3">
                    <Pagination links={logs?.links} />
                </div>
            </Card>
        </>
    );
}
