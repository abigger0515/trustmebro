import { describe, expect, it } from 'vitest';
import type { MovementRecord } from './movements';
import {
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
