import type { LoadType, MovementRecord } from './movements';
import {
	effectiveMovementId,
	formatOptionalNumber,
	parseOptionalNumber,
	type ParticipantSlotRecord,
	type PlannedSetRecord,
	type SessionParticipantRecord,
	type SessionRecord,
	type SessionSlotRecord
} from './sessions';

export const SYNC_STATUSES = ['local', 'pending', 'synced', 'conflict'] as const;
export const AUTHOR_KINDS = ['coach', 'client'] as const;
export const LOGGING_OPERATIONS = [
	'start_session',
	'swap_movement',
	'upsert_set',
	'resolve_conflict'
] as const;
export const COMMON_BANDS = [
	'Y',
	'O',
	'Yellow',
	'Orange',
	'Red',
	'Green',
	'Blue',
	'Black'
] as const;

export type SyncStatus = (typeof SYNC_STATUSES)[number];
export type AuthorKind = (typeof AUTHOR_KINDS)[number];
export type LoggingOperationKind = (typeof LOGGING_OPERATIONS)[number];

export type SetDraftValues = {
	movement_id: string;
	load_type: LoadType;
	load_kg: number | null;
	band_label: string | null;
	duration_seconds: number | null;
	reps: number | null;
	rpe: number | null;
	notes: string;
	completed: boolean;
};

export type SetDraftRecord = SetDraftValues & {
	id: string;
	coach_id: string;
	session_id: string;
	participant_id: string;
	client_id: string;
	slot_id: string;
	set_number: number;
	version: number;
	author_profile_id: string | null;
	author_kind: AuthorKind;
	created_at: string;
	updated_at: string;
};

export type LoggingSlotRecord = {
	id: string;
	coach_id: string;
	session_id: string;
	participant_id: string;
	slot_id: string;
	movement_id: string | null;
	version: number;
	created_at: string;
	updated_at: string;
};

export type SetDraftConflictRecord = {
	id: string;
	coach_id: string;
	set_draft_id: string;
	current_payload: Record<string, unknown>;
	incoming_payload: Record<string, unknown>;
	status: 'open' | 'resolved';
	created_at: string;
};

export type LocalSetDraft = SetDraftValues & {
	key: string;
	session_id: string;
	participant_id: string;
	client_id: string;
	slot_id: string;
	set_number: number;
	version: number;
	server_id: string | null;
	sync_status: SyncStatus;
	dirty: boolean;
	prefilled: boolean;
};

export type LocalLoggingSlot = {
	session_id: string;
	participant_id: string;
	slot_id: string;
	movement_id: string | null;
	version: number;
};

export type LocalConflict = {
	id: string;
	session_id: string;
	set_key: string;
	current: SetDraftValues;
	incoming: SetDraftValues;
	status: 'open' | 'resolved';
};

export type QueuedOperation = {
	idempotency_key: string;
	session_id: string;
	operation_kind: LoggingOperationKind;
	payload: Record<string, unknown>;
	base_version: number;
	created_at: string;
};

export type CachedMovement = Pick<
	MovementRecord,
	'id' | 'name_en' | 'name_zh' | 'pattern' | 'load_type' | 'active' | 'aliases'
>;

export type SessionLogSnapshot = {
	session: SessionRecord;
	participants: Array<SessionParticipantRecord & { display_name: string }>;
	slots: SessionSlotRecord[];
	participant_slots: ParticipantSlotRecord[];
	planned_sets: PlannedSetRecord[];
	movements: CachedMovement[];
	cached_at: string;
};

export type LoggingSessionState = {
	snapshot: SessionLogSnapshot;
	drafts: LocalSetDraft[];
	logging_slots: LocalLoggingSlot[];
	conflicts: LocalConflict[];
};

export function setDraftKey(participantId: string, slotId: string, setNumber: number): string {
	return `${participantId}:${slotId}:${setNumber}`;
}

export function plannedMovementId(
	slot: Pick<SessionSlotRecord, 'movement_id'>,
	participantSlot: Pick<ParticipantSlotRecord, 'movement_id'> | undefined
): string | null {
	return effectiveMovementId(slot.movement_id, participantSlot?.movement_id ?? null);
}

export function participantsForSlot(
	snapshot: SessionLogSnapshot,
	slotId: string
): SessionLogSnapshot['participants'] {
	const assigned = new Set<string>();
	for (const row of snapshot.participant_slots) {
		if (row.slot_id === slotId) assigned.add(row.participant_id);
	}
	for (const row of snapshot.planned_sets) {
		if (row.slot_id === slotId) assigned.add(row.participant_id);
	}
	if (assigned.size === 0) return snapshot.participants;
	return snapshot.participants.filter((participant) => assigned.has(participant.id));
}

export function plannedSetFor(
	snapshot: SessionLogSnapshot,
	participantId: string,
	slotId: string,
	setNumber: number
): PlannedSetRecord | undefined {
	return snapshot.planned_sets.find(
		(row) =>
			row.participant_id === participantId && row.slot_id === slotId && row.set_number === setNumber
	);
}

export function describePlannedSet(
	planned: PlannedSetRecord | undefined,
	loadType: LoadType
): string {
	if (!planned) return '';
	const reps = formatOptionalNumber(planned.reps);
	if (loadType === 'band') return `${planned.band_label ?? ''} × ${reps}`.trim();
	if (loadType === 'time')
		return `${formatOptionalNumber(planned.duration_seconds)} × ${reps}`.trim();
	if (loadType === 'BW') {
		const extra = planned.load_kg && planned.load_kg !== 0 ? `+${planned.load_kg}` : '';
		return `BW${extra} × ${reps}`.trim();
	}
	return `${formatOptionalNumber(planned.load_kg)} × ${reps}`.trim();
}

export function actualMovementId(
	slot: Pick<SessionSlotRecord, 'id' | 'movement_id'>,
	participantId: string,
	participantSlot: Pick<ParticipantSlotRecord, 'movement_id'> | undefined,
	loggingSlots: LocalLoggingSlot[]
): string | null {
	const swapped = loggingSlots.find(
		(row) => row.participant_id === participantId && row.slot_id === slot.id
	);
	if (swapped?.movement_id) return swapped.movement_id;
	return plannedMovementId(slot, participantSlot);
}

export function movementLoadType(movements: CachedMovement[], movementId: string | null): LoadType {
	return movements.find((movement) => movement.id === movementId)?.load_type ?? 'kg';
}

export function prefillFromPlan(
	planned: PlannedSetRecord | undefined,
	loadType: LoadType,
	movementId: string
): SetDraftValues {
	const bodyweight = loadType === 'BW';
	return {
		movement_id: movementId,
		load_type: loadType,
		load_kg: bodyweight ? (planned?.load_kg ?? 0) : (planned?.load_kg ?? null),
		band_label: planned?.band_label ?? null,
		duration_seconds: planned?.duration_seconds ?? null,
		reps: planned?.reps ?? null,
		rpe: null,
		notes: '',
		completed: false
	};
}

export function isCompletedSet(draft: Pick<LocalSetDraft, 'completed'>): boolean {
	return draft.completed;
}

export function confirmSet(draft: LocalSetDraft): LocalSetDraft {
	return {
		...draft,
		completed: true,
		dirty: true,
		prefilled: false,
		sync_status: draft.sync_status === 'conflict' ? 'conflict' : 'local'
	};
}

export function editSet(draft: LocalSetDraft, patch: Partial<SetDraftValues>): LocalSetDraft {
	return {
		...draft,
		...patch,
		dirty: true,
		prefilled: false,
		sync_status: draft.sync_status === 'conflict' ? 'conflict' : 'local'
	};
}

export function valuesFromDraft(draft: SetDraftValues): SetDraftValues {
	return {
		movement_id: draft.movement_id,
		load_type: draft.load_type,
		load_kg: draft.load_kg,
		band_label: draft.band_label,
		duration_seconds: draft.duration_seconds,
		reps: draft.reps,
		rpe: draft.rpe,
		notes: draft.notes,
		completed: draft.completed
	};
}

export function sameSetValues(a: SetDraftValues, b: SetDraftValues): boolean {
	return (
		a.movement_id === b.movement_id &&
		a.load_type === b.load_type &&
		a.load_kg === b.load_kg &&
		a.band_label === b.band_label &&
		a.duration_seconds === b.duration_seconds &&
		a.reps === b.reps &&
		a.rpe === b.rpe &&
		a.notes === b.notes &&
		a.completed === b.completed
	);
}

export function detectSetConflict(options: {
	baseVersion: number;
	serverVersion: number;
	local: SetDraftValues;
	server: SetDraftValues;
}): boolean {
	if (options.baseVersion === options.serverVersion) return false;
	return !sameSetValues(options.local, options.server);
}

export function applyRemoteDraft(
	local: LocalSetDraft | undefined,
	remote: SetDraftRecord
): LocalSetDraft {
	const key = setDraftKey(remote.participant_id, remote.slot_id, remote.set_number);
	if (local?.dirty && local.version !== remote.version && !sameSetValues(local, remote)) {
		return {
			...local,
			sync_status: 'conflict'
		};
	}
	if (local?.dirty && local.version === remote.version) {
		return local;
	}
	return {
		key,
		session_id: remote.session_id,
		participant_id: remote.participant_id,
		client_id: remote.client_id,
		slot_id: remote.slot_id,
		set_number: remote.set_number,
		movement_id: remote.movement_id,
		load_type: remote.load_type,
		load_kg: remote.load_kg,
		band_label: remote.band_label,
		duration_seconds: remote.duration_seconds,
		reps: remote.reps,
		rpe: remote.rpe,
		notes: remote.notes,
		completed: remote.completed,
		version: remote.version,
		server_id: remote.id,
		sync_status: 'synced',
		dirty: false,
		prefilled: false
	};
}

export function hydrateDrafts(state: {
	snapshot: SessionLogSnapshot;
	existing: LocalSetDraft[];
	loggingSlots: LocalLoggingSlot[];
}): LocalSetDraft[] {
	const byKey = new Map(state.existing.map((draft) => [draft.key, draft]));
	const next: LocalSetDraft[] = [];
	for (const slot of state.snapshot.slots) {
		for (const participant of participantsForSlot(state.snapshot, slot.id)) {
			const participantSlot = state.snapshot.participant_slots.find(
				(row) => row.participant_id === participant.id && row.slot_id === slot.id
			);
			const movementId = actualMovementId(
				slot,
				participant.id,
				participantSlot,
				state.loggingSlots
			);
			if (!movementId) continue;
			const loadType = movementLoadType(state.snapshot.movements, movementId);
			for (let setNumber = 1; setNumber <= slot.set_count; setNumber += 1) {
				const key = setDraftKey(participant.id, slot.id, setNumber);
				const existing = byKey.get(key);
				if (existing) {
					next.push(
						existing.completed || existing.dirty
							? existing
							: {
									...existing,
									movement_id: movementId,
									load_type: loadType
								}
					);
					continue;
				}
				const planned = state.snapshot.planned_sets.find(
					(row) =>
						row.participant_id === participant.id &&
						row.slot_id === slot.id &&
						row.set_number === setNumber
				);
				next.push({
					key,
					session_id: state.snapshot.session.id,
					participant_id: participant.id,
					client_id: participant.client_id,
					slot_id: slot.id,
					set_number: setNumber,
					...prefillFromPlan(planned, loadType, movementId),
					version: 0,
					server_id: null,
					sync_status: 'local',
					dirty: false,
					prefilled: true
				});
			}
		}
	}
	return next;
}

export function swapLoggingMovement(
	drafts: LocalSetDraft[],
	loggingSlots: LocalLoggingSlot[],
	options: {
		sessionId: string;
		participantId: string;
		slotId: string;
		movementId: string;
		loadType: LoadType;
	}
): { drafts: LocalSetDraft[]; logging_slots: LocalLoggingSlot[] } {
	const logging_slots = [
		...loggingSlots.filter(
			(row) => !(row.participant_id === options.participantId && row.slot_id === options.slotId)
		),
		{
			session_id: options.sessionId,
			participant_id: options.participantId,
			slot_id: options.slotId,
			movement_id: options.movementId,
			version:
				(loggingSlots.find(
					(row) => row.participant_id === options.participantId && row.slot_id === options.slotId
				)?.version ?? 0) + 1
		}
	];
	return {
		logging_slots,
		drafts: drafts.map((draft) => {
			if (
				draft.participant_id !== options.participantId ||
				draft.slot_id !== options.slotId ||
				draft.completed
			) {
				return draft;
			}
			return {
				...draft,
				movement_id: options.movementId,
				load_type: options.loadType,
				load_kg: options.loadType === 'BW' ? (draft.load_kg ?? 0) : draft.load_kg,
				dirty: draft.dirty,
				prefilled: draft.prefilled
			};
		})
	};
}

export function parseDraftNumber(value: string): number | null {
	return parseOptionalNumber(value);
}

export function formatDraftNumber(value: number | null | undefined): string {
	return formatOptionalNumber(value);
}

export function displayLoad(
	draft: Pick<SetDraftValues, 'load_type' | 'load_kg' | 'band_label' | 'duration_seconds'>
): string {
	if (draft.load_type === 'band') return draft.band_label ?? '';
	if (draft.load_type === 'time') return formatDraftNumber(draft.duration_seconds);
	if (draft.load_type === 'BW') {
		return draft.load_kg && draft.load_kg !== 0 ? `BW+${draft.load_kg}` : 'BW';
	}
	return formatDraftNumber(draft.load_kg);
}

export function payloadFromDraft(draft: LocalSetDraft): Record<string, unknown> {
	return {
		participant_id: draft.participant_id,
		slot_id: draft.slot_id,
		set_number: draft.set_number,
		movement_id: draft.movement_id,
		load_type: draft.load_type,
		load_kg: draft.load_kg,
		band_label: draft.band_label,
		duration_seconds: draft.duration_seconds,
		reps: draft.reps,
		rpe: draft.rpe,
		notes: draft.notes,
		completed: draft.completed,
		author_kind: 'coach'
	};
}

export function asText(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

export function valuesFromPayload(payload: Record<string, unknown>): SetDraftValues {
	return {
		movement_id: asText(payload.movement_id),
		load_type: (payload.load_type as LoadType) ?? 'kg',
		load_kg: asNullableNumber(payload.load_kg),
		band_label: asText(payload.band_label) || null,
		duration_seconds: asNullableNumber(payload.duration_seconds),
		reps: asNullableNumber(payload.reps),
		rpe: asNullableNumber(payload.rpe),
		notes: typeof payload.notes === 'string' ? payload.notes : '',
		completed: Boolean(payload.completed)
	};
}

export function asNullableNumber(value: unknown): number | null {
	if (value === null || value === undefined || value === '') return null;
	const parsed = typeof value === 'number' ? value : Number(value);
	return Number.isFinite(parsed) ? parsed : null;
}

export function sessionSyncStatus(
	drafts: LocalSetDraft[],
	conflicts: LocalConflict[],
	pendingCount: number
): SyncStatus {
	if (conflicts.some((conflict) => conflict.status === 'open')) return 'conflict';
	if (pendingCount > 0 || drafts.some((draft) => draft.sync_status === 'pending')) return 'pending';
	if (drafts.some((draft) => draft.dirty)) return 'local';
	return 'synced';
}

export function queueHasUnsynced(queue: QueuedOperation[]): boolean {
	return queue.length > 0;
}

export function isolateCacheByUser<T extends { user_id: string }>(rows: T[], userId: string): T[] {
	return rows.filter((row) => row.user_id === userId);
}

export function nextAthleteId(participantIds: string[], currentId: string): string {
	if (participantIds.length === 0) return currentId;
	const index = participantIds.indexOf(currentId);
	return participantIds[(index + 1) % participantIds.length] ?? participantIds[0];
}

export function collapsedSetLabel(
	draft: Pick<SetDraftValues, 'load_type' | 'load_kg' | 'band_label' | 'duration_seconds' | 'reps'>
): string {
	const load = displayLoad(draft) || '—';
	const reps = formatDraftNumber(draft.reps) || '—';
	return `${load}×${reps} ✓`;
}

export function stepNumeric(value: number | null, delta: number, min = 0): number {
	const next = (value ?? 0) + delta;
	const rounded = Math.round(next * 100) / 100;
	return rounded < min ? min : rounded;
}

export function prefillFollowingSets(
	drafts: LocalSetDraft[],
	completed: LocalSetDraft
): LocalSetDraft[] {
	return drafts.map((draft) => {
		if (
			draft.participant_id !== completed.participant_id ||
			draft.slot_id !== completed.slot_id ||
			draft.set_number <= completed.set_number ||
			draft.completed ||
			draft.dirty
		) {
			return draft;
		}
		return {
			...draft,
			load_kg: completed.load_kg,
			band_label: completed.band_label,
			duration_seconds: completed.duration_seconds,
			reps: completed.reps,
			prefilled: true
		};
	});
}

export function nextIncompleteSet(
	drafts: LocalSetDraft[],
	participantId: string,
	slotId: string
): LocalSetDraft | null {
	return (
		drafts
			.filter(
				(draft) =>
					draft.participant_id === participantId && draft.slot_id === slotId && !draft.completed
			)
			.sort((a, b) => a.set_number - b.set_number)[0] ?? null
	);
}

export function nextGroupFocus(options: {
	participantIds: string[];
	drafts: LocalSetDraft[];
	slotId: string;
	currentParticipantId: string;
}): { participantId: string; setNumber: number } | null {
	const { participantIds, drafts, slotId, currentParticipantId } = options;
	if (participantIds.length === 0) return null;
	const start = Math.max(0, participantIds.indexOf(currentParticipantId));
	for (let offset = 1; offset <= participantIds.length; offset += 1) {
		const participantId = participantIds[(start + offset) % participantIds.length];
		if (!participantId) continue;
		const next = nextIncompleteSet(drafts, participantId, slotId);
		if (next) return { participantId, setNumber: next.set_number };
	}
	return null;
}
