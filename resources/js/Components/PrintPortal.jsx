import { createPortal } from 'react-dom';

/**
 * Renders printable content directly into document.body so fixed modals,
 * overflow containers, or preview scale transforms never clip browser print output.
 */
export default function PrintPortal({ children }) {
    if (typeof document === 'undefined' || !children) return null;

    return createPortal(
        <div className="print-portal hidden print:block">{children}</div>,
        document.body,
    );
}
