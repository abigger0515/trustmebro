import { describe, expect, it } from 'vitest';
import { ICON_NAMES, ICON_PATHS } from './icons';

describe('icon set', () => {
	it('keeps a Lucide path for every named icon', () => {
		expect(ICON_NAMES.length).toBeGreaterThan(10);
		for (const name of ICON_NAMES) {
			expect(ICON_PATHS[name]).toMatch(/<(path|rect|circle|line|polyline|polygon)\b/);
		}
	});
});
