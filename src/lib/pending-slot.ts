import type { MovementPattern, MovementRecord } from './movements';
import {
	DEFAULT_SET_COUNT,
	defaultMovementForPattern,
	emptySets,
	newSlotId,
	patternMatchesSlot,
	type SlotDraft
} from './sessions';

/** Leaf patterns for Add slot. Parent upper push/pull chips are omitted. */
export const ADD_SLOT_PATTERNS = [
	'lower_push',
	'lower_pull',
	'upper_push_horizontal',
	'upper_push_vertical',
	'upper_pull_horizontal',
	'upper_pull_vertical',
	'core',
	'carry',
	'power',
	'wl'
] as const satisfies readonly MovementPattern[];
import { compareSetLogs, describeLastResult, type SetLogRecord } from './set-logs';

export type LastPatternHint = {
	movement: MovementRecord;
	result: SetLogRecord;
};

export function movementFitsAddPattern(
	slotPattern: MovementPattern,
	movementPattern: MovementPattern
): boolean {
	if (patternMatchesSlot(slotPattern, movementPattern)) return true;
	if (slotPattern === 'upper_push_horizontal' || slotPattern === 'upper_push_vertical') {
		return movementPattern === 'upper_push';
	}
	if (slotPattern === 'upper_pull_horizontal' || slotPattern === 'upper_pull_vertical') {
		return movementPattern === 'upper_pull';
	}
	if (slotPattern === 'core') {
		return movementPattern === 'core_mcgill';
	}
	return false;
}

export function movementsForPendingPattern(
	movements: MovementRecord[],
	pattern: MovementPattern,
	includeId?: string | null
): MovementRecord[] {
	const matched = movements.filter(
		(movement) =>
			movementFitsAddPattern(pattern, movement.pattern) &&
			((movement.active && !movement.hidden) || movement.id === includeId)
	);
	if (includeId && !matched.some((movement) => movement.id === includeId)) {
		const current = movements.find((movement) => movement.id === includeId);
		if (current) return [current, ...matched];
	}
	return matched.sort((a, b) => a.name_en.localeCompare(b.name_en));
}

export function lastPatternResult(options: {
	logs: SetLogRecord[];
	movements: MovementRecord[];
	clientId: string;
	pattern: MovementPattern;
}): LastPatternHint | null {
	const { logs, movements, clientId, pattern } = options;
	if (!clientId) return null;
	const byId = new Map(movements.map((movement) => [movement.id, movement]));
	const matches = logs
		.filter((log) => {
			if (log.client_id !== clientId) return false;
			const movement = byId.get(log.movement_id);
			return Boolean(movement && movementFitsAddPattern(pattern, movement.pattern));
		})
		.sort(compareSetLogs);
	const result = matches[0];
	if (!result) return null;
	const movement = byId.get(result.movement_id);
	if (!movement) return null;
	return { movement, result };
}

export function formatLastPatternLoad(result: SetLogRecord): string {
	const described = describeLastResult(result);
	if (described.empty) return '';
	if (result.load_type === 'kg') {
		return described.load ? `${described.load}kg` : '';
	}
	if (result.load_type === 'time') {
		return described.load ? `${described.load}s` : '';
	}
	return described.load;
}

export function pendingSlotBlocksPlan(pendingIds: Iterable<string>): boolean {
	for (const _id of pendingIds) return true;
	return false;
}

export function createPendingSlot(options: {
	pattern: MovementPattern;
	participantIds: string[];
	position: number;
}): SlotDraft {
	const { pattern, participantIds, position } = options;
	return {
		id: newSlotId(),
		position,
		pattern,
		movement_id: null,
		set_count: DEFAULT_SET_COUNT,
		participants: participantIds.map((client_id) => ({
			client_id,
			movement_id: null,
			contraindication_decision: 'none' as const,
			sets: emptySets(DEFAULT_SET_COUNT)
		}))
	};
}

export function defaultMovementForPendingSlot(
	pattern: MovementPattern,
	movements: MovementRecord[]
): MovementRecord | null {
	return defaultMovementForPattern(pattern, movements);
}
