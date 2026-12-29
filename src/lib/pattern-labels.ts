import { m } from '#lib/paraglide/messages.js';
import type { MovementPattern } from './movements';

export function patternLabel(pattern: MovementPattern): string {
	switch (pattern) {
		case 'lower_push':
			return m.pattern_lower_push();
		case 'upper_push':
			return m.pattern_upper_push();
		case 'upper_push_horizontal':
			return m.pattern_upper_push_horizontal();
		case 'upper_push_vertical':
			return m.pattern_upper_push_vertical();
		case 'lower_pull':
			return m.pattern_lower_pull();
		case 'upper_pull':
			return m.pattern_upper_pull();
		case 'upper_pull_horizontal':
			return m.pattern_upper_pull_horizontal();
		case 'upper_pull_vertical':
			return m.pattern_upper_pull_vertical();
		case 'power':
			return m.pattern_power();
		case 'carry':
			return m.pattern_carry();
		case 'core':
			return m.pattern_core();
		case 'core_mcgill':
			return m.pattern_core_mcgill();
		case 'wl':
			return m.pattern_wl();
	}
}
