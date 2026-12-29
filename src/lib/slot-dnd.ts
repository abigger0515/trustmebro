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
