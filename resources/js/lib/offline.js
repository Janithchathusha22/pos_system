import Dexie from 'dexie';
import { api } from './util';

/**
 * Offline-first terminal storage (IndexedDB):
 *  - catalog: last synced products/categories/customers per tenant+branch
 *  - pendingSales: sales captured while offline, replayed with their idempotency UUID
 */
export const db = new Dexie('lanka-pos');
db.version(1).stores({
    catalog: 'key',
    pendingSales: 'idempotency_key, created_at',
});

export async function loadCatalog(key) {
    try {
        const fresh = await api('/pos/catalog');
        await db.catalog.put({ key, ...fresh });
        return { ...fresh, fromCache: false };
    } catch (error) {
        const cached = await db.catalog.get(key);
        if (cached) return { ...cached, fromCache: true };
        throw error;
    }
}

export async function queueSale(payload) {
    await db.pendingSales.put(payload);
}

export async function pendingCount() {
    return db.pendingSales.count();
}

/**
 * Pushes queued sales oldest-first. Synced and rejected sales leave the queue; network failures keep them.
 */
export async function syncPendingSales() {
    const pending = await db.pendingSales.orderBy('created_at').toArray();
    if (pending.length === 0) return { synced: 0, rejected: [] };

    const { results } = await api('/pos/sales/sync', { method: 'POST', body: { sales: pending } });
    const rejected = [];
    for (const result of results) {
        await db.pendingSales.delete(result.idempotency_key);
        if (result.status === 'rejected') rejected.push(result);
    }
    return { synced: results.length - rejected.length, rejected };
}
