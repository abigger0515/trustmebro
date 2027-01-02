import { readThemePref, resolvedTheme, writeThemePref, type ThemePref } from './prefs';

export function applyTheme(pref: ThemePref = readThemePref()) {
	if (typeof document === 'undefined') return;
	const systemDark =
		typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
	const theme = resolvedTheme(pref, systemDark);
	document.documentElement.dataset.theme = theme;
	document.documentElement.style.colorScheme = theme;
	const themeColor = document.querySelector('meta[name="theme-color"]');
	if (themeColor) {
		themeColor.setAttribute('content', theme === 'dark' ? '#12191c' : '#0e6678');
	}
}

export function setThemePref(pref: ThemePref) {
	writeThemePref(pref);
	applyTheme(pref);
}

export function watchSystemTheme(onChange: () => void): () => void {
	if (typeof window === 'undefined') return () => {};
	const media = window.matchMedia('(prefers-color-scheme: dark)');
	const handler = () => {
		if (readThemePref() === 'system') applyTheme('system');
		onChange();
	};
	media.addEventListener('change', handler);
	return () => media.removeEventListener('change', handler);
}
