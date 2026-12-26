import { Head } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { api, num } from '../../lib/util';

const NEXT = { pending: 'cooking', cooking: 'ready', ready: 'served' };
const COLUMNS = [
    ['pending', 'New', 'bg-saffron-500'],
    ['cooking', 'Cooking', 'bg-brand-500'],
    ['ready', 'Ready', 'bg-ink'],
];

function minutesSince(date) {
    return Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000));
}

export default function Kitchen() {
    const { t, tr } = useT();
    const [orders, setOrders] = useState([]);
    const [error, setError] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await api('/ops/kitchen/feed');
            setOrders(data.orders);
            setError(false);
        } catch {
            setError(true);
        }
    }, []);

    useEffect(() => {
        load();
        const timer = setInterval(load, 5000);
        return () => clearInterval(timer);
    }, [load]);

    const advance = async (order) => {
        setOrders((current) => current.map((o) => (o.id === order.id ? { ...o, status: NEXT[o.status] } : o)));
        await api(`/ops/kitchen/${order.id}`, { method: 'PATCH', body: { status: NEXT[order.status] } }).catch(load);
        load();
    };

    return (
        <>
            <Head title={t('Kitchen Display')} />
            <div className="mb-4 flex items-center justify-between">
                <h1 className="text-xl font-bold">{t('Kitchen Display')}</h1>
                <span className={`text-xs font-semibold ${error ? 'text-danger-600' : 'text-ink-soft'}`}>{error ? t('Connection lost — retrying') : t('Live · refreshes every 5s')}</span>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
                {COLUMNS.map(([status, label, dot]) => {
                    const list = orders.filter((order) => order.status === status);
                    return (
                        <section key={status}>
                            <h2 className="mb-2 flex items-center justify-between text-sm font-semibold uppercase tracking-wider text-ink-soft">
                                <span className="flex items-center gap-2"><span className={`size-2 rounded-full ${dot}`} />{t(label)}</span> <span className="rounded-full bg-paper px-2">{list.length}</span>
                            </h2>
                            <div className="space-y-3">
                                {list.map((order) => {
                                    const age = minutesSince(order.created_at);
                                    return (
                                        <article key={order.id} className={`rounded-xl border bg-surface p-4 ${age >= 15 && status !== 'ready' ? 'border-danger-600/40' : 'border-line'}`}>
                                            <header className="mb-2 flex items-start justify-between gap-2">
                                                <div>
                                                    <div className="font-bold">{order.table ? `${t('Table')} ${order.table.name}` : t({ delivery: 'Delivery', uber_eats: 'uber_eats', pickme: 'pickme' }[order.order_type] ?? 'Takeaway')}</div>
                                                    <div className="text-xs text-ink-soft">{order.kot_no}</div>
                                                </div>
                                                <span className={`tabular rounded-md px-2 py-0.5 text-xs font-semibold ${age >= 15 ? 'bg-danger-50 text-danger-600' : 'bg-paper text-ink-soft'}`}>
                                                    {age} {t('min')}
                                                </span>
                                            </header>
                                            <ul className="mb-3 space-y-1">
                                                {order.items.map((item, index) => (
                                                    <li key={index} className="text-base">
                                                        <span className="tabular font-bold">{num(item.quantity)}×</span> {tr(item.name)}
                                                        {item.note && <div className="text-sm font-medium text-saffron-700">↳ {item.note}</div>}
                                                    </li>
                                                ))}
                                            </ul>
                                            <Button size="sm" className="w-full" variant={status === 'ready' ? 'secondary' : 'primary'} onClick={() => advance(order)}>
                                                {status === 'pending' ? t('Start cooking') : status === 'cooking' ? t('Mark ready') : t('Served')}
                                            </Button>
                                        </article>
                                    );
                                })}
                                {list.length === 0 && <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-ink-soft">{t('Nothing here')}</p>}
                            </div>
                        </section>
                    );
                })}
            </div>
        </>
    );
}
