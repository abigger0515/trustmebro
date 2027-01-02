import { describe, expect, it } from 'vitest';
import {
	isSlotDragControl,
	isSlotMovementName,
	keyboardReorderDelta,
	LONG_PRESS_MS,
	movedBeyond,
	previewSlotOrder,
	touchHoldIntent
} from './slot-dnd';
import { defaultSlots, reorderSlots } from './sessions';

describe('slot drag and drop', () => {
	it('maps arrow keys to reorder directions', () => {
		expect(keyboardReorderDelta('ArrowUp')).toBe(-1);
		expect(keyboardReorderDelta('ArrowLeft')).toBe(-1);
		expect(keyboardReorderDelta('ArrowDown')).toBe(1);
		expect(keyboardReorderDelta('ArrowRight')).toBe(1);
		expect(keyboardReorderDelta('Enter')).toBe(0);
	});

	it('uses a long-press window that still allows a normal tap or swipe', () => {
		expect(LONG_PRESS_MS).toBeGreaterThanOrEqual(250);
		expect(LONG_PRESS_MS).toBeLessThanOrEqual(300);
		expect(movedBeyond(0, 4, 12)).toBe(false);
		expect(movedBeyond(0, 16, 12)).toBe(true);
	});

	it('ignores presses that do not start on an element', () => {
		expect(isSlotDragControl(null)).toBe(false);
		expect(isSlotMovementName(null)).toBe(false);
	});

	it('holds through small finger jitter, then scrolls or drags', () => {
		expect(touchHoldIntent(false, 0, 4)).toBe('hold');
		expect(touchHoldIntent(false, 0, 16)).toBe('scroll');
		expect(touchHoldIntent(true, 0, 40)).toBe('drag');
	});

	it('previews and persists a new slot order', () => {
		const slots = defaultSlots(null, ['client-a']);
		expect(previewSlotOrder(slots, 4, 1).map((slot) => slot.pattern)).toEqual([
			'lower_push',
			'core',
			'upper_push',
			'lower_pull',
			'upper_pull'
		]);
		const reordered = reorderSlots(slots, 4, 1);
		expect(reordered.map((slot) => slot.position)).toEqual([1, 2, 3, 4, 5]);
	});
});
