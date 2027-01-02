import type { LoadType, MovementPattern, MovementRecord } from './movements';
import { MOVEMENT_PATTERNS } from './movements';

export const SESSION_TYPES = ['one_to_one', 'group', 'homework'] as const;
export const SESSION_STATUSES = ['planned', 'in_progress', 'finished'] as const;
export const SESSION_PLAN_STATES = ['draft', 'confirmed'] as const;
export const SESSION_CREATORS = ['coach', 'agent'] as const;
export const CONTRAINDICATION_DECISIONS = ['none', 'substituted', 'kept'] as const;
export const DEFAULT_SESSION_MINUTES = 60;
export const DEFAULT_SET_COUNT = 3;
export const DEADLIFT_SET_COUNT = 1;

export type SessionType = (typeof SESSION_TYPES)[number];
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export type SessionPlanState = (typeof SESSION_PLAN_STATES)[number];
export type SessionCreator = (typeof SESSION_CREATORS)[number];
export type ContraindicationDecision = (typeof CONTRAINDICATION_DECISIONS)[number];

export type SessionRecord = {
	id: string;
	coach_id: string;
	performed_on: string;
	session_type: SessionType;
	status: SessionStatus;
	plan_state: SessionPlanState;
	created_by_kind: SessionCreator;
	duration_minutes: number;
	notes: string;
	created_at: string;
	updated_at: string;
};

export type SessionParticipantRecord = {
	id: string;
	coach_id: string;
	session_id: string;
	client_id: string;
	created_at: string;
};

export type SessionSlotRecord = {
	id: string;
	coach_id: string;
	session_id: string;
	position: number;
	pattern: MovementPattern;
	movement_id: string | null;
	set_count: number;
	created_at: string;
	updated_at: string;
};

export type ParticipantSlotRecord = {
	id: string;
	coach_id: string;
	session_id: string;
	participant_id: string;
	slot_id: string;
	movement_id: string | null;
	contraindication_decision: ContraindicationDecision;
	created_at: string;
	updated_at: string;
};

export type PlannedSetRecord = {
	id: string;
	coach_id: string;
	session_id: string;
	participant_id: string;
	slot_id: string;
	set_number: number;
	load_kg: number | null;
	band_label: string | null;
	duration_seconds: number | null;
	reps: number | null;
	created_at: string;
	updated_at: string;
};

export type PlannedSetDraft = {
	set_number: number;
	load_kg: string;
	band_label: string;
	duration_seconds: string;
	reps: string;
};

export type ParticipantSlotDraft = {
	client_id: string;
	movement_id: string | null;
	contraindication_decision: ContraindicationDecision;
	sets: PlannedSetDraft[];
};

export type SlotDraft = {
	id: string;
	position: number;
	pattern: MovementPattern;
	movement_id: string | null;
	set_count: number;
	participants: ParticipantSlotDraft[];
};

export type SessionDraft = {
	performed_on: string;
	session_type: SessionType;
	plan_state: SessionPlanState;
	created_by_kind: SessionCreator;
	duration_minutes: number;
	notes: string;
	participant_ids: string[];
	slots: SlotDraft[];
};

export function isConfirmedSession(session: Pick<SessionRecord, 'plan_state'>): boolean {
	return session.plan_state === 'confirmed';
}

export function confirmedSessionsForDay(
	sessions: SessionRecord[],
	performedOn: string
): SessionRecord[] {
	return sessions.filter(
		(session) => session.performed_on === performedOn && isConfirmedSession(session)
	);
}

export function isUpperPullPattern(pattern: string | null | undefined): boolean {
	return (
		pattern === 'upper_pull' ||
		pattern === 'upper_pull_horizontal' ||
		pattern === 'upper_pull_vertical'
	);
}

export function fourthSlotPattern(
	previousFourth: string | null | undefined
): 'upper_pull' | 'power' {
	if (isUpperPullPattern(previousFourth)) return 'power';
	if (previousFourth === 'power') return 'upper_pull';
	return 'upper_pull';
}

export function defaultSlotPatterns(previousFourth: string | null | undefined): MovementPattern[] {
	return ['lower_push', 'upper_push', 'lower_pull', fourthSlotPattern(previousFourth), 'core'];
}

export function emptySetDraft(setNumber: number): PlannedSetDraft {
	return {
		set_number: setNumber,
		load_kg: '',
		band_label: '',
		duration_seconds: '',
		reps: ''
	};
}

export function emptySets(count: number): PlannedSetDraft[] {
	return Array.from({ length: count }, (_, index) => emptySetDraft(index + 1));
}

export function resizeSets(sets: PlannedSetDraft[], count: number): PlannedSetDraft[] {
	const next = sets.slice(0, count).map((set, index) => ({ ...set, set_number: index + 1 }));
	while (next.length < count) {
		const previous = next[next.length - 1];
		next.push(
			previous ? { ...previous, set_number: next.length + 1 } : emptySetDraft(next.length + 1)
		);
	}
	return next;
}

export function newSlotId(): string {
	return crypto.randomUUID();
}

export function defaultSlots(
	previousFourth: string | null | undefined,
	participantIds: string[]
): SlotDraft[] {
	return defaultSlotPatterns(previousFourth).map((pattern, index) => ({
		id: newSlotId(),
		position: index + 1,
		pattern,
		movement_id: null,
		set_count: DEFAULT_SET_COUNT,
		participants: participantIds.map((client_id) => ({
			client_id,
			movement_id: null,
			contraindication_decision: 'none' as const,
			sets: emptySets(DEFAULT_SET_COUNT)
		}))
	}));
}

export function isDeadliftMovement(
	movement: Pick<MovementRecord, 'name_en' | 'name_zh' | 'aliases' | 'tags'>
): boolean {
	const haystack = [movement.name_en, movement.name_zh, ...movement.aliases, ...movement.tags]
		.join(' ')
		.toLowerCase();
	return (
		/\bdeadlifts?\b/.test(haystack) ||
		/\brdl\b/.test(haystack) ||
		haystack.includes('硬舉') ||
		haystack.includes('硬拉')
	);
}

export function suggestedSetCount(
	movement: Pick<MovementRecord, 'name_en' | 'name_zh' | 'aliases' | 'tags'> | null,
	currentCount: number
): number {
	if (movement && isDeadliftMovement(movement) && currentCount === DEFAULT_SET_COUNT) {
		return DEADLIFT_SET_COUNT;
	}
	return currentCount;
}

export function patternMatchesSlot(
	slotPattern: MovementPattern,
	movementPattern: MovementPattern
): boolean {
	if (slotPattern === movementPattern) return true;
	if (slotPattern === 'upper_push') {
		return movementPattern === 'upper_push_horizontal' || movementPattern === 'upper_push_vertical';
	}
	if (slotPattern === 'upper_pull') {
		return isUpperPullPattern(movementPattern);
	}
	if (slotPattern === 'core') {
		return movementPattern === 'core_mcgill';
	}
	return false;
}

export function movementsForSlot(
	movements: MovementRecord[],
	slotPattern: MovementPattern,
	showAll: boolean
): MovementRecord[] {
	const active = movements.filter((movement) => movement.active && !movement.hidden);
	if (showAll) return active;
	const matched = active.filter((movement) => patternMatchesSlot(slotPattern, movement.pattern));
	return matched.length > 0 ? matched : active;
}

/** Shared default-library `movement_id` values for Blank session slots. */
export const CLASSIC_DEFAULT_MOVEMENT_IDS: Partial<Record<MovementPattern, string>> = {
	lower_push: 'def_barbell_back_squat',
	lower_pull: 'def_conventional_deadlift',
	upper_push: 'def_barbell_bench_press',
	upper_push_horizontal: 'def_barbell_bench_press',
	upper_push_vertical: 'def_barbell_overhead_press',
	upper_pull: 'def_dumbbell_row',
	upper_pull_horizontal: 'def_dumbbell_row',
	upper_pull_vertical: 'def_pull_up',
	core: 'def_plank',
	carry: 'def_farmer_s_walk',
	power: 'def_kettlebell_swing',
	wl: 'def_power_clean'
};

function visibleMovementsForPattern(
	movements: MovementRecord[],
	pattern: MovementPattern
): MovementRecord[] {
	return movements
		.filter(
			(movement) =>
				movement.active && !movement.hidden && patternMatchesSlot(pattern, movement.pattern)
		)
		.sort((a, b) => a.name_en.localeCompare(b.name_en));
}

export function defaultMovementForPattern(
	pattern: MovementPattern,
	movements: MovementRecord[]
): MovementRecord | null {
	const classicId = CLASSIC_DEFAULT_MOVEMENT_IDS[pattern];
	if (classicId) {
		const classic = movements.find(
			(movement) =>
				movement.is_default &&
				movement.movement_id === classicId &&
				movement.active &&
				!movement.hidden
		);
		if (classic) return classic;
	}
	return visibleMovementsForPattern(movements, pattern)[0] ?? null;
}

export function parseOptionalNumber(value: string): number | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	const parsed = Number(trimmed);
	return Number.isFinite(parsed) ? parsed : null;
}

export function formatOptionalNumber(value: number | null | undefined): string {
	return value === null || value === undefined ? '' : String(value);
}

export type SlotPlanSummary = {
	load: string;
	reps: string;
	sets: number;
	varies: boolean;
};

function plannedSetKey(set: PlannedSetDraft, loadType: LoadType | null): string {
	if (loadType === 'band') return `${set.band_label.trim()}|${set.reps.trim()}`;
	if (loadType === 'time') return `${set.duration_seconds.trim()}|${set.reps.trim()}`;
	return `${set.load_kg.trim()}|${set.reps.trim()}`;
}

export function formatPlannedLoad(set: PlannedSetDraft, loadType: LoadType | null): string {
	if (loadType === 'band') return set.band_label.trim();
	if (loadType === 'time') {
		const seconds = set.duration_seconds.trim();
		return seconds ? `${seconds} s` : '';
	}
	if (loadType === 'BW') {
		const extra = set.load_kg.trim();
		if (!extra || extra === '0') return 'BW';
		return `BW+${extra}`;
	}
	const kg = set.load_kg.trim();
	return kg ? `${kg} kg` : '';
}

export function slotPlanSummary(
	sets: PlannedSetDraft[],
	setCount: number,
	loadType: LoadType | null
): SlotPlanSummary {
	const first = sets[0];
	const varies =
		first !== undefined &&
		sets.length > 1 &&
		sets.some((set) => plannedSetKey(set, loadType) !== plannedSetKey(first, loadType));
	return {
		load: first ? formatPlannedLoad(first, loadType) : '',
		reps: first?.reps.trim() ?? '',
		sets: setCount || sets.length,
		varies
	};
}

export function reorderSlots(slots: SlotDraft[], from: number, to: number): SlotDraft[] {
	if (from === to || from < 0 || to < 0 || from >= slots.length || to >= slots.length) {
		return slots;
	}
	const next = [...slots];
	const [moved] = next.splice(from, 1);
	next.splice(to, 0, moved);
	return next.map((slot, index) => ({ ...slot, position: index + 1 }));
}

export function cloneSlotsForCopy(
	source: SlotDraft[],
	participantIds: string[],
	loadsFor: (clientId: string, movementId: string | null, setCount: number) => PlannedSetDraft[]
): SlotDraft[] {
	return source.map((slot, index) => ({
		id: newSlotId(),
		position: index + 1,
		pattern: slot.pattern,
		movement_id: slot.movement_id,
		set_count: slot.set_count,
		participants: participantIds.map((client_id) => {
			const previous = slot.participants.find((participant) => participant.client_id === client_id);
			const movementId = previous?.movement_id ?? slot.movement_id;
			return {
				client_id,
				movement_id: previous?.movement_id ?? null,
				contraindication_decision: previous?.contraindication_decision ?? 'none',
				sets: loadsFor(client_id, movementId, slot.set_count)
			};
		})
	}));
}

export function todayIsoDate(now = new Date()): string {
	const year = now.getFullYear();
	const month = String(now.getMonth() + 1).padStart(2, '0');
	const day = String(now.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

export function isSessionType(value: string): value is SessionType {
	return SESSION_TYPES.includes(value as SessionType);
}

export function isMovementPattern(value: string): value is MovementPattern {
	return MOVEMENT_PATTERNS.includes(value as MovementPattern);
}

export function effectiveMovementId(
	slotMovementId: string | null,
	participantMovementId: string | null
): string | null {
	return participantMovementId ?? slotMovementId;
}
