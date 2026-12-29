import { describe, expect, it } from 'vitest';
import { DEFAULT_CURRENCY, isValidCurrency, normalizeCurrency } from './currency';

describe('currency helpers', () => {
	it('defaults to TWD', () => {
		expect(DEFAULT_CURRENCY).toBe('TWD');
	});

	it('normalizes and validates ISO currency codes', () => {
		expect(normalizeCurrency(' twd ')).toBe('TWD');
		expect(isValidCurrency('twd')).toBe(true);
		expect(isValidCurrency('US')).toBe(false);
		expect(isValidCurrency('USDT')).toBe(false);
	});
});
