import { describe, expect, it } from 'vitest';
import type { ContraindicationRecord } from './contraindications';
import { planAgentSlots } from './mcp-plan';
import type { MovementRecord } from './movements';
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
		movement_id: 'move-goblet',
		performed_on: '2026-12-18',
		set_number: 3,
		load_type: 'kg',
		load_kg: 24,
		band_label: null,
		duration_seconds: null,
		reps: 8,
		rpe: null,
		notes: '',
		author_profile_id: null,
		import_source: null,
		created_at: '2026-12-18T10:00:00Z'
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

describe('agent draft planning', () => {
	it('auto-substitutes a contraindicated movement and prefills the substitute history', () => {
		const plan = planAgentSlots({
			clientIds: ['client-a'],
			slots: [{ pattern: 'lower_push', movement_id: 'move-squat' }],
			movements: [squat, goblet, deadlift],
			rulesByClient: rules,
			logs
		});
		expect(plan.slots[0]?.movement_id).toBe('move-squat');
		expect(plan.slots[0]?.participants[0]?.movement_id).toBe('move-goblet');
		expect(plan.slots[0]?.participants[0]?.contraindication_decision).toBe('substituted');
		expect(plan.slots[0]?.participants[0]?.sets[0]?.load_kg).toBe(24);
		expect(plan.warnings[0]).toContain('Substituted');
		expect(plan.needs_decision).toBe(false);
	});

	it('flags a contraindication that has no substitute', () => {
		const plan = planAgentSlots({
			clientIds: ['client-a'],
			slots: [{ pattern: 'lower_pull', movement_id: 'move-dl' }],
			movements: [squat, goblet, deadlift],
			rulesByClient: rules,
			logs
		});
		expect(plan.needs_decision).toBe(true);
		expect(plan.slots[0]?.participants[0]?.contraindication_decision).toBe('none');
		expect(plan.warnings[0]).toContain('explicit keep or substitute');
	});

	it('keeps a contraindicated movement only after an explicit decision', () => {
		const plan = planAgentSlots({
			clientIds: ['client-a'],
			slots: [
				{
					pattern: 'lower_pull',
					movement_id: 'move-dl',
					participants: [{ client_id: 'client-a', contraindication_decision: 'kept' }]
				}
			],
			movements: [squat, goblet, deadlift],
			rulesByClient: rules,
			logs
		});
		expect(plan.needs_decision).toBe(false);
		expect(plan.slots[0]?.participants[0]?.contraindication_decision).toBe('kept');
	});
});
