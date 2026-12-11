export function formatPrice(price: { amount: number; currency: string } | null): string {
    if (!price) return 'Pricing to be announced';
    try {
        return new Intl.NumberFormat('en-IN', { style: 'currency', currency: price.currency }).format(
            price.amount / 100
        );
    } catch {
        return `${(price.amount / 100).toFixed(2)} ${price.currency}`;
    }
}

export function formatDuration(totalSeconds: number | null | undefined): string | null {
    if (!totalSeconds || totalSeconds <= 0) return null;
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);
    if (hours > 0) return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
    if (minutes > 0) return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
    return `${seconds}s`;
}

/** Only allow same-site relative redirects after sign-in. */
export function safeNextPath(value: string | null): string {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/learn';
    return value;
}
