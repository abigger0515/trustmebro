export const DEFAULT_CURRENCY = 'TWD';

export const COMMON_CURRENCIES = [
	'TWD',
	'USD',
	'JPY',
	'EUR',
	'GBP',
	'CNY',
	'HKD',
	'KRW',
	'SGD',
	'AUD',
	'CAD',
	'NZD'
] as const;

const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export function normalizeCurrency(value: string): string {
	return value.trim().toUpperCase();
}

export function isValidCurrency(value: string): boolean {
	return CURRENCY_PATTERN.test(normalizeCurrency(value));
}
