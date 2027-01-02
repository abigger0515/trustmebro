import type { MovementPattern, MovementRecord } from './movements';
import { patternMatchesSlot } from './sessions';
import { compareSetLogs, type SetLogRecord } from './set-logs';

export type SwapCandidate = {
	movement: MovementRecord;
	lastUsedByClient: Record<string, string | null>;
	sortDate: string | null;
};

export function lastUsedOn(
	logs: SetLogRecord[],
	clientId: string,
	movementId: string
): string | null {
	const matches = logs
		.filter((log) => log.client_id === clientId && log.movement_id === movementId)
		.sort(compareSetLogs);
	return matches[0]?.performed_on ?? null;
}

export function swapCandidates(options: {
	movements: MovementRecord[];
	pattern: MovementPattern;
	clientIds: string[];
	logs: SetLogRecord[];
	includeId?: string | null;
}): SwapCandidate[] {
	const { movements, pattern, clientIds, logs, includeId } = options;
	const pool = movements.filter(
		(movement) =>
			((movement.active && !movement.hidden) || movement.id === includeId) &&
			(patternMatchesSlot(pattern, movement.pattern) || movement.id === includeId)
	);
	const candidates = pool.map((movement) => {
		const lastUsedByClient: Record<string, string | null> = {};
		for (const clientId of clientIds) {
			lastUsedByClient[clientId] = lastUsedOn(logs, clientId, movement.id);
		}
		const dates = Object.values(lastUsedByClient).filter((value): value is string =>
			Boolean(value)
		);
		const sortDate = dates.length === 0 ? null : dates.sort()[0];
		return { movement, lastUsedByClient, sortDate };
	});
	return candidates.sort((a, b) => {
		if (a.sortDate === null && b.sortDate !== null) return -1;
		if (a.sortDate !== null && b.sortDate === null) return 1;
		if (a.sortDate && b.sortDate && a.sortDate !== b.sortDate) {
			return a.sortDate < b.sortDate ? -1 : 1;
		}
		return a.movement.name_en.localeCompare(b.movement.name_en);
	});
}
