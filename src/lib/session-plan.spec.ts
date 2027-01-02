import { describe, expect, it } from 'vitest';
import type { ContraindicationRecord } from './contraindications';
import type { MovementRecord } from './movements';
import { applySlotMovement, prefillDefaultSlotMovements } from './session-plan';
import { defaultSlots } from './sessions';
import type { SetLogRecord } from './set-logs';

function movement(partial: Partial<MovementRecord>): MovementRecord {
	return {
		id: 'move-bench',
		coach_id: 'coach-a',
		movement_id: 'SYN-BP',
		name_en: 'Bench press',
		name_zh: '臥推',
		pattern: 'upper_push',
		equipment: 'barbell',
		laterality: 'bilateral',
		load_type: 'kg',
		aliases: [],
		tags: [],
		active: true,
		notes: '',
		created_at: '2026-12-29T00:00:00Z',
		updated_at: '2026-12-29T00:00:00Z',
		...partial
	};
}

const bench = movement({});
const squat = movement({
	id: 'move-squat',
	movement_id: 'SYN-SQ',
	name_en: 'Back squat',
	pattern: 'lower_push',
	tags: ['loaded hip hinge']
});
const goblet = movement({
	id: 'move-goblet',
	movement_id: 'SYN-GB',
	name_en: 'Goblet squat',
	pattern: 'lower_push'
});
const deadlift = movement({
	id: 'move-dl',
	movement_id: 'SYN-DL',
	name_en: 'Conventional deadlift',
	pattern: 'lower_pull'
});

const logs: SetLogRecord[] = [
	{
		id: 'log-a',
		coach_id: 'coach-a',
		client_id: 'client-a',
		session_id: null,
		slot_id: null,
		movement_id: 'move-bench',
		performed_on: '2026-12-20',
		set_number: 3,
		load_type: 'kg',
		load_kg: 40,
		band_label: null,
		duration_seconds: null,
		reps: 8,
		rpe: null,
		notes: '',
		author_profile_id: null,
		import_source: null,
		created_at: '2026-12-20T10:00:00Z'
	},
	{
		id: 'log-b',
		coach_id: 'coach-a',
		client_id: 'client-b',
		session_id: null,
		slot_id: null,
		movement_id: 'move-bench',
		performed_on: '2026-12-21',
		set_number: 3,
		load_type: 'kg',
		load_kg: 70,
		band_label: null,
		duration_seconds: null,
		reps: 5,
		rpe: null,
		notes: '',
		author_profile_id: null,
		import_source: null,
		created_at: '2026-12-21T10:00:00Z'
	}
];

const rules: Record<string, ContraindicationRecord[]> = {
	'client-a': [
		{
			id: 'rule-hinge',
			coach_id: 'coach-a',
			client_id: 'client-a',
			movement_id: null,
			tag: 'loaded hip hinge',
			description: 'No loaded hip hinges',
			substitute_movement_id: 'move-goblet',
			created_at: '2026-12-29T00:00:00Z',
			updated_at: '2026-12-29T00:00:00Z'
		},
		{
			id: 'rule-dl',
			coach_id: 'coach-a',
			client_id: 'client-a',
			movement_id: 'move-dl',
			tag: null,
			description: 'No deadlifts',
			substitute_movement_id: null,
			created_at: '2026-12-29T00:00:00Z',
			updated_at: '2026-12-29T00:00:00Z'
		}
	]
};

describe('session plan movement selection', () => {
	it('prefills only the selected client last result', () => {
		const slot = defaultSlots(null, ['client-a'])[1];
		const next = applySlotMovement({
			slot,
			movement: bench,
			movements: [bench, squat, goblet, deadlift],
			rulesByClient: rules,
			logs
		});
		expect(next.participants[0]?.sets[0]?.load_kg).toBe('40');
		expect(next.participants[0]?.sets[0]?.reps).toBe('8');
	});

	it('auto-substitutes a contraindicated movement and keeps the slot movement', () => {
		const slot = defaultSlots(null, ['client-a'])[0];
		const next = applySlotMovement({
			slot,
			movement: squat,
			movements: [bench, squat, goblet, deadlift],
			rulesByClient: rules,
			logs
		});
		expect(next.movement_id).toBe('move-squat');
		expect(next.participants[0]?.movement_id).toBe('move-goblet');
		expect(next.participants[0]?.contraindication_decision).toBe('substituted');
	});

	it('warns and waits when a contraindication has no substitute', () => {
		const slot = defaultSlots(null, ['client-a'])[2];
		const next = applySlotMovement({
			slot,
			movement: deadlift,
			movements: [bench, squat, goblet, deadlift],
			rulesByClient: rules,
			logs
		});
		expect(next.set_count).toBe(1);
		expect(next.participants[0]?.contraindication_decision).toBe('none');
		expect(next.participants[0]?.movement_id).toBeNull();
	});

	it('prefills blank slots with classic defaults and keeps them swappable', () => {
		const classicSquat = movement({
			id: 'def-squat',
			movement_id: 'def_barbell_back_squat',
			name_en: 'Barbell Back Squat',
			pattern: 'lower_push',
			is_default: true
		});
		const classicBench = movement({
			id: 'def-bench',
			movement_id: 'def_barbell_bench_press',
			name_en: 'Barbell Bench Press',
			pattern: 'upper_push_horizontal',
			is_default: true
		});
		const classicDeadlift = movement({
			id: 'def-dl',
			movement_id: 'def_conventional_deadlift',
			name_en: 'Conventional Deadlift',
			pattern: 'lower_pull',
			is_default: true
		});
		const classicRow = movement({
			id: 'def-row',
			movement_id: 'def_dumbbell_row',
			name_en: 'Dumbbell Row',
			pattern: 'upper_pull_horizontal',
			is_default: true
		});
		const classicPlank = movement({
			id: 'def-plank',
			movement_id: 'def_plank',
			name_en: 'Plank',
			pattern: 'core',
			is_default: true
		});
		const slots = prefillDefaultSlotMovements({
			slots: defaultSlots(null, ['client-a']),
			movements: [classicSquat, classicBench, classicDeadlift, classicRow, classicPlank],
			rulesByClient: {},
			logs: []
		});
		expect(slots.map((slot) => slot.movement_id)).toEqual([
			'def-squat',
			'def-bench',
			'def-dl',
			'def-row',
			'def-plank'
		]);
		expect(slots[2]?.set_count).toBe(1);
		expect(slots.every((slot) => slot.movement_id !== null)).toBe(true);
	});
});
