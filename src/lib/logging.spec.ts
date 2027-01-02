import { describe, expect, it } from 'vitest';
import {
	collapsedSetLabel,
	confirmSet,
	detectSetConflict,
	hydrateDrafts,
	nextGroupFocus,
	participantsForSlot,
	isolateCacheByUser,
	prefillFollowingSets,
	prefillFromPlan,
	queueHasUnsynced,
	sessionSyncStatus,
	swapLoggingMovement,
	type LocalSetDraft,
	type SessionLogSnapshot
} from './logging';
import { createMemoryLoggingStore } from './logging-store';
import { flushLoggingQueue, persistSessionState } from './logging-sync';
import { setLoggingStore } from './logging-store';

function snapshot(): SessionLogSnapshot {
	return {
		session: {
			id: 'session-1',
			coach_id: 'coach-a',
			performed_on: '2026-12-30',
			session_type: 'group',
			status: 'planned',
			plan_state: 'confirmed',
			created_by_kind: 'coach',
			duration_minutes: 60,
			notes: '',
			created_at: '2026-12-30T00:00:00Z',
			updated_at: '2026-12-30T00:00:00Z'
		},
		participants: [
			{
				id: 'part-a',
				coach_id: 'coach-a',
				session_id: 'session-1',
				client_id: 'client-a',
				created_at: '2026-12-30T00:00:00Z',
				display_name: 'Athlete #1'
			},
			{
				id: 'part-b',
				coach_id: 'coach-a',
				session_id: 'session-1',
				client_id: 'client-b',
				created_at: '2026-12-30T00:00:00Z',
				display_name: 'Athlete #2'
			}
		],
		slots: [
			{
				id: 'slot-1',
				coach_id: 'coach-a',
				session_id: 'session-1',
				position: 1,
				pattern: 'lower_push',
				movement_id: 'move-squat',
				set_count: 2,
				created_at: '2026-12-30T00:00:00Z',
				updated_at: '2026-12-30T00:00:00Z'
			}
		],
		participant_slots: [
			{
				id: 'ps-a',
				coach_id: 'coach-a',
				session_id: 'session-1',
				participant_id: 'part-a',
				slot_id: 'slot-1',
				movement_id: 'move-goblet',
				contraindication_decision: 'substituted',
				created_at: '2026-12-30T00:00:00Z',
				updated_at: '2026-12-30T00:00:00Z'
			}
		],
		planned_sets: [
			{
				id: 'plan-a1',
				coach_id: 'coach-a',
				session_id: 'session-1',
				participant_id: 'part-a',
				slot_id: 'slot-1',
				set_number: 1,
				load_kg: 24,
				band_label: null,
				duration_seconds: null,
				reps: 8,
				created_at: '2026-12-30T00:00:00Z',
				updated_at: '2026-12-30T00:00:00Z'
			}
		],
		movements: [
			{
				id: 'move-squat',
				name_en: 'Back squat',
				name_zh: '背蹲',
				pattern: 'lower_push',
				load_type: 'kg',
				active: true,
				aliases: []
			},
			{
				id: 'move-goblet',
				name_en: 'Goblet squat',
				name_zh: '高腳杯蹲',
				pattern: 'lower_push',
				load_type: 'kg',
				active: true,
				aliases: []
			}
		],
		cached_at: '2026-12-30T00:00:00Z'
	};
}

describe('set logging', () => {
	it('prefills from the plan without treating the set as completed', () => {
		const drafts = hydrateDrafts({
			snapshot: snapshot(),
			existing: [],
			loggingSlots: []
		});
		const first = drafts.find(
			(draft) => draft.participant_id === 'part-a' && draft.set_number === 1
		);
		expect(first?.load_kg).toBe(24);
		expect(first?.reps).toBe(8);
		expect(first?.completed).toBe(false);
		expect(first?.prefilled).toBe(true);
		expect(confirmSet(first as LocalSetDraft).completed).toBe(true);
	});

	it('omits an athlete who has no row on that slot', () => {
		const plan = snapshot();
		expect(participantsForSlot(plan, 'slot-1').map((participant) => participant.id)).toEqual([
			'part-a'
		]);
		const drafts = hydrateDrafts({ snapshot: plan, existing: [], loggingSlots: [] });
		expect(drafts.every((draft) => draft.participant_id === 'part-a')).toBe(true);
	});

	it('keeps planned and actual movements separate after a mid-session swap', () => {
		const plan = snapshot();
		const drafts = hydrateDrafts({ snapshot: plan, existing: [], loggingSlots: [] });
		const swapped = swapLoggingMovement(drafts, [], {
			sessionId: 'session-1',
			participantId: 'part-a',
			slotId: 'slot-1',
			movementId: 'move-squat',
			loadType: 'kg'
		});
		expect(plan.participant_slots[0]?.movement_id).toBe('move-goblet');
		expect(swapped.logging_slots[0]?.movement_id).toBe('move-squat');
		expect(
			swapped.drafts
				.filter((draft) => draft.participant_id === 'part-a')
				.every((draft) => draft.movement_id === 'move-squat')
		).toBe(true);
		expect(swapped.drafts.some((draft) => draft.participant_id === 'part-b')).toBe(false);
	});

	it('detects a same-set conflict and ignores edits to a different set', () => {
		const local = prefillFromPlan(undefined, 'kg', 'move-squat');
		expect(
			detectSetConflict({
				baseVersion: 1,
				serverVersion: 2,
				local: { ...local, load_kg: 60, completed: true },
				server: { ...local, load_kg: 70, completed: true }
			})
		).toBe(true);
		expect(
			detectSetConflict({
				baseVersion: 2,
				serverVersion: 2,
				local: { ...local, load_kg: 60, completed: true },
				server: { ...local, load_kg: 70, completed: true }
			})
		).toBe(false);
	});

	it('replays a queued operation once when the server sees the same key twice', async () => {
		const store = createMemoryLoggingStore();
		setLoggingStore(store);
		const userId = 'user-a';
		const plan = snapshot();
		const drafts = hydrateDrafts({ snapshot: plan, existing: [], loggingSlots: [] }).map((draft) =>
			draft.set_number === 1 && draft.participant_id === 'part-a' ? confirmSet(draft) : draft
		);
		await persistSessionState(userId, {
			snapshot: plan,
			drafts,
			logging_slots: [],
			conflicts: []
		});
		await store.enqueue(userId, {
			idempotency_key: 'op-1',
			session_id: 'session-1',
			operation_kind: 'upsert_set',
			payload: { set_number: 1 },
			base_version: 0,
			created_at: '2026-12-30T01:00:00Z'
		});

		let calls = 0;
		const apply = () => {
			calls += 1;
			return {
				status: 'applied' as const,
				draft: {
					id: 'draft-1',
					participant_id: 'part-a',
					slot_id: 'slot-1',
					set_number: 1,
					movement_id: 'move-goblet',
					load_type: 'kg',
					load_kg: 24,
					band_label: null,
					duration_seconds: null,
					reps: 8,
					rpe: null,
					notes: '',
					completed: true,
					version: 1
				}
			};
		};

		const first = await flushLoggingQueue(
			userId,
			{ snapshot: plan, drafts, logging_slots: [], conflicts: [] },
			{
				apply: () => Promise.resolve(apply()),
				list: () => Promise.resolve({ drafts: [], logging_slots: [], conflicts: [] })
			}
		);
		const second = await flushLoggingQueue(userId, first, {
			apply: () => Promise.resolve(apply()),
			list: () => Promise.resolve({ drafts: [], logging_slots: [], conflicts: [] })
		});
		expect(calls).toBe(1);
		expect(
			second.drafts.find((draft) => draft.key.startsWith('part-a:slot-1:1'))?.sync_status
		).toBe('synced');
		expect((await store.load(userId)).queue).toHaveLength(0);
		setLoggingStore(null);
	});

	it('keeps another account from reading cached logging data', async () => {
		const store = createMemoryLoggingStore();
		await store.saveSnapshot('user-a', snapshot());
		await store.saveDrafts('user-a', 'session-1', []);
		expect((await store.load('user-b')).snapshots).toHaveLength(0);
		expect(isolateCacheByUser([{ user_id: 'user-a' }, { user_id: 'user-b' }], 'user-a')).toEqual([
			{ user_id: 'user-a' }
		]);
		await store.clearUser('user-a');
		expect((await store.load('user-a')).snapshots).toHaveLength(0);
	});

	it('reports local, pending, synced, and conflict states', () => {
		expect(sessionSyncStatus([], [], 0)).toBe('synced');
		expect(sessionSyncStatus([{ dirty: true, sync_status: 'local' } as LocalSetDraft], [], 0)).toBe(
			'local'
		);
		expect(
			sessionSyncStatus([{ dirty: false, sync_status: 'local' } as LocalSetDraft], [], 0)
		).toBe('synced');
		expect(sessionSyncStatus([], [], 1)).toBe('pending');
		expect(
			sessionSyncStatus(
				[],
				[
					{
						id: 'c1',
						session_id: 's',
						set_key: 'k',
						current: prefillFromPlan(undefined, 'kg', 'm'),
						incoming: prefillFromPlan(undefined, 'kg', 'm'),
						status: 'open'
					}
				],
				0
			)
		).toBe('conflict');
		expect(queueHasUnsynced([{ idempotency_key: '1' } as never])).toBe(true);
	});

	it('prefills later unfinished sets from the previous actual set', () => {
		const drafts = hydrateDrafts({
			snapshot: snapshot(),
			existing: [],
			loggingSlots: []
		});
		const first = confirmSet({
			...(drafts.find((draft) => draft.set_number === 1) as LocalSetDraft),
			load_kg: 26,
			reps: 7
		});
		const next = prefillFollowingSets(
			drafts.map((draft) => (draft.key === first.key ? first : draft)),
			first
		);
		const second = next.find(
			(draft) => draft.set_number === 2 && draft.participant_id === 'part-a'
		);
		expect(second?.load_kg).toBe(26);
		expect(second?.reps).toBe(7);
		expect(second?.completed).toBe(false);
		expect(collapsedSetLabel(first)).toBe('26×7 ✓');
	});

	it('moves group focus to the next athlete in rotation order', () => {
		const drafts = hydrateDrafts({
			snapshot: {
				...snapshot(),
				participant_slots: [],
				planned_sets: []
			},
			existing: [],
			loggingSlots: []
		}).map((draft) =>
			draft.participant_id === 'part-a' && draft.set_number === 1 ? confirmSet(draft) : draft
		);
		expect(
			nextGroupFocus({
				participantIds: ['part-a', 'part-b'],
				drafts,
				slotId: 'slot-1',
				currentParticipantId: 'part-a'
			})
		).toEqual({ participantId: 'part-b', setNumber: 1 });
	});
});
