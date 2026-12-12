import { describe, expect, it } from 'vitest';
import { formatDuration, formatPrice, safeNextPath } from './format';

describe('formatPrice', () => {
    it('shows pending pricing honestly', () => {
        expect(formatPrice(null)).toBe('Pricing to be announced');
    });

    it('formats minor units in the given currency', () => {
        expect(formatPrice({ amount: 49900, currency: 'INR' })).toContain('499');
    });

    it('falls back for unknown currency codes', () => {
        expect(formatPrice({ amount: 1050, currency: 'ZZZ' })).toMatch(/10\.50|ZZZ/);
    });
});

describe('formatDuration', () => {
    it.each([
        [null, null],
        [0, null],
        [45, '45s'],
        [125, '2m 05s'],
        [3725, '1h 02m'],
    ])('%s -> %s', (seconds, expected) => {
        expect(formatDuration(seconds)).toBe(expected);
    });
});

describe('safeNextPath', () => {
    it.each([
        [null, '/learn'],
        ['/learn/abc', '/learn/abc'],
        ['https://evil.example.com', '/learn'],
        ['//evil.example.com', '/learn'],
        ['/\\evil.example.com', '/learn'],
        ['javascript:alert(1)', '/learn'],
    ])('%s -> %s', (value, expected) => {
        expect(safeNextPath(value)).toBe(expected);
    });
});
