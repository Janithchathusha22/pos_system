import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Button, Field, Input, Modal, PageHeader } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { num } from '../../lib/util';

export default function Tables({ tables }) {
    const { t } = useT();
    const { auth } = usePage().props;
    const [adding, setAdding] = useState(false);
    const form = useForm({ name: '', zone: '', seats: 4 });
    const zones = [...new Set(tables.map((table) => table.zone))];

    const orderTotal = (table) => (table.open_order?.items ?? []).reduce((sum, item) => sum + Number(item.price) * Number(item.quantity) - Number(item.discount || 0), 0);

    return (
        <>
            <Head title={t('Tables')} />
            <PageHeader
                title={t('Tables')}
                subtitle={t(':busy of :total occupied', { busy: tables.filter((tb) => tb.status !== 'available').length, total: tables.length })}
                actions={auth.user.is_manager && <Button onClick={() => setAdding(true)}>+ {t('Add table')}</Button>}
            />

            {tables.length === 0 && <p className="text-sm text-ink-soft">{t('No tables yet.')}</p>}

            {zones.map((zone) => (
                <section key={zone} className="mb-6">
                    <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">{zone}</h2>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                        {tables
                            .filter((table) => table.zone === zone)
                            .map((table) => {
                                const occupied = table.status !== 'available';
                                return (
                                    <button
                                        type="button"
                                        key={table.id}
                                        onClick={() => router.visit(`/pos?table=${table.id}`)}
                                        className={`flex aspect-square flex-col items-center justify-center rounded-2xl border-2 p-3 transition hover:shadow-md ${
                                            occupied ? 'border-saffron-500 bg-saffron-100' : 'border-line bg-surface hover:border-brand-500'
                                        }`}
                                    >
                                        <span className="text-2xl font-bold">{table.name}</span>
                                        <span className="text-xs text-ink-soft">
                                            {table.seats} {t('seats')}
                                        </span>
                                        <span className={`mt-2 text-xs font-semibold ${occupied ? 'text-saffron-700' : 'text-brand-700'}`}>
                                            {occupied ? `${t('Occupied')} · ${num(orderTotal(table))}` : t('Available')}
                                        </span>
                                    </button>
                                );
                            })}
                    </div>
                </section>
            ))}

            <Modal open={adding} title={t('Add table')} onClose={() => setAdding(false)}>
                <form
                    className="space-y-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post('/ops/tables', { onSuccess: () => (setAdding(false), form.reset()) });
                    }}
                >
                    <Field label={t('Table name')} error={form.errors.name}>
                        <Input autoFocus value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} placeholder="T7" />
                    </Field>
                    <Field label={t('Zone')}>
                        <Input value={form.data.zone} onChange={(e) => form.setData('zone', e.target.value)} placeholder="Indoor" />
                    </Field>
                    <Field label={t('Seats')}>
                        <Input type="number" min="1" value={form.data.seats} onChange={(e) => form.setData('seats', e.target.value)} />
                    </Field>
                    <Button type="submit" className="w-full" disabled={form.processing}>
                        {t('Save')}
                    </Button>
                </form>
            </Modal>
        </>
    );
}
