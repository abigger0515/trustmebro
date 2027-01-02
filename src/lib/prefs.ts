export const THEME_PREFS = ['system', 'light', 'dark'] as const;
export const LOAD_STEPS = [1, 2.5, 5] as const;
export const LOG_VIEWS = ['focus', 'all'] as const;

export type ThemePref = (typeof THEME_PREFS)[number];
export type LoadStep = (typeof LOAD_STEPS)[number];
export type LogView = (typeof LOG_VIEWS)[number];

const THEME_KEY = 'tmb-theme';
const LOAD_STEP_KEY = 'tmb-load-step';
const LOG_VIEW_KEY = 'tmb-log-view';

function read(key: string): string | null {
	if (typeof localStorage === 'undefined') return null;
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function write(key: string, value: string) {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(key, value);
	} catch {
		// Ignore quota or private-mode failures; the in-memory UI still works.
	}
}

export function isThemePref(value: string | null): value is ThemePref {
	return THEME_PREFS.includes(value as ThemePref);
}

export function isLoadStep(value: number): value is LoadStep {
	return LOAD_STEPS.includes(value as LoadStep);
}

export function isLogView(value: string | null): value is LogView {
	return LOG_VIEWS.includes(value as LogView);
}

export function readThemePref(): ThemePref {
	const value = read(THEME_KEY);
	return isThemePref(value) ? value : 'system';
}

export function writeThemePref(value: ThemePref) {
	write(THEME_KEY, value);
}

export function readLoadStep(): LoadStep {
	const parsed = Number(read(LOAD_STEP_KEY));
	return isLoadStep(parsed) ? parsed : 2.5;
}

export function writeLoadStep(value: LoadStep) {
	write(LOAD_STEP_KEY, String(value));
}

export function readLogView(): LogView {
	const value = read(LOG_VIEW_KEY);
	return isLogView(value) ? value : 'focus';
}

export function writeLogView(value: LogView) {
	write(LOG_VIEW_KEY, value);
}

export function resolvedTheme(pref: ThemePref, systemDark: boolean): 'light' | 'dark' {
	if (pref === 'system') return systemDark ? 'dark' : 'light';
	return pref;
}
