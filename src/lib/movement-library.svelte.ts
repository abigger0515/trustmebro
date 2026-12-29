import { listMovements } from './api';
import type { MovementRecord } from './movements';

export const movementLibrary: {
	items: MovementRecord[];
	loading: boolean;
	error: string | null;
} = $state({
	items: [],
	loading: false,
	error: null
});

export async function refreshMovements(): Promise<MovementRecord[]> {
	movementLibrary.loading = true;
	movementLibrary.error = null;
	try {
		movementLibrary.items = await listMovements();
		return movementLibrary.items;
	} catch {
		movementLibrary.error = 'load_failed';
		movementLibrary.items = [];
		return [];
	} finally {
		movementLibrary.loading = false;
	}
}
