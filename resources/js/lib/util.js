export function money(value, currency = 'LKR') {
    const number = Number(value || 0);
    return `${currency} ${number.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function num(value, digits = 2) {
    return Number(value || 0).toLocaleString('en-LK', { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

export function round2(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
}

function xsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

/**
 * JSON request with Laravel's XSRF cookie. Throws { status, data } on non-2xx responses.
 */
export async function api(url, { method = 'GET', body } = {}) {
    const response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': xsrfToken(),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw { status: response.status, data };
    }
    return data;
}

export function firstError(error) {
    const errors = error?.data?.errors;
    if (errors) return Object.values(errors).flat()[0];
    return error?.data?.message || 'Network error';
}

/**
 * Supermarket scale labels: 2[0-9] + 5-digit PLU + 5-digit grams + EAN-13 check digit.
 */
export function parseWeighedBarcode(code) {
    const match = /^2\d(\d{5})(\d{5})(\d)$/.exec(code);
    if (!match) return null;
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(code[i]) * (i % 2 === 0 ? 1 : 3);
    if ((10 - (sum % 10)) % 10 !== Number(code[12])) return null;
    return { plu: match[1], quantity: Number(match[2]) / 1000 };
}
