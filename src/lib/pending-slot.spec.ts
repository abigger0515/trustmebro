import { describe, expect, it } from 'vitest';
import type { MovementRecord } from './movements';
import {
	ADD_SLOT_PATTERNS,
	createPendingSlot,
	defaultMovementForPendingSlot,
	formatLastPatternLoad,
	lastPatternResult,
	movementsForPendingPattern,
	pendingSlotBlocksPlan
} from './pending-slot';
import type { SetLogRecord } from './set-logs';

function movement(
	partial: Partial<MovementRecord> & Pick<MovementRecord, 'id' | 'name_en' | 'pattern'>
): MovementRecord {
	return {
		coach_id: 'coach-a',
		movement_id: partial.movement_id ?? partial.id,
		name_zh: partial.name_en,
		equipment: 'barbell',
		laterality: 'bilateral',
		load_type: 'kg',
		aliases: [],
		tags: [],
		active: true,
		hidden: false,
		notes: '',
		created_at: '2026-12-29T00:00:00Z',
		updated_at: '2026-12-29T00:00:00Z',
		...partial
	};
}

function log(
	partial: Partial<SetLogRecord> & Pick<SetLogRecord, 'id' | 'movement_id'>
): SetLogRecord {
	return {
		coach_id: 'coach-a',
		client_id: 'client-a',
		session_id: null,
		slot_id: null,
		performed_on: '2026-12-20',
		set_number: 3,
		load_type: 'kg',
		load_kg: 80,
		band_label: null,
		duration_seconds: null,
		reps: 5,
		rpe: null,
		notes: '',
		author_profile_id: null,
		import_source: null,
		created_at: '2026-12-20T10:00:00Z',
		...partial
	};
}

const squat = movement({
	id: 'def-squat',
	movement_id: 'def_barbell_back_squat',
	name_en: 'Barbell Back Squat',
	pattern: 'lower_push',
	is_default: true
});
const goblet = movement({
	id: 'move-goblet',
	name_en: 'Goblet squat',
	pattern: 'lower_push'
});
const frontSquat = movement({
	id: 'move-front',
	name_en: 'Front squat',
	name_zh: '前蹲舉',
	pattern: 'lower_push'
});
const bench = movement({
	id: 'def-bench',
	movement_id: 'def_barbell_bench_press',
	name_en: 'Barbell Bench Press',
	pattern: 'upper_push_horizontal',
	is_default: true
});
const ohp = movement({
	id: 'def-ohp',
	movement_id: 'def_barbell_overhead_press',
	name_en: 'Barbell Overhead Press',
	pattern: 'upper_push_vertical',
	is_default: true
});
const hiddenSquat = { ...squat, hidden: true };
const library = [goblet, squat, frontSquat, bench, ohp];

describe('pending slot pattern add', () => {
	it('offers the 10 leaf patterns and omits parent duplicates', () => {
		expect([...ADD_SLOT_PATTERNS]).toEqual([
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
		]);
		expect(ADD_SLOT_PATTERNS).not.toContain('upper_push');
		expect(ADD_SLOT_PATTERNS).not.toContain('upper_pull');
		expect(ADD_SLOT_PATTERNS).not.toContain('core_mcgill');
	});

	it('filters the dropdown to the chosen leaf pattern', () => {
		expect(movementsForPendingPattern(library, 'lower_push').map((item) => item.id)).toEqual([
			'def-squat',
			'move-front',
			'move-goblet'
		]);
		expect(
			movementsForPendingPattern(library, 'upper_push_horizontal').map((item) => item.id)
		).toEqual(['def-bench']);
		expect(
			movementsForPendingPattern(library, 'upper_push_vertical').map((item) => item.id)
		).toEqual(['def-ohp']);
		expect(
			movementsForPendingPattern(library, 'lower_push').some((item) => item.id === 'def-bench')
		).toBe(false);
	});

	it('preselects the classic default and falls back when that default is hidden', () => {
		expect(defaultMovementForPendingSlot('lower_push', library)?.movement_id).toBe(
			'def_barbell_back_squat'
		);
		expect(defaultMovementForPendingSlot('upper_push_horizontal', library)?.movement_id).toBe(
			'def_barbell_bench_press'
		);
		expect(defaultMovementForPendingSlot('lower_push', [hiddenSquat, goblet, frontSquat])?.id).toBe(
			'move-front'
		);
	});

	it('shows the client last movement and last set for the pattern', () => {
		const logs = [
			log({
				id: 'old-goblet',
				movement_id: 'move-goblet',
				performed_on: '2026-12-10',
				load_kg: 24,
				reps: 8
			}),
			log({
				id: 'front',
				movement_id: 'move-front',
				performed_on: '2026-12-22',
				load_kg: 80,
				reps: 5
			}),
			log({
				id: 'other-client',
				client_id: 'client-b',
				movement_id: 'def-squat',
				performed_on: '2026-12-23',
				load_kg: 100,
				reps: 3
			}),
			log({
				id: 'bench',
				movement_id: 'def-bench',
				performed_on: '2026-12-24',
				load_kg: 40,
				reps: 8
			})
		];
		const hint = lastPatternResult({
			logs,
			movements: library,
			clientId: 'client-a',
			pattern: 'lower_push'
		});
		expect(hint?.movement.id).toBe('move-front');
		expect(hint?.result.load_kg).toBe(80);
		expect(hint?.result.reps).toBe(5);
		expect(formatLastPatternLoad(hint!.result)).toBe('80kg');
	});

	it('hides the last-time hint when the client has no history in that pattern', () => {
		expect(
			lastPatternResult({
				logs: [log({ id: 'bench', movement_id: 'def-bench' })],
				movements: library,
				clientId: 'client-a',
				pattern: 'lower_push'
			})
		).toBeNull();
		expect(
			lastPatternResult({
				logs: [],
				movements: library,
				clientId: 'client-a',
				pattern: 'core'
			})
		).toBeNull();
	});

	it('blocks save while any slot is pending', () => {
		expect(pendingSlotBlocksPlan([])).toBe(false);
		expect(pendingSlotBlocksPlan(['slot-pending'])).toBe(true);
		const slot = createPendingSlot({
			pattern: 'lower_push',
			participantIds: ['client-a'],
			position: 2
		});
		expect(slot.pattern).toBe('lower_push');
		expect(slot.movement_id).toBeNull();
		expect(pendingSlotBlocksPlan([slot.id])).toBe(true);
	});
});
