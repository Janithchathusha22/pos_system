/**
 * Browser-safe keyboard shortcut catalog for ALTRIX POS Terminal & Cashiers Hub.
 * Intentionally avoids F5 (browser refresh), F11 (fullscreen), and Ctrl+W/R/T/P/N.
 */

export function getPosShortcuts(industry = 'retail', features = []) {
    const hasFeature = (key) => (Array.isArray(features) ? features.includes(key) : Boolean(features?.[key]));
    const isPharmacy = industry === 'pharmacy' || hasFeature('pharmacy');
    const hasTables = hasFeature('tables');
    const hasWholesale = hasFeature('wholesale_price');

    const core = [
        {
            key: 'F1',
            label: 'Shortcut Cheat Sheet',
            description: 'Open quick keyboard shortcut reference popup at the counter.',
            singlish: 'Keys amathaka unoth popup ekakin list eka ikmanata balaganna.',
            badge: 'Help',
        },
        {
            key: 'F2',
            label: 'Search / Barcode Focus',
            description: 'Jump cursor straight into Product Search / Barcode Scanner input.',
            singlish: 'Cursor eka kelinma product search box ekata ho barcode scanner ekata ganna.',
            badge: 'Fast',
        },
        {
            key: 'F3',
            label: hasTables ? 'Select Table / Customer' : 'Select / Add Customer',
            description: hasTables
                ? 'Open Floor Tables or select/quick-add a Loyalty / Credit customer.'
                : 'Open Customer selector & Quick-Add Customer modal (Loyalty / Credit).',
            singlish: hasTables
                ? 'Restaurant table eka thoranna ho Loyalty/Credit customer add karanna.'
                : 'Loyalty customer ho credit customer kenek ikmanata select/add karanna.',
            badge: 'CRM',
        },
        {
            key: 'F4',
            label: 'Edit Selected Qty',
            description: 'Focus the quantity input of the currently highlighted cart row.',
            singlish: 'Cart eke select wela thiyena item eke quantity eka ikmanata wenas karanna.',
            badge: 'Cart',
        },
        {
            key: 'F6',
            label: 'Item Discount',
            description: 'Open and focus the discount input for the selected cart item only.',
            singlish: 'Select karapu item ekata witharak discount ekak danna.',
            badge: 'Promo',
        },
        {
            key: 'F7',
            label: 'Bill Discount',
            description: 'Focus the overall Bill Discount field for the entire invoice.',
            singlish: 'Mulu bill ekatama discount ekak danna.',
            badge: 'Promo',
        },
        {
            key: 'F8',
            label: 'Hold / Park Bill',
            description: 'Park the active cart safely and serve the next customer.',
            singlish: 'Customer thawath item genna giyoth bill eka hold karala anith bill eka gahanna.',
            badge: 'Queue',
        },
        {
            key: 'F9',
            label: hasTables ? 'Send to Kitchen (KOT) / Recall' : 'Recall Held Bill',
            description: hasTables
                ? 'Send active table order to Kitchen Display (KOT) or recall held counter bills.'
                : 'Restore a parked / held bill back onto the POS billing screen.',
            singlish: hasTables
                ? 'Table order eka Kitchen (KOT) ekata yawanna ho hold karapu bill ganna.'
                : 'Hold karapu bill eka apahu screen ekata ganna.',
            badge: 'Queue',
        },
        {
            key: 'F10',
            label: 'Quick Cash Pay',
            description: 'Complete sale immediately as exact Cash without opening Payment modal.',
            singlish: 'Exact cash ganna welawata payment modal open nokara kelinma bill eka close karanna.',
            badge: '1-Tap',
        },
        {
            key: 'F12',
            label: 'Checkout / Payment Modal',
            description: 'Open full Payment window (Cash, Card, QR, Bank, Credit, Split).',
            singlish: 'Cash, Card, QR, Credit, Split Payment select karana payment modal eka arinna.',
            badge: 'Pay',
        },
    ];

    const navigation = [
        {
            key: '↑ / ↓',
            label: 'Navigate Cart Items',
            description: 'Move active highlight up and down through items in the cart.',
            singlish: 'Cart eke thiyena items athara udata pahala yanna.',
        },
        {
            key: '+ / −',
            label: 'Adjust Quantity (±1)',
            description: 'Increase or decrease the selected cart item quantity by 1 (Numpad or =/-).',
            singlish: 'Select karapu item eke quantity eka 1 kin wadi ho adu karanna.',
        },
        {
            key: '5*',
            label: 'Qty Multiplier Prefix',
            description: 'Type e.g. 5* in search before scanning/clicking to add Qty 5 at once.',
            singlish: 'Search box eke 5* gahala barcode scan/tap kalama kelinma quantity 5 add wenawa.',
        },
        {
            key: 'Delete',
            label: 'Remove Cart Item',
            description: 'Remove the currently highlighted line from the active cart.',
            singlish: 'Select karapu item eka cart eken ain karanna.',
        },
        {
            key: 'Enter',
            label: 'Confirm / Complete',
            description: 'Confirm active modal, submit unlock PIN, or complete Cash/Card payment.',
            singlish: 'Open popup confirm karanna ho payment eka complete karanna.',
        },
        {
            key: 'Esc',
            label: 'Close Modal / Clear Search',
            description: 'Close open popups, exit multiplier mode, or clear the search bar.',
            singlish: 'Open wela thiyena modal close karanna ho search box eka clear karanna.',
        },
    ];

    const admin = [
        {
            key: 'Alt + C',
            label: 'Clear / Cancel Bill',
            description: 'Clear the entire cart after a confirmation prompt.',
            singlish: 'Mulu cart ekama clear karanna (confirmation popup ekak ekka).',
            sensitive: true,
        },
        {
            key: 'Alt + R',
            label: 'Return / Refund Mode',
            description: 'Jump to Sales & Partial Returns to process item returns or refunds.',
            singlish: 'Customer return / refund ganna Sales & Returns page ekata ikmanata yanna.',
            sensitive: true,
        },
        {
            key: 'Alt + P',
            label: 'Reprint Last Bill',
            description: 'Fetch and print a duplicate receipt of the most recent completed sale.',
            singlish: 'Anthimata gahapu receipt eke copy ekak apahu print karanna.',
            sensitive: false,
        },
        {
            key: 'Alt + D',
            label: 'Open Cash Drawer (No Sale)',
            description: 'Trigger cash drawer kick without a sale (logged in Owner Audit Trail).',
            singlish: 'Sale ekak nathuwa drawer eka arinna (Audit log eke record wenawa).',
            sensitive: true,
        },
        {
            key: 'Alt + L',
            label: 'Lock POS Counter',
            description: 'Lock the terminal with frosted PIN overlay while preserving the cart.',
            singlish: 'Counter eken poddak ehata yanakota cart eka makenne nathuwa screen lock karanna.',
            sensitive: true,
        },
        {
            key: 'Alt + V',
            label: 'Toggle Cards / Fast List',
            description: 'Switch catalog between visual Grid cards and compact Barcode List view.',
            singlish: 'Product grid cards saha ikman list view athara maru wenna.',
            sensitive: false,
        },
        {
            key: 'Alt + N',
            label: 'Quick-Add Customer',
            description: 'Open Customer Quick-Add / Selector without leaving the current cart.',
            singlish: 'Bill eka cancel nokara aluth customer kenek add karanna.',
            sensitive: false,
        },
        {
            key: 'Alt + I',
            label: 'Quick Invoice Entry',
            description: 'Focus the inline Cart entry bar to type any item, qty & price right into the invoice.',
            singlish: 'Cart eke kelinma keyboard eken item name + price type karala invoice hadanna.',
            sensitive: false,
        },
        {
            key: 'Alt + ←',
            label: 'Go Back (Previous Screen)',
            description: 'Return to the previous page anywhere in the system (Alt + Left Arrow or Alt + Backspace).',
            singlish: 'Kalina screen ekata ikmanata apahu yanna (Alt + Left Arrow ho Alt + Backspace).',
            sensitive: false,
        },
    ];

    const industrySpecific = [];
    if (isPharmacy) {
        industrySpecific.push(
            {
                key: 'Alt + B',
                label: 'Select Batch / Expiry (FEFO)',
                description: 'Focus the batch & expiry selector for the active medicine line.',
                singlish: 'Pharmacy item eke Batch / Expiry (FEFO) select karanna.',
            },
            {
                key: 'Alt + G',
                label: 'Generic Substitutes',
                description: 'Open matching generic-equivalent brands modal for the selected medicine.',
                singlish: 'Behethak stock nathnam same generic substitute brands balanna.',
            },
            {
                key: 'Alt + X',
                label: 'Rx & Doctor Verification',
                description: 'Open Prescription / Doctor SLMC & Controlled Drug verification modal.',
                singlish: 'Rx / Controlled drug bill karaddi Doctor SLMC saha Patient details danna.',
            },
        );
    }
    if (hasWholesale) {
        industrySpecific.push({
            key: 'Alt + W',
            label: 'Toggle Retail / Wholesale',
            description: 'Switch active cart pricing between Retail and Wholesale price tiers.',
            singlish: 'Retail saha Wholesale mila athara ikmanata maru wenna.',
        });
    }
    if (hasTables) {
        industrySpecific.push({
            key: 'F3 / F9',
            label: 'Table Floor & Kitchen KOT',
            description: 'Switch tables with F3 or send open table items straight to Kitchen Display with F9.',
            singlish: 'Table select karanna (F3) saha Kitchen Display ekata KOT yawanna (F9).',
        });
    }

    const safetyRules = [
        {
            title: 'Browser Keys Preserved (F5 & F11 Safe)',
            detail: 'F5 (Browser Refresh) and F11 (Fullscreen) are never hijacked so accidental page reloads or fullscreen traps do not disrupt billing.',
        },
        {
            title: 'Ctrl Shortcuts Untouched (Alt + Key Used)',
            detail: 'Sensitive actions use Alt + [Key] instead of Ctrl + W/R/T/P/N so browsers never close tabs, print blank pages, or open new windows.',
        },
        {
            title: 'Input Typing Protection',
            detail: 'Single-key cart controls (+, −, ↑, ↓, Delete) never fire while typing inside text, number, discount, or customer note inputs.',
        },
        {
            title: 'Permission & PIN Guardrails',
            detail: 'Quick Cash [F10] and Checkout [F12] still enforce Manager PIN for >5% discounts, Pharmacy Rx verification, and shift/branch rules.',
        },
    ];

    return {
        core,
        navigation,
        admin,
        industrySpecific,
        safetyRules,
    };
}
