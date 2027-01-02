import { describe, expect, it } from 'vitest';
import type { MovementRecord } from './movements';
import {
	defaultMovementForPattern,
	defaultSlotPatterns,
	defaultSlots,
	fourthSlotPattern,
	isDeadliftMovement,
	patternMatchesSlot,
	confirmedSessionsForDay,
	reorderSlots,
	resizeSets,
	slotPlanSummary,
	suggestedSetCount,
	type PlannedSetDraft,
	type SessionRecord
} from './sessions';

function movement(partial: Partial<MovementRecord> = {}): MovementRecord {
	return {
		id: '11111111-1111-1111-1111-111111111111',
		coach_id: 'aaaaaaaa-0000-0000-0000-000000000001',
		movement_id: 'SYN-001',
		name_en: 'Back squat',
		name_zh: '背蹲',
		pattern: 'lower_push',
		equipment: 'barbell',
		laterality: 'bilateral',
		load_type: 'kg',
		aliases: ['squat'],
		tags: [],
		active: true,
		notes: '',
		created_at: '2026-12-29T00:00:00Z',
		updated_at: '2026-12-29T00:00:00Z',
		...partial
	};
}

describe('session defaults', () => {
	it('uses the default slot order and starts the fourth slot as upper pull', () => {
		expect(defaultSlotPatterns(null)).toEqual([
			'lower_push',
			'upper_push',
			'lower_pull',
			'upper_pull',
			'core'
		]);
	});

	it('alternates the fourth slot from the previous session', () => {
		expect(fourthSlotPattern('upper_pull')).toBe('power');
		expect(fourthSlotPattern('upper_pull_horizontal')).toBe('power');
		expect(fourthSlotPattern('power')).toBe('upper_pull');
		expect(defaultSlotPatterns('power')[3]).toBe('upper_pull');
	});

	it('defaults to 3 sets and suggests 1 set for deadlifts', () => {
		const slots = defaultSlots(null, ['client-a']);
		expect(slots).toHaveLength(5);
		expect(slots.every((slot) => slot.set_count === 3)).toBe(true);
		expect(isDeadliftMovement(movement({ name_en: 'Conventional deadlift' }))).toBe(true);
		expect(isDeadliftMovement(movement({ name_zh: '硬舉', name_en: 'Deadlift' }))).toBe(true);
		expect(isDeadliftMovement(movement({ name_en: 'Dead bug' }))).toBe(false);
		expect(suggestedSetCount(movement({ name_en: 'Romanian deadlift' }), 3)).toBe(1);
		expect(suggestedSetCount(movement({ name_en: 'Back squat' }), 3)).toBe(3);
	});

	it('reorders slots and resizes set rows from the previous set', () => {
		const slots = defaultSlots(null, ['client-a']);
		const reordered = reorderSlots(slots, 0, 2);
		expect(reordered.map((slot) => slot.pattern)).toEqual([
			'upper_push',
			'lower_pull',
			'lower_push',
			'upper_pull',
			'core'
		]);
		expect(reordered.map((slot) => slot.position)).toEqual([1, 2, 3, 4, 5]);
		const resized = resizeSets(
			[{ set_number: 1, load_kg: '60', band_label: '', duration_seconds: '', reps: '5' }],
			3
		);
		expect(resized).toHaveLength(3);
		expect(resized[2]?.load_kg).toBe('60');
		expect(resized[2]?.reps).toBe('5');
	});

	it('lists only confirmed sessions for a given day', () => {
		const base = {
			coach_id: 'coach-a',
			session_type: 'one_to_one' as const,
			status: 'planned' as const,
			created_by_kind: 'coach' as const,
			duration_minutes: 60,
			notes: '',
			created_at: '2026-12-29T00:00:00Z',
			updated_at: '2026-12-29T00:00:00Z'
		};
		const sessions: SessionRecord[] = [
			{ ...base, id: 'draft', performed_on: '2026-12-29', plan_state: 'draft' },
			{ ...base, id: 'confirmed', performed_on: '2026-12-29', plan_state: 'confirmed' },
			{ ...base, id: 'other-day', performed_on: '2026-12-30', plan_state: 'confirmed' }
		];
		expect(confirmedSessionsForDay(sessions, '2026-12-29').map((session) => session.id)).toEqual([
			'confirmed'
		]);
	});

	it('matches horizontal and vertical variants to the parent slot pattern', () => {
		expect(patternMatchesSlot('upper_push', 'upper_push_horizontal')).toBe(true);
		expect(patternMatchesSlot('upper_pull', 'upper_pull_vertical')).toBe(true);
		expect(patternMatchesSlot('core', 'core_mcgill')).toBe(true);
		expect(patternMatchesSlot('lower_push', 'lower_pull')).toBe(false);
	});
});

function libraryMovement(
	partial: Partial<MovementRecord> &
		Pick<MovementRecord, 'id' | 'movement_id' | 'name_en' | 'pattern'>
): MovementRecord {
	return movement({
		is_default: true,
		hidden: false,
		name_zh: partial.name_en,
		...partial
	});
}

describe('blank session default movements', () => {
	const squat = libraryMovement({
		id: 'def-squat',
		movement_id: 'def_barbell_back_squat',
		name_en: 'Barbell Back Squat',
		name_zh: '槓鈴背蹲',
		pattern: 'lower_push'
	});
	const halfSquat = libraryMovement({
		id: 'def-half',
		movement_id: 'def_barbell_half_squat',
		name_en: 'Barbell Half Squat',
		pattern: 'lower_push'
	});
	const customSquat = movement({
		id: 'custom-squat',
		movement_id: 'SYN-SQ',
		name_en: 'Back squat',
		pattern: 'lower_push',
		is_default: false
	});
	const bench = libraryMovement({
		id: 'def-bench',
		movement_id: 'def_barbell_bench_press',
		name_en: 'Barbell Bench Press',
		pattern: 'upper_push_horizontal'
	});
	const ohp = libraryMovement({
		id: 'def-ohp',
		movement_id: 'def_barbell_overhead_press',
		name_en: 'Barbell Overhead Press',
		pattern: 'upper_push_vertical'
	});
	const deadlift = libraryMovement({
		id: 'def-dl',
		movement_id: 'def_conventional_deadlift',
		name_en: 'Conventional Deadlift',
		pattern: 'lower_pull'
	});
	const row = libraryMovement({
		id: 'def-row',
		movement_id: 'def_dumbbell_row',
		name_en: 'Dumbbell Row',
		pattern: 'upper_pull_horizontal'
	});
	const pullup = libraryMovement({
		id: 'def-pu',
		movement_id: 'def_pull_up',
		name_en: 'Pull-up',
		pattern: 'upper_pull_vertical'
	});
	const swing = libraryMovement({
		id: 'def-swing',
		movement_id: 'def_kettlebell_swing',
		name_en: 'Kettlebell Swing',
		pattern: 'power'
	});
	const plank = libraryMovement({
		id: 'def-plank',
		movement_id: 'def_plank',
		name_en: 'Plank',
		pattern: 'core'
	});
	const carry = libraryMovement({
		id: 'def-carry',
		movement_id: 'def_farmer_s_walk',
		name_en: "Farmer's Walk",
		pattern: 'carry'
	});
	const clean = libraryMovement({
		id: 'def-clean',
		movement_id: 'def_power_clean',
		name_en: 'Power Clean',
		pattern: 'power'
	});
	const mcgill = libraryMovement({
		id: 'def-mcgill',
		movement_id: 'def_mcgill_bird_dog',
		name_en: 'McGill Bird Dog',
		pattern: 'core_mcgill'
	});
	const library = [
		halfSquat,
		squat,
		customSquat,
		bench,
		ohp,
		deadlift,
		row,
		pullup,
		swing,
		plank,
		carry,
		clean,
		mcgill
	];

	it('picks the classic shared default for each listed pattern', () => {
		expect(defaultMovementForPattern('lower_push', library)?.movement_id).toBe(
			'def_barbell_back_squat'
		);
		expect(defaultMovementForPattern('lower_pull', library)?.movement_id).toBe(
			'def_conventional_deadlift'
		);
		expect(defaultMovementForPattern('upper_push_horizontal', library)?.movement_id).toBe(
			'def_barbell_bench_press'
		);
		expect(defaultMovementForPattern('upper_push_vertical', library)?.movement_id).toBe(
			'def_barbell_overhead_press'
		);
		expect(defaultMovementForPattern('upper_pull_horizontal', library)?.movement_id).toBe(
			'def_dumbbell_row'
		);
		expect(defaultMovementForPattern('upper_pull_vertical', library)?.movement_id).toBe(
			'def_pull_up'
		);
		expect(defaultMovementForPattern('core', library)?.movement_id).toBe('def_plank');
		expect(defaultMovementForPattern('carry', library)?.movement_id).toBe('def_farmer_s_walk');
		expect(defaultMovementForPattern('power', library)?.movement_id).toBe('def_kettlebell_swing');
		expect(defaultMovementForPattern('wl', library)?.movement_id).toBe('def_power_clean');
	});

	it('maps parent upper push and pull slots to the classic horizontal defaults', () => {
		expect(defaultMovementForPattern('upper_push', library)?.movement_id).toBe(
			'def_barbell_bench_press'
		);
		expect(defaultMovementForPattern('upper_pull', library)?.movement_id).toBe('def_dumbbell_row');
	});

	it('falls back to the first visible movement when the classic default is hidden', () => {
		const hiddenSquat = { ...squat, hidden: true };
		expect(
			defaultMovementForPattern('lower_push', [hiddenSquat, halfSquat, customSquat])?.movement_id
		).toBe('SYN-SQ');
	});

	it('uses the first visible movement for patterns without a classic default', () => {
		expect(defaultMovementForPattern('core_mcgill', library)?.movement_id).toBe(
			'def_mcgill_bird_dog'
		);
	});
});

function plannedSet(partial: Partial<PlannedSetDraft> = {}): PlannedSetDraft {
	return {
		set_number: 1,
		load_kg: '24',
		band_label: '',
		duration_seconds: '',
		reps: '8',
		...partial
	};
}

describe('slot plan summary', () => {
	it('shows the first set load and reps times set count', () => {
		expect(slotPlanSummary([plannedSet(), plannedSet({ set_number: 2 })], 3, 'kg')).toEqual({
			load: '24 kg',
			reps: '8',
			sets: 3,
			varies: false
		});
	});

	it('marks the summary when later sets differ', () => {
		expect(
			slotPlanSummary(
				[plannedSet(), plannedSet({ set_number: 2, load_kg: '26', reps: '6' })],
				3,
				'kg'
			).varies
		).toBe(true);
	});
});
