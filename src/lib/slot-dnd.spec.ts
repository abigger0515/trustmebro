import { describe, expect, it } from 'vitest';
import { keyboardReorderDelta } from './slot-dnd';
import { defaultSlots, reorderSlots } from './sessions';

describe('slot drag and drop', () => {
	it('maps arrow keys to reorder directions', () => {
		expect(keyboardReorderDelta('ArrowUp')).toBe(-1);
		expect(keyboardReorderDelta('ArrowLeft')).toBe(-1);
		expect(keyboardReorderDelta('ArrowDown')).toBe(1);
		expect(keyboardReorderDelta('ArrowRight')).toBe(1);
		expect(keyboardReorderDelta('Enter')).toBe(0);
	});

	it('rewrites slot positions after a drag reorder', () => {
		const slots = defaultSlots(null, ['client-a']);
		const reordered = reorderSlots(slots, 4, 1);
		expect(reordered.map((slot) => slot.pattern)).toEqual([
			'lower_push',
			'core',
			'upper_push',
			'lower_pull',
			'upper_pull'
		]);
		expect(reordered.map((slot) => slot.position)).toEqual([1, 2, 3, 4, 5]);
	});
});
