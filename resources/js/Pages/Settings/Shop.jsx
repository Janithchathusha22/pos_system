import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Button, Card, Checkbox, Field, Input, PageHeader, Select, TrilingualInput } from '../../Components/ui';
import { useT } from '../../lib/i18n';

export default function ShopSettings({ settings, featureLabels, dbDriver = 'sqlite' }) {
    const { t } = useT();
    const { auth, locales } = usePage().props;
    const [seeding, setSeeding] = useState(false);
    const [copiedPortal, setCopiedPortal] = useState(false);
    const shopPortalUrl = typeof window !== 'undefined' ? `${window.location.origin}/shop/${settings.id}/login` : `/shop/${settings.id}/login`;
    const isOwner = Boolean(auth?.user?.is_owner || auth?.user?.roles?.includes?.('owner'));
    const form = useForm({
        name: settings.name,
        phone: settings.phone ?? '',
        vat_number: settings.vat_number ?? '',
        pharmacy_license_no: settings.pharmacy_license_no ?? '',
        default_locale: settings.default_locale,
        vat_rate: settings.vat_rate,
        sscl_rate: settings.sscl_rate,
        service_charge_rate: settings.service_charge_rate,
        prices_include_tax: settings.prices_include_tax,
        receipt_width: settings.receipt_width,
        receipt_header: settings.receipt_header ?? { en: '', si: '', ta: '' },
        receipt_footer: settings.receipt_footer ?? { en: '', si: '', ta: '' },
        features: settings.features ?? [],
    });
    const { data, setData, errors } = form;

    const toggleFeature = (feature) =>
        setData('features', data.features.includes(feature) ? data.features.filter((f) => f !== feature) : [...data.features, feature]);

    return (
        <>
            <Head title={t('Shop Settings')} />
            <PageHeader title={t('Shop Settings')} subtitle={`${t('Industry preset')}: ${t(settings.industry)}`} />
            <form
                className="space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.put('/settings/shop', { preserveScroll: true });
                }}
            >
                <fieldset disabled={!isOwner} className="space-y-4">
                    <Card title={t('Shop profile')}>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Field label={t('Shop name')} error={errors.name}>
                                <Input value={data.name} onChange={(e) => setData('name', e.target.value)} />
                            </Field>
                            <Field label={t('Phone')}>
                                <Input value={data.phone} onChange={(e) => setData('phone', e.target.value)} />
                            </Field>
                            <Field label={t('VAT registration no.')}>
                                <Input value={data.vat_number} onChange={(e) => setData('vat_number', e.target.value)} />
                            </Field>
                            {data.features.includes('pharmacy') && (
                                <Field label={t('NMRA / Pharmacy License No.')}>
                                    <Input placeholder="NMRA/PH/2026/00142" value={data.pharmacy_license_no} onChange={(e) => setData('pharmacy_license_no', e.target.value)} />
                                </Field>
                            )}
                            <Field label={t('Default language')}>
                                <Select value={data.default_locale} onChange={(e) => setData('default_locale', e.target.value)}>
                                    {Object.entries(locales).map(([code, label]) => (
                                        <option key={code} value={code}>
                                            {label}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                        </div>
                    </Card>

                    <Card title={t('Taxes & charges (LKR)')}>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Field label={`${t('VAT')} %`} error={errors.vat_rate}>
                                <Input type="number" step="any" value={data.vat_rate} onChange={(e) => setData('vat_rate', e.target.value)} />
                            </Field>
                            <Field label="SSCL %" error={errors.sscl_rate}>
                                <Input type="number" step="any" value={data.sscl_rate} onChange={(e) => setData('sscl_rate', e.target.value)} />
                            </Field>
                            <Field label={`${t('Service Charge')} %`} error={errors.service_charge_rate}>
                                <Input type="number" step="any" value={data.service_charge_rate} onChange={(e) => setData('service_charge_rate', e.target.value)} />
                            </Field>
                        </div>
                        <div className="mt-4">
                            <Checkbox label={t('Selling prices already include taxes')} checked={data.prices_include_tax} onChange={(e) => setData('prices_include_tax', e.target.checked)} />
                        </div>
                    </Card>

                    <Card title={t('Receipt')}>
                        <div className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-paper/50 p-3.5">
                            {settings.logo_path ? (
                                <img src={settings.logo_path} alt={settings.name} className="h-14 w-auto rounded-lg border border-line bg-white object-contain p-1" />
                            ) : (
                                <div className="grid h-14 w-14 place-items-center rounded-xl border border-dashed border-line bg-white text-xs text-ink-soft">
                                    Logo
                                </div>
                            )}
                            <div className="flex-1">
                                <div className="text-xs font-bold text-ink">{t('Thermal Receipt Shop Logo (PNG / JPG)')}</div>
                                <div className="text-[11px] text-ink-soft">{t('Printed in crisp grayscale at the top of every 80mm / 58mm bill.')}</div>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        disabled={!isOwner}
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            router.post('/settings/shop/logo', { logo: file }, { forceFormData: true, preserveScroll: true });
                                        }}
                                        className="text-xs text-ink-soft"
                                    />
                                    {settings.logo_path && isOwner && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => router.delete('/settings/shop/logo', { preserveScroll: true })}
                                        >
                                            {t('Remove Logo')}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        <Field label={t('Paper width')} className="mb-4 max-w-xs">
                            <Select value={data.receipt_width} onChange={(e) => setData('receipt_width', Number(e.target.value))}>
                                <option value={80}>80 mm</option>
                                <option value={58}>58 mm</option>
                            </Select>
                        </Field>
                        <div className="mb-1 text-xs font-semibold text-ink-soft">{t('Header')}</div>
                        <TrilingualInput value={data.receipt_header} onChange={(value) => setData('receipt_header', value)} errors={errors} errorKey="receipt_header" />
                        <div className="mb-1 mt-4 text-xs font-semibold text-ink-soft">{t('Footer')}</div>
                        <TrilingualInput value={data.receipt_footer} onChange={(value) => setData('receipt_footer', value)} errors={errors} errorKey="receipt_footer" />
                    </Card>

                    <Card title={t('Modules (feature flags)')}>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {Object.entries(featureLabels).map(([key, label]) => (
                                <Checkbox key={key} label={t(label)} checked={data.features.includes(key)} onChange={() => toggleFeature(key)} />
                            ))}
                        </div>
                    </Card>
                </fieldset>

                {isOwner ? (
                    <div className="flex justify-end">
                        <Button type="submit" size="lg" disabled={form.processing}>
                            {t('Save settings')}
                        </Button>
                    </div>
                ) : (
                    <p className="text-sm text-ink-soft">{t('Only the owner can change shop settings.')}</p>
                )}
            </form>

            {isOwner && (
                <Card title={t('Direct Shop Login Portal (Counter Deployment Link)')} className="mt-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="max-w-2xl text-sm text-ink-soft">
                            <p className="font-semibold text-ink">{t('Bookmark or Install This Shop URL on Client Counters')}</p>
                            <p className="mt-0.5 text-xs">
                                {t('Opening this link locks the login screen to this exact shop so cashiers never log into another shop by mistake.')}
                            </p>
                            <div className="mt-2 inline-flex max-w-full items-center gap-2 rounded-xl border border-line bg-paper px-3 py-1.5 font-mono text-xs font-semibold text-ink">
                                <span className="truncate">{shopPortalUrl}</span>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    navigator.clipboard?.writeText(shopPortalUrl);
                                    setCopiedPortal(true);
                                    setTimeout(() => setCopiedPortal(false), 2500);
                                }}
                            >
                                {copiedPortal ? `✓ ${t('Copied!')}` : t('Copy Link')}
                            </Button>
                            <a
                                href={`/shop/${settings.id}/login`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-brand-500 to-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
                            >
                                {t('Open Portal')} ↗
                            </a>
                        </div>
                    </div>
                </Card>
            )}

            {isOwner && (
                <Card title={t('Data Backup & Security (Owner Only)')} className="mt-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="max-w-xl text-sm text-ink-soft">
                            <p className="font-semibold text-ink">{t('1-Click Shop Database Backup')}</p>
                            <p className="mt-0.5 text-xs">
                                {t('Download a complete timestamped backup of your products, batches, serial numbers, sales, customers, expenses, repairs, and audit logs.')}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <a
                                href="/settings/backup?format=json"
                                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-brand-500 to-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
                            >
                                ⬇ {t('Download Shop Backup (JSON)')}
                            </a>
                            {dbDriver === 'sqlite' && (
                                <a
                                    href="/settings/backup?format=sqlite"
                                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                                >
                                    💾 {t('SQLite DB Snapshot')}
                                </a>
                            )}
                            <Button variant="secondary" href="/settings/audit-log">
                                🛡 {t('Owner Audit Trail')}
                            </Button>
                            <Button
                                variant="secondary"
                                disabled={seeding}
                                onClick={() => {
                                    setSeeding(true);
                                    router.post('/settings/sample-data', {}, { preserveScroll: true, onFinish: () => setSeeding(false) });
                                }}
                            >
                                ✨ {seeding ? t('Loading…') : t('Load Sample Demo Data')}
                            </Button>
                        </div>
                    </div>
                </Card>
            )}
        </>
    );
}
