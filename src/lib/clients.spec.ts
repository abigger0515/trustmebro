import { describe, expect, it } from 'vitest';
import { isValidClientName, normalizeClientName } from './clients';

describe('client helpers', () => {
	it('trims and collapses whitespace in display names', () => {
		expect(normalizeClientName('  Ada   Chen ')).toBe('Ada Chen');
	});

	it('requires a display name between 1 and 80 characters', () => {
		expect(isValidClientName('')).toBe(false);
		expect(isValidClientName('   ')).toBe(false);
		expect(isValidClientName('Kai')).toBe(true);
		expect(isValidClientName('x'.repeat(81))).toBe(false);
	});
});
