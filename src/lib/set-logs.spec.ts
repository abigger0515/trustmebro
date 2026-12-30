import { describe, expect, it } from 'vitest';
import { latestResultForClient, plannedSetsFromResult, type SetLogRecord } from './set-logs';

function log(partial: Partial<SetLogRecord>): SetLogRecord {
	return {
		id: 'log-1',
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
		created_at: '2026-12-20T10:00:00Z',
		...partial
	};
}

describe('last-result defaults', () => {
	it('prefills from that client’s latest result and ignores another client', () => {
		const logs = [
			log({ id: 'a-old', performed_on: '2026-12-10', load_kg: 35, reps: 8 }),
			log({ id: 'a-new', performed_on: '2026-12-20', load_kg: 40, reps: 8, set_number: 3 }),
			log({
				id: 'b-new',
				client_id: 'client-b',
				performed_on: '2026-12-22',
				load_kg: 70,
				reps: 5
			})
		];
		const latest = latestResultForClient(logs, 'client-a', 'move-bench');
		expect(latest?.id).toBe('a-new');
		expect(latest?.load_kg).toBe(40);
		expect(latestResultForClient(logs, 'client-b', 'move-bench')?.load_kg).toBe(70);
	});

	it('leaves planned values empty when there is no history', () => {
		expect(latestResultForClient([], 'client-a', 'move-bench')).toBeNull();
		expect(plannedSetsFromResult(null, 3)).toEqual([
			{ set_number: 1, load_kg: '', band_label: '', duration_seconds: '', reps: '' },
			{ set_number: 2, load_kg: '', band_label: '', duration_seconds: '', reps: '' },
			{ set_number: 3, load_kg: '', band_label: '', duration_seconds: '', reps: '' }
		]);
	});
});
