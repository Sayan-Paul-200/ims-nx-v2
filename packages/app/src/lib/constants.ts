export const INVOICE_STATUS_ORDER = [
    'Paid',
    'Cancelled',
    'Under Process',
    'Credit Note Issued',
];

export const sortStatuses = (statuses: { label: string; value: string }[]) => {
    return [...statuses].sort((a, b) => {
        const indexA = INVOICE_STATUS_ORDER.indexOf(a.label);
        const indexB = INVOICE_STATUS_ORDER.indexOf(b.label);

        // Handle unknown statuses (put them at the end)
        if (indexA === -1 && indexB === -1) return a.label.localeCompare(b.label);
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;

        return indexA - indexB;
    });
};
