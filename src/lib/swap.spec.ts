import { describe, expect, it } from 'vitest';
import type { MovementRecord } from './movements';
import type { SetLogRecord } from './set-logs';
import { swapCandidates } from './swap';

function movement(id: string, name: string): MovementRecord {
	return {
		id,
		coach_id: 'coach',
		movement_id: id,
		name_en: name,
		name_zh: '',
		pattern: 'lower_push',
		equipment: '',
		laterality: '',
		load_type: 'kg',
		aliases: [],
		tags: [],
		active: true,
		notes: '',
		created_at: '',
		updated_at: ''
	};
}

function log(clientId: string, movementId: string, performedOn: string): SetLogRecord {
	return {
		id: `${clientId}-${movementId}-${performedOn}`,
		coach_id: 'coach',
		client_id: clientId,
		session_id: null,
		slot_id: null,
		movement_id: movementId,
		performed_on: performedOn,
		set_number: 1,
		load_type: 'kg',
		load_kg: 20,
		band_label: null,
		duration_seconds: null,
		reps: 8,
		rpe: null,
		notes: '',
		author_profile_id: null,
		import_source: null,
		created_at: `${performedOn}T00:00:00Z`
	};
}

describe('swap candidates', () => {
	it('lists never-used movements first, then least recently used for that client', () => {
		const ranked = swapCandidates({
			movements: [
				movement('a', 'Back squat'),
				movement('b', 'Goblet squat'),
				movement('c', 'Split squat')
			],
			pattern: 'lower_push',
			clientIds: ['client-1'],
			logs: [log('client-1', 'a', '2026-12-20'), log('client-1', 'b', '2026-12-10')]
		});
		expect(ranked.map((row) => row.movement.id)).toEqual(['c', 'b', 'a']);
		expect(ranked[1]?.lastUsedByClient['client-1']).toBe('2026-12-10');
	});
});
