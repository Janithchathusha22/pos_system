import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, Field, Input, Modal, Pagination, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';

const RMA_STAGES = {
    received: { label: 'Received', tone: 'info' },
    sent_to_supplier: { label: 'At Supplier', tone: 'violet' },
    repaired: { label: 'Repaired', tone: 'brand' },
    replaced: { label: 'Replaced', tone: 'brand' },
    rejected: { label: 'Rejected', tone: 'danger' },
    closed: { label: 'Closed', tone: 'neutral' },
};

export default function Warranties({ lookup = '', lookupResults = [], claims, statusFilter = 'all', suppliers = [], products = [] }) {
    const { t } = useT();
    usePage();
    const [term, setTerm] = useState(lookup);
    const [claimOpen, setClaimOpen] = useState(false);
    const [updating, setUpdating] = useState(null);

    const claimForm = useForm({
        serial_number_id: '',
        product_id: '',
        sale_id: '',
        customer_id: '',
        supplier_id: '',
        serial_number: '',
        customer_name: '',
        customer_phone: '',
        fault_description: '',
        purchased_at: '',
        warranty_expires_at: '',
    });

    const updateForm = useForm({ status: '', supplier_id: '', resolution_notes: '', replacement_serial: '' });

    const openClaimFrom = (r) => {
        claimForm.setData({
            serial_number_id: r?.id ?? '',
            product_id: r?.product_id ?? '',
            sale_id: r?.sale_id ?? '',
            customer_id: r?.customer_id ?? '',
            supplier_id: '',
            serial_number: r?.serial ?? '',
            customer_name: r?.customer_name ?? '',
            customer_phone: r?.customer_phone ?? '',
            fault_description: '',
            purchased_at: r?.purchased_at ?? '',
            warranty_expires_at: r?.expires_at ?? '',
        });
        setClaimOpen(true);
    };

    const search = (e) => {
        e.preventDefault();
        router.get('/computer/warranties', { lookup: term, status: statusFilter }, { preserveState: true, preserveScroll: true });
    };

    const list = claims?.data ?? [];

    return (
        <>
            <Head title={t('Warranty & RMA')} />

            {/* Hero verifier */}
            <section className="fade-up relative mb-6 overflow-hidden rounded-3xl bg-slate-950 px-6 py-8 text-white shadow-[0_24px_60px_-24px_rgba(2,6,23,0.75)] sm:px-10">
                <div className="tech-grid pointer-events-none absolute inset-0 opacity-50" />
                <div className="pointer-events-none absolute -top-20 left-1/2 size-96 -translate-x-1/2 rounded-full bg-gradient-to-b from-sky-400/30 to-transparent blur-3xl" />
                <div className="relative mx-auto max-w-2xl text-center">
                    <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
                        <span className="pulse-dot size-1.5 rounded-full bg-sky-400" />
                        {t('Instant S/N Verifier')}
                    </div>
                    <h1 className="mt-3 text-3xl font-extrabold tracking-tight">{t('Is this device still under warranty?')}</h1>
                    <p className="mt-2 text-sm text-slate-300">{t('Scan a serial number, or type an invoice number or customer phone.')}</p>
                    <form onSubmit={search} className="mt-5 flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 p-1.5 backdrop-blur focus-within:border-sky-400/60">
                        <span className="pl-3 text-lg text-slate-400">⌕</span>
                        <input
                            autoFocus
                            value={term}
                            onChange={(e) => setTerm(e.target.value)}
                            placeholder="S/N · INV-… · 077…"
                            className="h-11 flex-1 bg-transparent font-mono text-base text-white outline-none placeholder:text-slate-500"
                        />
                        <button type="submit" className="h-11 rounded-xl bg-gradient-to-b from-sky-400 to-sky-600 px-6 text-sm font-bold text-white shadow-lg shadow-sky-900/40 transition hover:brightness-110 active:scale-95">
                            {t('Verify')}
                        </button>
                    </form>
                </div>
            </section>

            {/* Lookup results */}
            {lookup && (
                <div className="mb-6">
                    {lookupResults.length === 0 ? (
                        <Card>
                            <Empty>{t('No sold serial number matched “:term”.', { term: lookup })}</Empty>
                        </Card>
                    ) : (
                        <div className="stagger grid gap-4 md:grid-cols-2">
                            {lookupResults.map((r) => {
                                const active = r.warranty_state === 'active';
                                const expired = r.warranty_state === 'expired';
                                const pct = r.warranty_months > 0 && r.days_remaining !== null ? Math.max(0, Math.min(100, (r.days_remaining / (r.warranty_months * 30.4)) * 100)) : 0;
                                const theme = active
                                    ? 'from-emerald-500 to-teal-600'
                                    : expired
                                      ? 'from-rose-500 to-red-700'
                                      : r.warranty_state === 'in_stock'
                                        ? 'from-slate-500 to-slate-700'
                                        : 'from-amber-500 to-orange-600';
                                return (
                                    <div key={r.id} className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_12px_32px_-16px_rgba(16,24,40,0.3)]">
                                        <div className={`relative bg-gradient-to-br ${theme} px-5 py-4 text-white`}>
                                            <div className="tech-grid pointer-events-none absolute inset-0 opacity-30" />
                                            <div className="relative flex items-start justify-between gap-3">
                                                <div>
                                                    <div className="text-[11px] font-bold uppercase tracking-[0.15em] opacity-80">
                                                        {active ? t('Active Warranty') : expired ? t('Warranty Expired') : r.warranty_state === 'in_stock' ? t('Unsold · In Stock') : t('No Warranty')}
                                                    </div>
                                                    <div className="mt-1 text-lg font-extrabold leading-tight">{r.product_name}</div>
                                                    <div className="mt-1 inline-block rounded-lg bg-black/20 px-2 py-0.5 font-mono text-xs font-bold">S/N {r.serial}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-4xl leading-none font-black">{active ? r.days_remaining : expired ? '✕' : '—'}</div>
                                                    {active && <div className="text-[10px] font-bold uppercase opacity-80">{t('days left')}</div>}
                                                </div>
                                            </div>
                                            {r.warranty_months > 0 && r.status === 'sold' && (
                                                <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-black/25">
                                                    <div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
                                                </div>
                                            )}
                                        </div>
                                        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 px-5 py-4 text-xs">
                                            <Info k={t('Invoice')} v={r.invoice_no} mono />
                                            <Info k={t('Customer')} v={`${r.customer_name}${r.customer_phone ? ` · ${r.customer_phone}` : ''}`} />
                                            <Info k={t('Purchased')} v={r.purchased_at} />
                                            <Info k={t('Expires')} v={r.expires_at ? `${r.expires_at} (${r.warranty_months}M)` : '—'} />
                                        </dl>
                                        <div className="flex gap-2 border-t border-line px-5 py-3">
                                            {r.sale_id && (
                                                <Button size="sm" variant="secondary" href={`/pos/sales/${r.sale_id}`}>
                                                    {t('Open Invoice')}
                                                </Button>
                                            )}
                                            {r.status === 'sold' && (
                                                <Button size="sm" variant={active ? 'primary' : 'secondary'} className="ml-auto" onClick={() => openClaimFrom(r)}>
                                                    + {t('Open RMA Claim')}
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* RMA register */}
            <Card
                title={t('RMA Claims Register')}
                padded={false}
                actions={
                    <>
                        <Select
                            value={statusFilter}
                            onChange={(e) => router.get('/computer/warranties', { lookup, status: e.target.value }, { preserveState: true })}
                            className="h-8 w-40 text-xs"
                        >
                            <option value="all">{t('All statuses')}</option>
                            {Object.entries(RMA_STAGES).map(([k, s]) => (
                                <option key={k} value={k}>
                                    {t(s.label)}
                                </option>
                            ))}
                        </Select>
                        <Button size="sm" onClick={() => openClaimFrom(null)}>
                            + {t('Manual Claim')}
                        </Button>
                    </>
                }
            >
                {list.length === 0 ? (
                    <Empty>{t('No warranty claims yet.')}</Empty>
                ) : (
                    <Table head={[t('Claim'), t('Item & S/N'), t('Customer'), t('Supplier'), t('Status'), { label: '', right: true }]}>
                        {list.map((c) => (
                            <tr key={c.id} className="transition hover:bg-paper/60">
                                <td className="px-4 py-3">
                                    <div className="font-mono text-xs font-bold">{c.claim_no}</div>
                                    <div className="text-[11px] text-ink-soft">{c.created_at?.slice(0, 10)}</div>
                                </td>
                                <td className="px-4 py-3">
                                    <div className="font-semibold">{c.product?.name?.en ?? (typeof c.product?.name === 'string' ? c.product.name : '—')}</div>
                                    <div className="font-mono text-[11px] text-ink-soft">
                                        S/N {c.serial_number}
                                        {c.replacement_serial && <span className="ml-1 font-bold text-brand-700">→ {c.replacement_serial}</span>}
                                    </div>
                                    <div className="mt-0.5 line-clamp-1 text-[11px] text-ink-soft">{c.fault_description}</div>
                                </td>
                                <td className="px-4 py-3 text-xs">
                                    <div className="font-semibold">{c.customer_name}</div>
                                    <div className="text-ink-soft">{c.customer_phone}</div>
                                </td>
                                <td className="px-4 py-3 text-xs text-ink-soft">{c.supplier?.name ?? '—'}</td>
                                <td className="px-4 py-3">
                                    <Badge tone={RMA_STAGES[c.status]?.tone}>{t(RMA_STAGES[c.status]?.label ?? c.status)}</Badge>
                                </td>
                                <td className="px-4 py-3 text-right">
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => {
                                            setUpdating(c);
                                            updateForm.setData({ status: c.status, supplier_id: c.supplier_id ?? '', resolution_notes: c.resolution_notes ?? '', replacement_serial: c.replacement_serial ?? '' });
                                        }}
                                    >
                                        {t('Update')}
                                    </Button>
                                </td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Card>
            <Pagination links={claims?.links} />

            {/* New claim */}
            <Modal open={claimOpen} wide title={t('Open RMA Warranty Claim')} onClose={() => setClaimOpen(false)}>
                <form
                    className="grid gap-3 sm:grid-cols-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        claimForm.post('/computer/warranties', { preserveScroll: true, onSuccess: () => setClaimOpen(false) });
                    }}
                >
                    <Field label={t('Serial Number')} error={claimForm.errors.serial_number}>
                        <Input className="font-mono" value={claimForm.data.serial_number} onChange={(e) => claimForm.setData('serial_number', e.target.value)} />
                    </Field>
                    <Field label={t('Product')}>
                        <Select value={claimForm.data.product_id} onChange={(e) => claimForm.setData('product_id', e.target.value)}>
                            <option value="">—</option>
                            {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Customer name')} error={claimForm.errors.customer_name}>
                        <Input value={claimForm.data.customer_name} onChange={(e) => claimForm.setData('customer_name', e.target.value)} />
                    </Field>
                    <Field label={t('Phone')}>
                        <Input value={claimForm.data.customer_phone} onChange={(e) => claimForm.setData('customer_phone', e.target.value)} />
                    </Field>
                    <Field label={t('Send to supplier / distributor')}>
                        <Select value={claimForm.data.supplier_id} onChange={(e) => claimForm.setData('supplier_id', e.target.value)}>
                            <option value="">—</option>
                            {suppliers.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Warranty expires')}>
                        <Input type="date" value={claimForm.data.warranty_expires_at} onChange={(e) => claimForm.setData('warranty_expires_at', e.target.value)} />
                    </Field>
                    <Field label={t('Fault description')} error={claimForm.errors.fault_description} className="sm:col-span-2">
                        <textarea
                            rows={3}
                            value={claimForm.data.fault_description}
                            onChange={(e) => claimForm.setData('fault_description', e.target.value)}
                            className="w-full rounded-xl border border-line px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                            placeholder="Artifacts under load, no POST, dead pixels…"
                        />
                    </Field>
                    <Button type="submit" size="lg" className="sm:col-span-2" disabled={claimForm.processing}>
                        {t('Register RMA Claim')}
                    </Button>
                </form>
            </Modal>

            {/* Update claim */}
            <Modal open={Boolean(updating)} title={updating ? `${updating.claim_no}` : ''} onClose={() => setUpdating(null)}>
                {updating && (
                    <form
                        className="space-y-3"
                        onSubmit={(e) => {
                            e.preventDefault();
                            updateForm.put(`/computer/warranties/${updating.id}`, { preserveScroll: true, onSuccess: () => setUpdating(null) });
                        }}
                    >
                        <div className="grid grid-cols-3 gap-1.5">
                            {Object.entries(RMA_STAGES).map(([k, s]) => (
                                <button
                                    key={k}
                                    type="button"
                                    onClick={() => updateForm.setData('status', k)}
                                    className={`rounded-xl px-2 py-2 text-xs font-semibold ring-1 ring-inset transition ${
                                        updateForm.data.status === k ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-ink-soft ring-line'
                                    }`}
                                >
                                    {t(s.label)}
                                </button>
                            ))}
                        </div>
                        <Field label={t('Supplier')}>
                            <Select value={updateForm.data.supplier_id} onChange={(e) => updateForm.setData('supplier_id', e.target.value)}>
                                <option value="">—</option>
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        {updateForm.data.status === 'replaced' && (
                            <Field label={t('Replacement serial number')}>
                                <Input className="font-mono" value={updateForm.data.replacement_serial} onChange={(e) => updateForm.setData('replacement_serial', e.target.value)} />
                            </Field>
                        )}
                        <Field label={t('Resolution notes')}>
                            <Input value={updateForm.data.resolution_notes} onChange={(e) => updateForm.setData('resolution_notes', e.target.value)} />
                        </Field>
                        <Button type="submit" className="w-full" disabled={updateForm.processing}>
                            {t('Save')}
                        </Button>
                    </form>
                )}
            </Modal>
        </>
    );
}

function Info({ k, v, mono }) {
    return (
        <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">{k}</dt>
            <dd className={`mt-0.5 font-semibold text-ink ${mono ? 'font-mono' : ''}`}>{v || '—'}</dd>
        </div>
    );
}
