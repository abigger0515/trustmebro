export const LONG_PRESS_MS = 280;
export const MOUSE_DRAG_THRESHOLD_PX = 8;
export const TOUCH_SCROLL_CANCEL_PX = 12;

const CONTROL_SELECTOR = 'input, select, textarea, button, a, label';

export function slotIndexFromPoint(
	x: number,
	y: number,
	root: ParentNode = document
): number | null {
	const node = document.elementFromPoint(x, y);
	const card = node?.closest('[data-slot-index]');
	if (!card || !root.contains(card)) return null;
	const value = Number((card as HTMLElement).dataset.slotIndex);
	return Number.isInteger(value) ? value : null;
}

export function keyboardReorderDelta(key: string): -1 | 0 | 1 {
	if (key === 'ArrowUp' || key === 'ArrowLeft') return -1;
	if (key === 'ArrowDown' || key === 'ArrowRight') return 1;
	return 0;
}

export function isSlotMovementName(target: EventTarget | null): boolean {
	if (!target || typeof (target as Element).closest !== 'function') return false;
	return Boolean((target as Element).closest('.slot-movement-name'));
}

export function isSlotDragControl(target: EventTarget | null): boolean {
	if (!target || typeof (target as Element).closest !== 'function') return false;
	if (isSlotMovementName(target)) return false;
	return Boolean((target as Element).closest(CONTROL_SELECTOR));
}

export function movedBeyond(dx: number, dy: number, threshold: number): boolean {
	return Math.hypot(dx, dy) > threshold;
}

export function touchHoldIntent(
	dragging: boolean,
	dx: number,
	dy: number,
	threshold = TOUCH_SCROLL_CANCEL_PX
): 'drag' | 'scroll' | 'hold' {
	if (dragging) return 'drag';
	if (movedBeyond(dx, dy, threshold)) return 'scroll';
	return 'hold';
}

export function previewSlotOrder<T>(slots: T[], from: number, to: number): T[] {
	if (from === to || from < 0 || to < 0 || from >= slots.length || to >= slots.length) {
		return slots;
	}
	const next = [...slots];
	const [moved] = next.splice(from, 1);
	next.splice(to, 0, moved);
	return next;
}
