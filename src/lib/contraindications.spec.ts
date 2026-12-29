import { describe, expect, it } from 'vitest';
import type { MovementRecord } from './movements';
import {
	applyContraindicationDecision,
	matchingContraindications,
	participantNeedsDecision,
	resolveContraindication,
	type ContraindicationRecord
} from './contraindications';

function movement(partial: Partial<MovementRecord> = {}): MovementRecord {
	return {
		id: 'move-squat',
		coach_id: 'coach-a',
		movement_id: 'SYN-SQ',
		name_en: 'Back squat',
		name_zh: '背蹲',
		pattern: 'lower_push',
		equipment: 'barbell',
		laterality: 'bilateral',
		load_type: 'kg',
		aliases: [],
		tags: ['loaded hip hinge'],
		active: true,
		notes: '',
		created_at: '2026-12-29T00:00:00Z',
		updated_at: '2026-12-29T00:00:00Z',
		...partial
	};
}

function rule(partial: Partial<ContraindicationRecord> = {}): ContraindicationRecord {
	return {
		id: 'rule-1',
		coach_id: 'coach-a',
		client_id: 'client-a',
		movement_id: null,
		tag: 'loaded hip hinge',
		description: 'No loaded hip hinges',
		substitute_movement_id: 'move-goblet',
		created_at: '2026-12-29T00:00:00Z',
		updated_at: '2026-12-29T00:00:00Z',
		...partial
	};
}

describe('contraindications', () => {
	it('matches a movement id or a tag', () => {
		const squat = movement();
		expect(matchingContraindications([rule()], squat)).toHaveLength(1);
		expect(
			matchingContraindications([rule({ tag: null, movement_id: 'move-squat' })], squat)
		).toHaveLength(1);
		expect(matchingContraindications([rule({ tag: 'overhead' })], squat)).toHaveLength(0);
	});

	it('applies a default substitute automatically', () => {
		const match = resolveContraindication([rule()], movement());
		expect(applyContraindicationDecision(match)).toEqual({
			movement_id: 'move-goblet',
			decision: 'substituted',
			needsDecision: false
		});
	});

	it('requires an explicit decision when there is no substitute', () => {
		const match = resolveContraindication(
			[rule({ substitute_movement_id: null, movement_id: 'move-dl', tag: null })],
			movement({ id: 'move-dl', name_en: 'Deadlift', tags: [] })
		);
		expect(applyContraindicationDecision(match).needsDecision).toBe(true);
		expect(
			participantNeedsDecision(
				'move-dl',
				{
					client_id: 'client-a',
					movement_id: null,
					contraindication_decision: 'none',
					sets: []
				},
				[rule({ substitute_movement_id: null, movement_id: 'move-dl', tag: null })],
				[movement({ id: 'move-dl', name_en: 'Deadlift', tags: [] })]
			)
		).toBe(true);
		expect(
			participantNeedsDecision(
				'move-dl',
				{
					client_id: 'client-a',
					movement_id: null,
					contraindication_decision: 'kept',
					sets: []
				},
				[rule({ substitute_movement_id: null, movement_id: 'move-dl', tag: null })],
				[movement({ id: 'move-dl', name_en: 'Deadlift', tags: [] })]
			)
		).toBe(false);
	});
});
