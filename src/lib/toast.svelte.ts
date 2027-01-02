export type UndoToast = {
	message: string;
	undoLabel: string;
	onUndo: () => void | Promise<void>;
};

export const toastState = $state<{ current: UndoToast | null }>({ current: null });

let timer: ReturnType<typeof setTimeout> | null = null;

export function showUndoToast(toast: UndoToast, ms = 8000) {
	toastState.current = toast;
	if (timer) clearTimeout(timer);
	timer = setTimeout(() => {
		toastState.current = null;
		timer = null;
	}, ms);
}

export function clearToast() {
	toastState.current = null;
	if (timer) {
		clearTimeout(timer);
		timer = null;
	}
}
