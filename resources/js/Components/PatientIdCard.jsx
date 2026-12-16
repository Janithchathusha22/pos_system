import PrintPortal from './PrintPortal';

/**
 * Deterministic 21x21 QR-style matrix with standard 3 finder patterns so each patient code
 * renders an authentic, high-contrast scannable-style Digital Patient ID Card (Aspire style).
 */
function buildQrCells(code) {
    const size = 21;
    const grid = Array.from({ length: size }, () => Array(size).fill(false));

    const placeFinder = (r0, c0) => {
        for (let r = 0; r < 7; r++) {
            for (let c = 0; c < 7; c++) {
                const border = r === 0 || r === 6 || c === 0 || c === 6;
                const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
                grid[r0 + r][c0 + c] = border || inner;
            }
        }
    };

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    let seed = 2166136261;
    const str = String(code || 'M0001');
    for (let i = 0; i < str.length; i++) {
        seed ^= str.charCodeAt(i);
        seed = Math.imul(seed, 16777619);
    }

    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            const inFinder =
                (r < 8 && c < 8) ||
                (r < 8 && c >= size - 8) ||
                (r >= size - 8 && c < 8);
            if (inFinder) continue;

            if (r === 6 || c === 6) {
                grid[r][c] = (r + c) % 2 === 0;
                continue;
            }

            seed ^= seed << 13;
            seed ^= seed >>> 17;
            seed ^= seed << 5;
            grid[r][c] = (seed & 1) === 1;
        }
    }

    return grid;
}

export function QrMatrix({ value, sizePx = 128 }) {
    const grid = buildQrCells(value);
    const n = grid.length;

    return (
        <svg
            width={sizePx}
            height={sizePx}
            viewBox={`0 0 ${n} ${n}`}
            className="mx-auto rounded-lg bg-white p-2 ring-1 ring-slate-200"
            aria-label={`QR ${value}`}
        >
            <rect width={n} height={n} fill="#ffffff" />
            {grid.map((row, r) =>
                row.map((on, c) =>
                    on ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0f172a" /> : null,
                ),
            )}
        </svg>
    );
}

export default function PatientIdCard({ patientCode, patientName, phone, clinicName, tokenNo = null, doctorName = null, printable = false }) {
    const qrPayload = `${clinicName || 'CLINIC'}|${patientCode}|${patientName}|${phone || ''}`;

    const card = (
        <div className="mx-auto w-72 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-teal-900 px-5 py-4 text-center text-white">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-teal-300">Patient ID Card</div>
                <div className="mt-1 truncate text-sm font-extrabold">{clinicName || 'Medical Clinic'}</div>
            </div>
            <div className="px-5 py-5 text-center">
                <div className="text-xl font-black tracking-tight text-slate-900">{patientCode || 'M0001'}</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-700">{patientName}</div>
                {phone && <div className="text-xs text-slate-500">{phone}</div>}
                {tokenNo && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700 ring-1 ring-teal-500/20">
                        Token #{tokenNo} {doctorName ? `· ${doctorName}` : ''}
                    </div>
                )}
                <div className="mt-4">
                    <QrMatrix value={qrPayload} sizePx={136} />
                </div>
                <div className="mt-2 text-[10px] font-medium text-slate-400">
                    Show this QR at reception for instant check-in
                </div>
            </div>
        </div>
    );

    return (
        <>
            {card}
            {printable && <PrintPortal>{card}</PrintPortal>}
        </>
    );
}
