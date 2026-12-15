import { usePage } from '@inertiajs/react';
import { useCallback } from 'react';

/**
 * Picks a value from a trilingual JSONB field with fallback: locale -> en -> first non-empty.
 */
export function pick(field, locale) {
    if (!field) return '';
    if (typeof field === 'string') return field;
    return field[locale] || field.en || Object.values(field).find(Boolean) || '';
}

export function translate(dictionary, key, replacements = {}) {
    let text = dictionary?.[key] || key;
    for (const [name, value] of Object.entries(replacements)) {
        text = text.replaceAll(`:${name}`, value);
    }
    return text;
}

/**
 * const { t, tr, locale } = useT();
 * t('Products')          -> UI dictionary (lang/{locale}.json)
 * tr(product.name)       -> trilingual database value
 */
export function useT() {
    const { translations, locale } = usePage().props;
    const t = useCallback((key, replacements) => translate(translations, key, replacements), [translations]);
    const tr = useCallback((field, forceLocale) => pick(field, forceLocale || locale), [locale]);
    return { locale, t, tr };
}
