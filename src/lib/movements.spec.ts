import { describe, expect, it } from 'vitest';
import {
	filterMovements,
	matchesMovementQuery,
	parseLoadType,
	parsePattern,
	selectableMovements,
	validateDraft,
	type MovementRecord
} from './movements';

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
		aliases: ['squat', '深蹲'],
		tags: ['loaded hip hinge'],
		active: true,
		notes: '',
		created_at: '2026-12-29T00:00:00Z',
		updated_at: '2026-12-29T00:00:00Z',
		...partial
	};
}

describe('movement helpers', () => {
	it('preserves horizontal, vertical, McGill, carry, Power, and WL patterns', () => {
		expect(parsePattern('horizontal push')).toBe('upper_push_horizontal');
		expect(parsePattern('垂直拉')).toBe('upper_pull_vertical');
		expect(parsePattern('Core (McGill)')).toBe('core_mcgill');
		expect(parsePattern('走')).toBe('carry');
		expect(parsePattern('Power')).toBe('power');
		expect(parsePattern('WL')).toBe('wl');
		expect(parsePattern('下肢推')).toBe('lower_push');
	});

	it('accepts kg, BW, band, and time load types', () => {
		expect(parseLoadType('kg')).toBe('kg');
		expect(parseLoadType('BW')).toBe('BW');
		expect(parseLoadType('bodyweight')).toBe('BW');
		expect(parseLoadType('band')).toBe('band');
		expect(parseLoadType('time')).toBe('time');
		expect(parseLoadType('stone')).toBeNull();
	});

	it('finds English names, Traditional Chinese names, and aliases', () => {
		const row = movement();
		expect(matchesMovementQuery(row, 'back')).toBe(true);
		expect(matchesMovementQuery(row, '背蹲')).toBe(true);
		expect(matchesMovementQuery(row, '深蹲')).toBe(true);
		expect(matchesMovementQuery(row, 'bench')).toBe(false);
	});

	it('hides inactive movements from selectors and new-session lists', () => {
		const rows = [movement(), movement({ id: '2', movement_id: 'SYN-002', active: false })];
		expect(selectableMovements(rows).map((row) => row.movement_id)).toEqual(['SYN-001']);
		expect(filterMovements(rows, { includeInactive: true })).toHaveLength(2);
	});

	it('requires a movement id, English name, pattern, and load type', () => {
		expect(
			validateDraft({
				movement_id: '',
				name_en: '',
				name_zh: '',
				pattern: '',
				equipment: '',
				laterality: '',
				load_type: '',
				aliases: [],
				tags: [],
				active: true,
				notes: ''
			})
		).toEqual(['movement_id', 'name_en', 'pattern', 'load_type']);
	});
});
