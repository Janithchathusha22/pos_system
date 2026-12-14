import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Badge, Button, Card, Checkbox, Empty, Field, Input, PageHeader, Pagination, Select, Table } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { money, num } from '../../lib/util';

export default function Expenses({ filters, categories = [], hasOpenShift = false, summary, byCategory = [], expenses }) {
    const { t } = useT();
    const { tenant } = usePage().props;
    const currency = tenant?.currency ?? 'LKR';

    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [category, setCategory] = useState(filters.category ?? 'all');

    const form = useForm({
        expense_date: new Date().toISOString().slice(0, 10),
        category: categories[0] ?? 'Shop Rent',
        title: '',
        amount: '',
        payment_method: 'cash',
        reference: '',
        notes: '',
        deduct_from_shift: hasOpenShift,
    });

    const applyFilter = (e) => {
        e.preventDefault();
        router.get('/finance/expenses', { from, to, category }, { preserveState: true, replace: true });
    };

    const exportUrl = `/finance/expenses?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&category=${encodeURIComponent(category)}&export=csv`;
    const maxCat = Math.max(1, ...byCategory.map((c) => c.total));

    return (
        <>
            <Head title={t('Expenses & Cashbook')} />
            <PageHeader
                title={t('Expenses & Net Profit Cashbook')}
                subtitle={t('Record daily operating costs (rent, CEB electricity, courier, salaries) to see your real Net Profit.')}
                actions={
                    <>
                        <a
                            href={exportUrl}
                            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-xs transition hover:border-brand-500/40 hover:bg-brand-50/40"
                        >
                            ⬇ {t('Export Excel (CSV)')}
                        </a>
                        <Button variant="secondary" onClick={() => window.print()}>
                            {t('Print')}
                        </Button>
                    </>
                }
            />

            {/* KPI Strip: Gross Profit − Expenses = Real Net Profit */}
            <div className="stagger mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t('Period Gross Profit')}</div>
                    <div className="tabular mt-1 text-2xl font-extrabold text-ink">{money(summary.gross_profit, currency)}</div>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t('Operating Expenses')}</div>
                    <div className="tabular mt-1 text-2xl font-extrabold text-danger-600">− {money(summary.total_expenses, currency)}</div>
                </div>
                <div
                    className={`rounded-2xl p-4 text-white shadow-md ${
                        summary.net_profit >= 0 ? 'bg-gradient-to-br from-brand-600 to-emerald-800' : 'bg-gradient-to-br from-rose-600 to-red-800'
                    }`}
                >
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/80">{t('Real Net Profit')}</div>
                    <div className="tabular mt-1 text-2xl font-extrabold">{money(summary.net_profit, currency)}</div>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{t("Today's Expenses")}</div>
                    <div className="tabular mt-1 text-2xl font-extrabold text-amber-700">{money(summary.today_expenses, currency)}</div>
                </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
                {/* Left 8 cols: Filter + Expense Ledger + Category Breakdown */}
                <div className="space-y-4 lg:col-span-8">
                    <form onSubmit={applyFilter} className="flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
                        <Field label={t('From')}>
                            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                        </Field>
                        <Field label={t('To')}>
                            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                        </Field>
                        <Field label={t('Category')}>
                            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                                <option value="all">{t('All Categories')}</option>
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Button type="submit">{t('Apply')}</Button>
                    </form>

                    {byCategory.length > 0 && (
                        <Card title={t('Spend by Category')}>
                            <div className="space-y-2.5">
                                {byCategory.map((row) => (
                                    <div key={row.category}>
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-semibold text-ink">
                                                {row.category} <span className="text-ink-soft">({row.count})</span>
                                            </span>
                                            <span className="tabular font-bold text-ink">{money(row.total, currency)}</span>
                                        </div>
                                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper">
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400"
                                                style={{ width: `${Math.max(4, Math.round((row.total / maxCat) * 100))}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}

                    <Card title={t('Expense Ledger')} padded={false}>
                        <Table
                            head={[t('Date'), t('Category & Description'), t('Method'), { label: t('Amount'), right: true }, '']}
                            empty={(expenses?.data?.length ?? 0) === 0 && <Empty>{t('No expenses recorded in this date range.')}</Empty>}
                        >
                            {(expenses?.data ?? []).map((exp) => (
                                <tr key={exp.id} className="hover:bg-paper/60">
                                    <td className="px-4 py-2.5 text-xs font-medium text-ink-soft">{String(exp.expense_date).slice(0, 10)}</td>
                                    <td className="px-4 py-2.5">
                                        <div className="font-semibold text-ink">{exp.title}</div>
                                        <div className="text-xs text-ink-soft">
                                            <Badge tone="neutral">{exp.category}</Badge>
                                            {exp.reference && <span className="ml-1.5 font-mono">Ref: {exp.reference}</span>}
                                            {exp.user?.name && <span className="ml-1.5">· {exp.user.name}</span>}
                                        </div>
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <Badge tone={exp.payment_method === 'cash' ? 'warn' : 'brand'}>{t(exp.payment_method)}</Badge>
                                    </td>
                                    <td className="tabular px-4 py-2.5 text-right font-bold text-danger-600">
                                        − {money(exp.amount, currency)}
                                    </td>
                                    <td className="px-4 py-2.5 text-right">
                                        <button
                                            type="button"
                                            onClick={() => router.delete(`/finance/expenses/${exp.id}`, { preserveScroll: true })}
                                            className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-danger-50 hover:text-danger-600"
                                        >
                                            {t('Delete')}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                        <div className="px-4 pb-3">
                            <Pagination links={expenses?.links} />
                        </div>
                    </Card>
                </div>

                {/* Right 4 cols: Record Daily Expense Form */}
                <div className="lg:col-span-4">
                    <Card title={t('Record Daily Expense')}>
                        <form
                            className="space-y-3"
                            onSubmit={(e) => {
                                e.preventDefault();
                                form.post('/finance/expenses', {
                                    preserveScroll: true,
                                    onSuccess: () => form.reset('title', 'amount', 'reference', 'notes'),
                                });
                            }}
                        >
                            <Field label={t('Date')} error={form.errors.expense_date}>
                                <Input type="date" value={form.data.expense_date} onChange={(e) => form.setData('expense_date', e.target.value)} />
                            </Field>

                            <Field label={t('Category')} error={form.errors.category}>
                                <Select value={form.data.category} onChange={(e) => form.setData('category', e.target.value)}>
                                    {categories.map((cat) => (
                                        <option key={cat} value={cat}>
                                            {cat}
                                        </option>
                                    ))}
                                </Select>
                            </Field>

                            <Field label={t('Description / Payee')} error={form.errors.title}>
                                <Input
                                    placeholder="e.g. CEB Electricity Bill / PickMe Courier"
                                    value={form.data.title}
                                    onChange={(e) => form.setData('title', e.target.value)}
                                />
                            </Field>

                            <div className="grid grid-cols-2 gap-2">
                                <Field label={t('Amount (LKR)')} error={form.errors.amount}>
                                    <Input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={form.data.amount}
                                        onChange={(e) => form.setData('amount', e.target.value)}
                                    />
                                </Field>
                                <Field label={t('Payment Method')}>
                                    <Select value={form.data.payment_method} onChange={(e) => form.setData('payment_method', e.target.value)}>
                                        <option value="cash">{t('Cash')}</option>
                                        <option value="bank">{t('Bank')}</option>
                                        <option value="card">{t('Card')}</option>
                                    </Select>
                                </Field>
                            </div>

                            <Field label={t('Bill / Voucher Ref (Optional)')}>
                                <Input placeholder="e.g. CEB-8812 / VCH-04" value={form.data.reference} onChange={(e) => form.setData('reference', e.target.value)} />
                            </Field>

                            {form.data.payment_method === 'cash' && hasOpenShift && (
                                <div className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800">
                                    <Checkbox
                                        label={t('Deduct from active Cash Shift drawer')}
                                        checked={form.data.deduct_from_shift}
                                        onChange={(e) => form.setData('deduct_from_shift', e.target.checked)}
                                    />
                                </div>
                            )}

                            <Button type="submit" size="lg" className="w-full" disabled={form.processing}>
                                + {t('Save Expense')}
                            </Button>
                        </form>
                    </Card>
                </div>
            </div>
        </>
    );
}
