import { describe, expect, it } from 'vitest';
import { isLoadStep, isLogView, isThemePref, resolvedTheme } from './prefs';

describe('device preferences', () => {
	it('accepts the configured theme, load step, and log view values', () => {
		expect(isThemePref('system')).toBe(true);
		expect(isThemePref('dark')).toBe(true);
		expect(isThemePref('sepia')).toBe(false);
		expect(isLoadStep(2.5)).toBe(true);
		expect(isLoadStep(2)).toBe(false);
		expect(isLogView('focus')).toBe(true);
		expect(isLogView('grid')).toBe(false);
	});

	it('resolves a system theme from the current color scheme', () => {
		expect(resolvedTheme('system', true)).toBe('dark');
		expect(resolvedTheme('system', false)).toBe('light');
		expect(resolvedTheme('dark', false)).toBe('dark');
	});
});
