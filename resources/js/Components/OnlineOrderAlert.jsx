import { Link, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { useT } from '../lib/i18n';
import { api } from '../lib/util';

function beep() {
    try {
        const audio = new AudioContext();
        [0, 0.25, 0.5].forEach((delay) => {
            const tone = audio.createOscillator();
            tone.frequency.value = 880;
            tone.connect(audio.destination);
            tone.start(audio.currentTime + delay);
            tone.stop(audio.currentTime + delay + 0.15);
        });
        setTimeout(() => audio.close(), 1200);
    } catch {
        // Browsers block sound until the page is clicked once. The banner still shows.
    }
}

/** Banner and sound on every POS screen while Uber Eats orders wait for an answer. */
export default function OnlineOrderAlert() {
    const { t } = useT();
    const [count, setCount] = useState(0);

    useEffect(() => {
        let active = true;
        const check = async (withSound) => {
            try {
                const { new: waiting } = await api('/online-orders/count');
                if (!active) return;
                // Repeats while orders wait, because an unanswered order is cancelled after about 11 minutes.
                if (withSound && waiting > 0) beep();
                setCount(waiting);
            } catch {
                // Offline or signed out: ask again next time.
            }
        };
        check(true);
        const timer = setInterval(() => check(true), 15000);
        // Clears the banner as soon as somebody here answers the order.
        const stopListening = router.on('finish', (event) => event.detail.visit.method !== 'get' && check(false));
        return () => {
            active = false;
            clearInterval(timer);
            stopListening();
        };
    }, []);

    if (count === 0) return null;
    return (
        <Link href="/online-orders" className="block border-b border-brand-700 bg-brand-600 px-4 py-2 text-sm font-bold text-white lg:px-6" role="alert">
            🛵 {count} {t('new online order(s) waiting. Click to answer.')}
        </Link>
    );
}
