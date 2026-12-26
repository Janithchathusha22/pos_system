import { Head, useForm } from '@inertiajs/react';
import { useEffect, useMemo } from 'react';
import DesignPreview from '../../Components/DesignPreview';
import { textareaClass } from '../../Components/SmsPanels';
import { Button, Card, Checkbox, Field, Input, PageHeader, Select } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { DEFAULT_DESIGN } from '../../lib/invoiceDesign';

const CHOICES = {
    header: ['Header layout', { split: 'Logo left, title right', logo_right: 'Title left, logo right', centered: 'Centered', band: 'Colour band', compact: 'Title only (for full artwork)' }],
    font: ['Font', { sans: 'Modern', serif: 'Classic serif', mono: 'Typewriter' }],
    logo_size: ['Logo size', { sm: 'Small', md: 'Medium', lg: 'Large' }],
    title_size: ['Title size', { sm: 'Small', md: 'Medium', lg: 'Large' }],
    table: ['Item table', { filled: 'Colour heading', lines: 'Simple lines', striped: 'Striped rows', grid: 'Full grid' }],
    info: ['Customer box', { tint: 'Tinted', border: 'Border only', plain: 'No box' }],
    totals: ['Total row', { filled: 'Colour block', plain: 'Plain' }],
    corners: ['Corners', { round: 'Round', square: 'Square' }],
};

export default function InvoiceDesignEditor({ design, options = {}, shops = [], studioUsers = [] }) {
    const { t } = useT();
    const form = useForm({
        name: design?.name ?? '',
        description: design?.description ?? '',
        price_lkr: design?.price_lkr ?? 0,
        is_published: design?.is_published ?? false,
        is_private: design?.is_private ?? false,
        assigned_to: design?.assigned_to ?? '',
        background: null,
        remove_background: false,
        config: { ...DEFAULT_DESIGN, ...design?.config },
    });
    const { data, setData, errors } = form;
    const { config } = data;
    const setConfig = (patch) => setData('config', { ...config, ...patch });

    const localArtwork = useMemo(() => (data.background ? URL.createObjectURL(data.background) : null), [data.background]);
    useEffect(() => () => localArtwork && URL.revokeObjectURL(localArtwork), [localArtwork]);
    const artwork = localArtwork ?? (data.remove_background ? null : design?.background_path);

    const submit = (event) => {
        event.preventDefault();
        form.post(design ? `/admin/invoice-designs/${design.id}` : '/admin/invoice-designs', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => setData((prev) => ({ ...prev, background: null, remove_background: false })),
        });
    };

    const color = (key, label) => (
        <Field label={label} error={errors[`config.${key}`]}>
            <input type="color" value={config[key]} onChange={(e) => setConfig({ [key]: e.target.value })} className="h-10 w-full cursor-pointer rounded-xl border border-line bg-white p-1" />
        </Field>
    );
    const space = (key, label, max) => (
        <Field label={`${label}: ${config[key]}`} error={errors[`config.${key}`]}>
            <input type="range" min={0} max={max} step={4} value={config[key]} onChange={(e) => setConfig({ [key]: Number(e.target.value) })} className="w-full accent-brand-600" />
        </Field>
    );

    return (
        <form onSubmit={submit}>
            <Head title={design ? design.name : t('New invoice design')} />
            <PageHeader
                title={design ? t('Edit invoice design') : t('New invoice design')}
                subtitle={t("The customer's own logo, name and details are filled in automatically.")}
                actions={
                    <>
                        <Button variant="secondary" href="/admin/invoice-designs">
                            {t('All designs')}
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {t('Save design')}
                        </Button>
                    </>
                }
            />
            <div className="grid items-start gap-5 lg:grid-cols-[1fr_460px]">
                <div className="space-y-5">
                    <Card title={t('Name and price')}>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label={t('Design name')} error={errors.name}>
                                <Input required maxLength={80} value={data.name} onChange={(e) => setData('name', e.target.value)} />
                            </Field>
                            <Field label={t('Price (LKR)')} error={errors.price_lkr} hint={data.is_private ? t('Private designs are free for that user') : t('0 = free')}>
                                <Input type="number" min={0} step="0.01" required disabled={data.is_private} value={data.is_private ? 0 : data.price_lkr} onChange={(e) => setData('price_lkr', e.target.value)} />
                            </Field>
                            <Field label={t('Short description')} error={errors.description} className="sm:col-span-2">
                                <textarea rows={2} maxLength={200} className={textareaClass} value={data.description} onChange={(e) => setData('description', e.target.value)} />
                            </Field>
                            <Field label={t('Who can see it')}>
                                <Select value={data.is_private ? 'one' : 'all'} onChange={(e) => setData('is_private', e.target.value === 'one')}>
                                    <option value="all">{t('Everyone (in the store)')}</option>
                                    <option value="one">{t('Only one user')}</option>
                                </Select>
                            </Field>
                            {data.is_private && (
                                <Field label={t('Give it to')} error={errors.assigned_to}>
                                    <Select required value={data.assigned_to} onChange={(e) => setData('assigned_to', e.target.value)}>
                                        <option value="">{t('Choose...')}</option>
                                        <optgroup label={t('Shops')}>
                                            {shops.map((shop) => (
                                                <option key={shop.id} value={`shop:${shop.id}`}>
                                                    {shop.name}
                                                </option>
                                            ))}
                                        </optgroup>
                                        <optgroup label={t('Invoice Studio users')}>
                                            {studioUsers.map((user) => (
                                                <option key={user.id} value={`user:${user.id}`}>
                                                    {user.name} ({user.email})
                                                </option>
                                            ))}
                                        </optgroup>
                                    </Select>
                                </Field>
                            )}
                            <div className="sm:col-span-2">
                                <Checkbox label={t('Published (users can see it)')} checked={data.is_published} onChange={(e) => setData('is_published', e.target.checked)} />
                            </div>
                        </div>
                    </Card>

                    <Card title={t('Page artwork (optional)')}>
                        <Field
                            label={t('Full A4 picture behind the invoice')}
                            error={errors.background}
                            hint={t('PNG, JPG or WEBP, up to 5 MB. Best size: 1240 × 1754. Use the spacing below to keep text off the artwork.')}
                        >
                            <input
                                key={design?.background_path ?? 'new'}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="w-full text-sm"
                                onChange={(e) => setData((prev) => ({ ...prev, background: e.target.files?.[0] ?? null, remove_background: false }))}
                            />
                        </Field>
                        {artwork && (
                            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setData((prev) => ({ ...prev, background: null, remove_background: true }))}>
                                {t('Remove artwork')}
                            </Button>
                        )}
                        <div className="mt-4 grid gap-4 sm:grid-cols-3">
                            {space('pad_top', t('Space at top'), 400)}
                            {space('pad_bottom', t('Space at bottom'), 400)}
                            {space('pad_side', t('Space at sides'), 120)}
                        </div>
                    </Card>

                    <Card title={t('Colours and layout')}>
                        <div className="grid gap-4 sm:grid-cols-3">
                            {color('primary', t('Main colour'))}
                            {color('text', t('Text colour'))}
                            {color('paper', t('Page colour'))}
                            {Object.entries(CHOICES).map(([key, [label, names]]) => (
                                <Field key={key} label={t(label)} error={errors[`config.${key}`]}>
                                    <Select value={config[key]} onChange={(e) => setConfig({ [key]: e.target.value })}>
                                        {(options[key] ?? []).map((value) => (
                                            <option key={value} value={value}>
                                                {t(names[value] ?? value)}
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                            ))}
                        </div>
                        <div className="mt-4 flex flex-col gap-2">
                            <Checkbox label={t('Customer may change the main colour')} checked={config.allow_color} onChange={(e) => setConfig({ allow_color: e.target.checked })} />
                            <Checkbox label={t("Show the customer's logo faintly behind the invoice")} checked={config.logo_watermark} onChange={(e) => setConfig({ logo_watermark: e.target.checked })} />
                            <Checkbox label={t('Colour band behind the footer text')} checked={config.footer_band} onChange={(e) => setConfig({ footer_band: e.target.checked })} />
                        </div>
                    </Card>
                </div>

                <div className="lg:sticky lg:top-20">
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">{t('Live preview')}</div>
                    <DesignPreview width={460} design={{ ...config, background_path: artwork }} />
                </div>
            </div>
        </form>
    );
}
