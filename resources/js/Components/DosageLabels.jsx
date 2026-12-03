import { usePage } from '@inertiajs/react';

const DOSAGE_LABELS = {
    en: {
        morning: 'Morning',
        noon: 'Noon',
        night: 'Night',
        before_meal: 'Before Meal',
        after_meal: 'After Meal',
        with_meal: 'With Meal',
        bedtime: 'At Bedtime',
        days: 'days',
        patient: 'Patient',
        exp: 'EXP',
    },
    si: {
        morning: 'උදේ',
        noon: 'දවල්',
        night: 'රෑ',
        before_meal: 'කෑමට පෙර',
        after_meal: 'කෑමට පසු',
        with_meal: 'කෑම සමඟ',
        bedtime: 'නින්දට පෙර',
        days: 'දින',
        patient: 'රෝගියා',
        exp: 'කල් ඉකුත්',
    },
    ta: {
        morning: 'காலை',
        noon: 'மதியம்',
        night: 'இரவு',
        before_meal: 'உணவுக்கு முன்',
        after_meal: 'உணவுக்குப் பின்',
        with_meal: 'உணவுடன்',
        bedtime: 'படுக்கைக்கு முன்',
        days: 'நாட்கள்',
        patient: 'நோயாளி',
        exp: 'காலாவதி',
    },
};

export function formatDosageText(dosage, locale = 'en') {
    if (!dosage) return '';
    const dict = DOSAGE_LABELS[locale] ?? DOSAGE_LABELS.en;
    const parts = [];
    if (Number(dosage.morning) > 0) parts.push(`${dict.morning} ${dosage.morning}`);
    if (Number(dosage.noon) > 0) parts.push(`${dict.noon} ${dosage.noon}`);
    if (Number(dosage.night) > 0) parts.push(`${dict.night} ${dosage.night}`);
    const timing = dosage.meal_timing ? dict[dosage.meal_timing] ?? dosage.meal_timing : '';
    const duration = Number(dosage.duration_days) > 0 ? `${dosage.duration_days} ${dict.days}` : '';
    const line = [parts.join(' | '), timing].filter(Boolean).join(' — ');
    return [line, duration, dosage.note].filter(Boolean).join(' · ');
}

/**
 * Compact 50mm x 30mm trilingual thermal dosage sticker labels.
 */
export default function DosageLabels({ sale, locale: overrideLocale }) {
    const { tenant, locale: pageLocale } = usePage().props;
    const lang = overrideLocale || sale?.locale || pageLocale || 'en';
    const dict = DOSAGE_LABELS[lang] ?? DOSAGE_LABELS.en;

    if (!sale) return null;

    const items = (sale.items ?? []).filter((item) => item.dosage_instruction_json || item.strength || item.generic_name);

    return (
        <div className="dosage-labels-print space-y-3" lang={lang}>
            {items.map((item, idx) => {
                const medName = item.brand_name || item.name?.[lang] || item.name?.en || '';
                const dosageLine = formatDosageText(item.dosage_instruction_json, lang);
                return (
                    <div
                        key={item.id ?? idx}
                        className="dosage-sticker mx-auto w-[50mm] min-h-[30mm] rounded-lg border border-dashed border-ink/40 bg-white p-2 text-[9px] leading-tight text-ink shadow-xs print:rounded-none print:border-0 print:shadow-none"
                    >
                        <div className="flex items-center justify-between border-b border-ink/20 pb-0.5 text-[8px] font-bold uppercase">
                            <span className="truncate">{tenant?.name}</span>
                            {item.expiry_date && <span className="shrink-0">{dict.exp}: {item.expiry_date}</span>}
                        </div>
                        {sale.customer?.name && (
                            <div className="mt-0.5 truncate text-[8px] text-ink-soft">
                                {dict.patient}: <b className="text-ink">{sale.customer.name}</b>
                            </div>
                        )}
                        <div className="mt-0.5 text-[10px] font-bold">
                            {medName} {item.strength || ''}
                            <span className="ml-1 font-normal text-ink-soft">
                                ({item.quantity} {item.unit_name})
                            </span>
                        </div>
                        {dosageLine ? (
                            <div className="mt-1 rounded bg-brand-50 px-1.5 py-1 text-[9px] font-bold text-brand-700 print:border print:border-ink/30 print:bg-transparent print:text-ink">
                                {dosageLine}
                            </div>
                        ) : (
                            <div className="mt-1 text-[8px] italic text-ink-soft">As directed by physician</div>
                        )}
                        <div className="mt-1 flex items-center justify-between text-[7.5px] text-ink-soft">
                            <span>{sale.invoice_no}</span>
                            {item.batch_no && <span>B:{item.batch_no}</span>}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
