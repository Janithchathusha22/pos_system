import { Head, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, TechHero } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { api } from '../../lib/util';

export default function IotDevices({ devices = [], attendances = [], webhookUrl = '', deviceTypes = [] }) {
    const { t } = useT();
    const [deviceModal, setDeviceModal] = useState(false);
    const [simId, setSimId] = useState('FP-101');
    const [simMethod, setSimMethod] = useState('fingerprint');
    const [simDeviceId, setSimDeviceId] = useState(devices[0]?.id ? String(devices[0].id) : '');
    const [simBusy, setSimBusy] = useState(false);
    const [simResult, setSimResult] = useState(null);
    const [copiedId, setCopiedId] = useState(null);

    const form = useForm({
        name: '',
        device_type: 'fingerprint',
        device_uid: '',
        ip_address: '',
    });

    const submitDevice = (e) => {
        e.preventDefault();
        form.post('/gym/iot/devices', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setDeviceModal(false);
            },
        });
    };

    const runSimulator = async (e) => {
        e.preventDefault();
        if (!simId.trim() || simBusy) return;
        setSimBusy(true);
        setSimResult(null);
        try {
            const data = await api('/gym/iot/simulate', {
                method: 'POST',
                body: {
                    identifier: simId.trim(),
                    auth_method: simMethod,
                    device_id: simDeviceId ? Number(simDeviceId) : null,
                },
            });
            setSimResult({ ok: true, ...data });
            router.reload({ only: ['attendances', 'devices'] });
        } catch (err) {
            setSimResult({
                ok: false,
                granted: false,
                door_relay: 'LOCKED',
                reason: err?.data?.reason || err?.data?.message || 'Access Denied',
                member: err?.data?.member || null,
            });
            router.reload({ only: ['attendances', 'devices'] });
        } finally {
            setSimBusy(false);
        }
    };

    const grantedCount = attendances.filter((a) => a.access_granted).length;
    const deniedCount = attendances.filter((a) => !a.access_granted).length;

    return (
        <>
            <Head title={t('IoT Fingerprint & Door Access')} />

            <TechHero
                eyebrow={t('BIOMETRIC & IOT ACCESS CONTROL')}
                title={t('IoT Fingerprint, RFID & Turnstile Integration')}
                subtitle={t('Connect ZKTeco, eSSL, Hikvision, or ESP32 fingerprint readers via real-time webhook API. Expired members are automatically blocked at the door.')}
                accent="emerald"
                stats={[
                    { label: t('Connected Devices'), value: devices.length },
                    { label: t('Granted Check-ins'), value: grantedCount, tone: 'text-emerald-300' },
                    { label: t('Blocked (Expired)'), value: deniedCount, tone: 'text-rose-400' },
                    { label: t('Webhook API'), value: 'POST /api/iot/gym/checkin', tone: 'text-sky-300 text-xs' },
                ]}
            >
                <Button variant="accent" onClick={() => setDeviceModal(true)}>
                    + {t('Register IoT Device')}
                </Button>
            </TechHero>

            <div className="mb-6 grid gap-5 lg:grid-cols-12">
                {/* Live Fingerprint / RFID Check-in Simulator */}
                <Card title={`👆 ${t('Live Fingerprint / RFID Door Simulator')}`} className="lg:col-span-5">
                    <form onSubmit={runSimulator} className="space-y-3">
                        <p className="text-xs text-ink-soft">
                            {t('Test member door access immediately using Fingerprint ID (e.g. FP-101), RFID UID, or Member Code (GYM-00001).')}
                        </p>
                        <Field label={t('Fingerprint Slot / RFID UID / Member Code')}>
                            <Input value={simId} onChange={(e) => setSimId(e.target.value)} placeholder="FP-101 or GYM-00001" required />
                        </Field>
                        <div className="grid grid-cols-2 gap-2">
                            <Field label={t('Auth Method')}>
                                <Select value={simMethod} onChange={(e) => setSimMethod(e.target.value)}>
                                    <option value="fingerprint">👆 Fingerprint</option>
                                    <option value="rfid">💳 RFID Card</option>
                                    <option value="face_id">🙂 Face ID</option>
                                    <option value="qr">📱 QR Scan</option>
                                </Select>
                            </Field>
                            <Field label={t('Device')}>
                                <Select value={simDeviceId} onChange={(e) => setSimDeviceId(e.target.value)}>
                                    <option value="">Front Desk Kiosk</option>
                                    {devices.map((d) => (
                                        <option key={d.id} value={d.id}>{d.name}</option>
                                    ))}
                                </Select>
                            </Field>
                        </div>
                        <Button type="submit" variant="primary" className="w-full" disabled={simBusy}>
                            {simBusy ? t('Scanning…') : `⚡ ${t('Simulate Fingerprint / Door Punch')}`}
                        </Button>
                    </form>

                    {simResult && (
                        <div
                            className={`mt-4 rounded-2xl border p-4 text-sm ${
                                simResult.granted
                                    ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800'
                                    : 'border-danger-600/40 bg-danger-50 text-danger-600'
                            }`}
                        >
                            <div className="flex items-center justify-between font-extrabold">
                                <span>{simResult.granted ? '✅ ACCESS GRANTED' : '⛔ ACCESS DENIED'}</span>
                                <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px]">
                                    RELAY: {simResult.door_relay}
                                </span>
                            </div>
                            {simResult.member && (
                                <div className="mt-1.5 text-xs">
                                    <b>{simResult.member.full_name}</b> ({simResult.member.member_code}) · {simResult.member.plan_name} · Exp: {simResult.member.membership_expiry}
                                </div>
                            )}
                            {simResult.reason && <div className="mt-1 text-xs font-semibold">{simResult.reason}</div>}
                        </div>
                    )}
                </Card>

                {/* Registered IoT Devices & Webhook Credentials */}
                <Card title={`🔌 ${t('Registered Biometric & IoT Devices')}`} className="lg:col-span-7">
                    {devices.length === 0 ? (
                        <Empty>{t('No IoT fingerprint/RFID devices registered yet. Add a device to get your hardware API token.')}</Empty>
                    ) : (
                        <div className="space-y-3">
                            {devices.map((d) => (
                                <div key={d.id} className="rounded-2xl border border-line bg-paper/50 p-3.5">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-ink">{d.name}</span>
                                                <Badge tone="brand">{d.device_type}</Badge>
                                                <Badge tone={d.status === 'online' ? 'brand' : 'neutral'}>{d.status}</Badge>
                                            </div>
                                            <div className="mt-0.5 font-mono text-[11px] text-ink-soft">
                                                UID: {d.device_uid} {d.ip_address ? `· IP: ${d.ip_address}` : ''}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                onClick={() => {
                                                    navigator.clipboard?.writeText(d.api_token);
                                                    setCopiedId(d.id);
                                                    setTimeout(() => setCopiedId(null), 2000);
                                                }}
                                            >
                                                {copiedId === d.id ? '✓ Copied Token' : 'Copy API Token'}
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => router.delete(`/gym/iot/devices/${d.id}`, { preserveScroll: true })}
                                            >
                                                ✕
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="mt-2 rounded-xl bg-slate-950 p-2.5 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                                        <div>POST {webhookUrl}</div>
                                        <div className="text-slate-400">Header: X-Device-Token: {d.api_token.slice(0, 22)}...</div>
                                        <div className="text-amber-300">{`{"biometric_template_id": "FP-101", "auth_method": "${d.device_type}"}`}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </Card>
            </div>

            {/* Live Attendance & Access Log */}
            <Card title={`📋 ${t('Recent Fingerprint & IoT Check-in Logs')}`} padded={false}>
                {attendances.length === 0 ? (
                    <div className="p-6">
                        <Empty>{t('No check-in punches recorded yet. Test using the Fingerprint Simulator above.')}</Empty>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-line bg-paper/70 text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                                <tr>
                                    <th className="px-4 py-3">{t('Time')}</th>
                                    <th className="px-4 py-3">{t('Member')}</th>
                                    <th className="px-4 py-3">{t('Method / Device')}</th>
                                    <th className="px-4 py-3">{t('Door Status')}</th>
                                    <th className="px-4 py-3">{t('Note')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {attendances.map((a) => (
                                    <tr key={a.id} className="hover:bg-paper/40">
                                        <td className="tabular px-4 py-2.5 text-xs text-ink-soft">
                                            {a.check_in_at ? new Date(a.check_in_at).toLocaleString() : '—'}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <span className="font-mono text-xs font-bold text-rose-700">{a.member_code}</span>{' '}
                                            <span className="font-semibold text-ink">{a.member_name}</span>
                                        </td>
                                        <td className="px-4 py-2.5 text-xs">
                                            <Badge tone="info">{a.auth_method}</Badge>{' '}
                                            <span className="text-ink-soft">{a.device_name}</span>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            {a.access_granted ? (
                                                <Badge tone="brand">✅ OPEN</Badge>
                                            ) : (
                                                <Badge tone="danger">⛔ DENIED</Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-xs text-ink-soft">{a.denial_reason || 'Active member'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <Modal open={deviceModal} onClose={() => setDeviceModal(false)} title={t('Register IoT Biometric Device')}>
                <form onSubmit={submitDevice} className="space-y-3">
                    <Field label={t('Device Name')} error={form.errors.name}>
                        <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} placeholder="Main Entrance ZKTeco K40" required />
                    </Field>
                    <Field label={t('Device Type')}>
                        <Select value={form.data.device_type} onChange={(e) => form.setData('device_type', e.target.value)}>
                            {deviceTypes.map((dt) => (
                                <option key={dt} value={dt}>{dt}</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Hardware UID / Serial')} error={form.errors.device_uid}>
                        <Input value={form.data.device_uid} onChange={(e) => form.setData('device_uid', e.target.value)} placeholder="ZK-DOOR-01" required />
                    </Field>
                    <Field label={t('Local IP Address (Optional)')}>
                        <Input value={form.data.ip_address} onChange={(e) => form.setData('ip_address', e.target.value)} placeholder="192.168.1.201" />
                    </Field>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setDeviceModal(false)}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{t('Register & Generate Token')}</Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
