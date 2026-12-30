import { applyLoggingOperation, listLoggingState } from './api';
import {
	applyRemoteDraft,
	asNullableNumber,
	asText,
	hydrateDrafts,
	payloadFromDraft,
	sessionSyncStatus,
	setDraftKey,
	valuesFromPayload,
	type LocalConflict,
	type LocalSetDraft,
	type LoggingSessionState,
	type QueuedOperation,
	type SessionLogSnapshot,
	type SetDraftRecord,
	type SyncStatus
} from './logging';
import { getLoggingStore } from './logging-store';

export type SyncTransport = {
	apply: typeof applyLoggingOperation;
	list: typeof listLoggingState;
};

const defaultTransport: SyncTransport = {
	apply: applyLoggingOperation,
	list: listLoggingState
};

export async function persistSessionState(
	userId: string,
	state: LoggingSessionState
): Promise<void> {
	const store = getLoggingStore();
	await store.saveSnapshot(userId, state.snapshot);
	await store.saveDrafts(userId, state.snapshot.session.id, state.drafts);
	await store.saveLoggingSlots(userId, state.snapshot.session.id, state.logging_slots);
	await store.saveConflicts(userId, state.snapshot.session.id, state.conflicts);
}

export async function loadCachedSession(
	userId: string,
	sessionId: string
): Promise<LoggingSessionState | null> {
	const data = await getLoggingStore().load(userId);
	const snapshot = data.snapshots.find((row) => row.session.id === sessionId);
	if (!snapshot) return null;
	const logging_slots = data.logging_slots.filter((row) => row.session_id === sessionId);
	const existing = data.drafts.filter((row) => row.session_id === sessionId);
	return {
		snapshot,
		logging_slots,
		drafts: hydrateDrafts({ snapshot, existing, loggingSlots: logging_slots }),
		conflicts: data.conflicts.filter((row) => row.session_id === sessionId)
	};
}

export async function queueOperation(userId: string, operation: QueuedOperation): Promise<void> {
	await getLoggingStore().enqueue(userId, operation);
}

export async function pendingOperations(userId: string): Promise<QueuedOperation[]> {
	const data = await getLoggingStore().load(userId);
	return data.queue;
}

export async function hasUnsyncedLogging(userId: string): Promise<boolean> {
	const data = await getLoggingStore().load(userId);
	return (
		data.queue.length > 0 ||
		data.drafts.some((draft) => draft.dirty) ||
		data.conflicts.some((conflict) => conflict.status === 'open')
	);
}

export async function clearLoggingCache(userId?: string): Promise<void> {
	const store = getLoggingStore();
	if (userId) await store.clearUser(userId);
	else await store.clearAll();
}

function mergeRemoteDrafts(
	local: LocalSetDraft[],
	remote: SetDraftRecord[],
	conflicts: LocalConflict[]
): { drafts: LocalSetDraft[]; conflicts: LocalConflict[] } {
	const byKey = new Map(local.map((draft) => [draft.key, draft]));
	const nextConflicts = [...conflicts];
	for (const row of remote) {
		const key = setDraftKey(row.participant_id, row.slot_id, row.set_number);
		const merged = applyRemoteDraft(byKey.get(key), row);
		byKey.set(key, merged);
		if (merged.sync_status === 'conflict') {
			const current = local.find((draft) => draft.key === key);
			if (
				current &&
				!nextConflicts.some((conflict) => conflict.set_key === key && conflict.status === 'open')
			) {
				nextConflicts.push({
					id: `local-${key}-${row.version}`,
					session_id: row.session_id,
					set_key: key,
					current: current,
					incoming: row,
					status: 'open'
				});
			}
		}
	}
	return { drafts: [...byKey.values()], conflicts: nextConflicts };
}

export async function refreshFromServer(
	userId: string,
	state: LoggingSessionState,
	transport: SyncTransport = defaultTransport
): Promise<LoggingSessionState> {
	const remote = await transport.list(state.snapshot.session.id);
	const merged = mergeRemoteDrafts(state.drafts, remote.drafts, [
		...state.conflicts.filter(
			(conflict) => conflict.status === 'open' && conflict.id.startsWith('local-')
		),
		...remote.conflicts.map((conflict) => ({
			id: conflict.id,
			session_id: state.snapshot.session.id,
			set_key:
				state.drafts.find((draft) => draft.server_id === conflict.set_draft_id)?.key ??
				conflict.set_draft_id,
			current: valuesFromPayload(conflict.current_payload),
			incoming: valuesFromPayload(conflict.incoming_payload),
			status: conflict.status
		}))
	]);
	const next: LoggingSessionState = {
		snapshot: state.snapshot,
		logging_slots: remote.logging_slots.map((slot) => ({
			session_id: slot.session_id,
			participant_id: slot.participant_id,
			slot_id: slot.slot_id,
			movement_id: slot.movement_id,
			version: slot.version
		})),
		drafts: hydrateDrafts({
			snapshot: state.snapshot,
			existing: merged.drafts,
			loggingSlots: remote.logging_slots.map((slot) => ({
				session_id: slot.session_id,
				participant_id: slot.participant_id,
				slot_id: slot.slot_id,
				movement_id: slot.movement_id,
				version: slot.version
			}))
		}),
		conflicts: merged.conflicts
	};
	await persistSessionState(userId, next);
	return next;
}

export async function flushLoggingQueue(
	userId: string,
	state: LoggingSessionState,
	transport: SyncTransport = defaultTransport
): Promise<LoggingSessionState> {
	const store = getLoggingStore();
	const queued = (await store.load(userId)).queue.filter(
		(item) => item.session_id === state.snapshot.session.id
	);
	let drafts: LocalSetDraft[] = state.drafts.map((draft) =>
		draft.dirty || queued.length > 0
			? { ...draft, sync_status: draft.sync_status === 'conflict' ? 'conflict' : draft.sync_status }
			: draft
	);
	let conflicts: LocalConflict[] = [...state.conflicts];
	let logging_slots = [...state.logging_slots];

	for (const operation of queued) {
		drafts = drafts.map((draft) =>
			draft.dirty ? { ...draft, sync_status: 'pending' as const } : draft
		);
		try {
			const result = await transport.apply({
				idempotency_key: operation.idempotency_key,
				session_id: operation.session_id,
				operation_kind: operation.operation_kind,
				payload: operation.payload,
				base_version: operation.base_version
			});
			await store.dequeue(userId, operation.idempotency_key);
			if (result.status === 'conflict' && result.draft && result.conflict) {
				const key = setDraftKey(
					asText(result.draft.participant_id),
					asText(result.draft.slot_id),
					Number(result.draft.set_number)
				);
				drafts = drafts.map((draft) =>
					draft.key === key
						? {
								...draft,
								version: Number(result.draft?.version ?? draft.version),
								server_id: asText(result.draft?.id) || draft.server_id,
								sync_status: 'conflict',
								dirty: true
							}
						: draft
				);
				conflicts = [
					...conflicts.filter((conflict) => conflict.id !== result.conflict?.id),
					{
						id: asText(result.conflict.id),
						session_id: operation.session_id,
						set_key: key,
						current: valuesFromPayload(result.conflict.current_payload),
						incoming: valuesFromPayload(result.conflict.incoming_payload),
						status: 'open'
					}
				];
			} else if (result.draft) {
				const remote = result.draft;
				const key = setDraftKey(
					asText(remote.participant_id),
					asText(remote.slot_id),
					Number(remote.set_number)
				);
				drafts = drafts.map((draft) =>
					draft.key === key
						? {
								...draft,
								movement_id: asText(remote.movement_id),
								load_type: remote.load_type as LocalSetDraft['load_type'],
								load_kg: asNullableNumber(remote.load_kg),
								band_label: asText(remote.band_label) || null,
								duration_seconds: asNullableNumber(remote.duration_seconds),
								reps: asNullableNumber(remote.reps),
								rpe: asNullableNumber(remote.rpe),
								notes: typeof remote.notes === 'string' ? remote.notes : '',
								completed: Boolean(remote.completed),
								version: Number(remote.version ?? draft.version),
								server_id: asText(remote.id),
								sync_status: 'synced',
								dirty: false,
								prefilled: false
							}
						: draft
				);
			}
			if (result.logging_slot) {
				const slot = result.logging_slot;
				logging_slots = [
					...logging_slots.filter(
						(row) =>
							!(
								row.participant_id === asText(slot.participant_id) &&
								row.slot_id === asText(slot.slot_id)
							)
					),
					{
						session_id: operation.session_id,
						participant_id: asText(slot.participant_id),
						slot_id: asText(slot.slot_id),
						movement_id: asText(slot.movement_id) || null,
						version: Number(slot.version ?? 1)
					}
				];
			}
			if (operation.operation_kind === 'resolve_conflict') {
				const conflictId = asText(operation.payload.conflict_id);
				conflicts = conflicts.map((conflict) =>
					conflict.id === conflictId ? { ...conflict, status: 'resolved' } : conflict
				);
			}
		} catch {
			drafts = drafts.map((draft) =>
				draft.dirty ? { ...draft, sync_status: 'local' as const } : draft
			);
			break;
		}
	}

	const next = { snapshot: state.snapshot, drafts, logging_slots, conflicts };
	await persistSessionState(userId, next);
	return next;
}

export function currentSyncStatus(state: LoggingSessionState, pendingCount: number): SyncStatus {
	return sessionSyncStatus(state.drafts, state.conflicts, pendingCount);
}

export function startSessionOperation(sessionId: string): QueuedOperation {
	return {
		idempotency_key: crypto.randomUUID(),
		session_id: sessionId,
		operation_kind: 'start_session',
		payload: {},
		base_version: 0,
		created_at: new Date().toISOString()
	};
}

export function swapOperation(
	sessionId: string,
	participantId: string,
	slotId: string,
	movementId: string
): QueuedOperation {
	return {
		idempotency_key: crypto.randomUUID(),
		session_id: sessionId,
		operation_kind: 'swap_movement',
		payload: {
			participant_id: participantId,
			slot_id: slotId,
			movement_id: movementId,
			author_kind: 'coach'
		},
		base_version: 0,
		created_at: new Date().toISOString()
	};
}

export function upsertSetOperation(draft: LocalSetDraft): QueuedOperation {
	return {
		idempotency_key: crypto.randomUUID(),
		session_id: draft.session_id,
		operation_kind: 'upsert_set',
		payload: payloadFromDraft(draft),
		base_version: draft.version,
		created_at: new Date().toISOString()
	};
}

export function resolveConflictOperation(
	sessionId: string,
	conflictId: string,
	keep: 'current' | 'incoming'
): QueuedOperation {
	return {
		idempotency_key: crypto.randomUUID(),
		session_id: sessionId,
		operation_kind: 'resolve_conflict',
		payload: { conflict_id: conflictId, keep, author_kind: 'coach' },
		base_version: 0,
		created_at: new Date().toISOString()
	};
}

export async function cacheTodaySnapshots(
	userId: string,
	snapshots: SessionLogSnapshot[]
): Promise<void> {
	const store = getLoggingStore();
	for (const snapshot of snapshots) {
		await store.saveSnapshot(userId, snapshot);
	}
}
