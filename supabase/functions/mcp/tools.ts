import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
	matchesMovementQuery,
	planAgentSlots,
	type AgentSlotInput,
	type ContraindicationRecord,
	type MovementRecord,
	type SetLogRecord
} from './plan.ts';

type CoachClient = SupabaseClient;

function jsonResult(data: unknown) {
	return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}

function fail(message: string) {
	return { isError: true, content: [{ type: 'text' as const, text: message }] };
}

async function coachId(supabase: CoachClient): Promise<string> {
	const { data, error } = await supabase.rpc('current_coach_id');
	if (error || !data) throw new Error('No coach workspace');
	return data as string;
}

async function loadMovements(supabase: CoachClient): Promise<MovementRecord[]> {
	const [
		{ data: custom, error: customError },
		{ data: defaults, error: defaultError },
		{ data: hidden, error: hiddenError }
	] = await Promise.all([
		supabase.from('movements').select('*').order('name_en'),
		supabase.from('default_movements').select('*').order('name_en'),
		supabase.from('hidden_default_movements').select('default_movement_id')
	]);
	if (customError) throw customError;
	if (defaultError) throw defaultError;
	if (hiddenError) throw hiddenError;
	const hiddenIds = new Set((hidden ?? []).map((row) => row.default_movement_id as string));
	const mappedDefaults = (defaults ?? []).map((row) => ({
		id: row.id as string,
		name_en: row.name_en as string,
		name_zh: (row.name_zh_tw as string) ?? '',
		pattern: row.pattern as string,
		aliases: (row.aliases as string[] | null) ?? [],
		tags: [] as string[],
		active: !hiddenIds.has(row.id as string),
		movement_id: row.movement_id as string,
		load_type: row.load_type as string
	}));
	return [...mappedDefaults, ...((custom ?? []) as MovementRecord[])].sort((a, b) =>
		a.name_en.localeCompare(b.name_en)
	);
}

async function previousFourth(supabase: CoachClient, excludeSessionId?: string) {
	let query = supabase
		.from('sessions')
		.select('id')
		.order('performed_on', { ascending: false })
		.order('created_at', { ascending: false })
		.limit(8);
	if (excludeSessionId) query = query.neq('id', excludeSessionId);
	const { data, error } = await query;
	if (error) throw error;
	for (const session of data ?? []) {
		const { data: slots, error: slotError } = await supabase
			.from('session_slots')
			.select('pattern, position')
			.eq('session_id', session.id)
			.order('position');
		if (slotError) throw slotError;
		const fourth = (slots ?? []).find((slot) => slot.position === 4);
		if (fourth) return fourth.pattern as string;
	}
	return null;
}

async function writeDraftSlots(
	supabase: CoachClient,
	coach: string,
	sessionId: string,
	clientIds: string[],
	slots: ReturnType<typeof planAgentSlots>['slots']
) {
	const { data: participants, error: participantError } = await supabase
		.from('session_participants')
		.insert(clientIds.map((client_id) => ({ coach_id: coach, session_id: sessionId, client_id })))
		.select('*');
	if (participantError) throw participantError;
	const participantByClient = new Map((participants ?? []).map((row) => [row.client_id, row]));

	for (const slot of slots) {
		const { data: slotRow, error: slotError } = await supabase
			.from('session_slots')
			.insert({
				coach_id: coach,
				session_id: sessionId,
				position: slot.position,
				pattern: slot.pattern,
				movement_id: slot.movement_id,
				set_count: slot.set_count
			})
			.select('*')
			.single();
		if (slotError) throw slotError;

		for (const participant of slot.participants) {
			const participantRow = participantByClient.get(participant.client_id);
			if (!participantRow) continue;
			const { error: overrideError } = await supabase.from('participant_slots').insert({
				coach_id: coach,
				session_id: sessionId,
				participant_id: participantRow.id,
				slot_id: slotRow.id,
				movement_id: participant.movement_id,
				contraindication_decision: participant.contraindication_decision
			});
			if (overrideError) throw overrideError;
			if (participant.sets.length > 0) {
				const { error: setError } = await supabase.from('planned_sets').insert(
					participant.sets.map((set) => ({
						coach_id: coach,
						session_id: sessionId,
						participant_id: participantRow.id,
						slot_id: slotRow.id,
						set_number: set.set_number,
						load_kg: set.load_kg,
						band_label: set.band_label,
						duration_seconds: set.duration_seconds,
						reps: set.reps
					}))
				);
				if (setError) throw setError;
			}
		}
	}
}

async function replaceDraftPlan(
	supabase: CoachClient,
	coach: string,
	sessionId: string,
	clientIds: string[],
	slots: ReturnType<typeof planAgentSlots>['slots']
) {
	for (const table of ['planned_sets', 'participant_slots', 'session_slots', 'session_participants']) {
		const { error } = await supabase.from(table).delete().eq('session_id', sessionId);
		if (error) throw error;
	}
	await writeDraftSlots(supabase, coach, sessionId, clientIds, slots);
}

async function loadDraft(supabase: CoachClient, sessionId: string) {
	const { data: session, error } = await supabase
		.from('sessions')
		.select('*')
		.eq('id', sessionId)
		.maybeSingle();
	if (error) throw error;
	if (!session) return null;
	const [{ data: participants }, { data: slots }, { data: overrides }, { data: sets }] =
		await Promise.all([
			supabase.from('session_participants').select('*').eq('session_id', sessionId),
			supabase.from('session_slots').select('*').eq('session_id', sessionId).order('position'),
			supabase.from('participant_slots').select('*').eq('session_id', sessionId),
			supabase.from('planned_sets').select('*').eq('session_id', sessionId).order('set_number')
		]);
	return {
		session,
		participants: participants ?? [],
		slots: (slots ?? []).map((slot) => ({
			...slot,
			participants: (participants ?? []).map((participant) => {
				const override = (overrides ?? []).find(
					(row) => row.participant_id === participant.id && row.slot_id === slot.id
				);
				return {
					client_id: participant.client_id,
					movement_id: override?.movement_id ?? null,
					contraindication_decision: override?.contraindication_decision ?? 'none',
					sets: (sets ?? []).filter(
						(row) => row.participant_id === participant.id && row.slot_id === slot.id
					)
				};
			})
		}))
	};
}

export async function listClients(supabase: CoachClient, includeArchived = false) {
	let query = supabase.from('clients').select('id, display_name, status').order('display_name');
	if (!includeArchived) query = query.eq('status', 'active');
	const { data, error } = await query;
	if (error) throw error;
	return jsonResult({ clients: data ?? [] });
}

export async function getClient(supabase: CoachClient, clientId: string) {
	const { data: client, error } = await supabase
		.from('clients')
		.select('id, display_name, status')
		.eq('id', clientId)
		.maybeSingle();
	if (error) throw error;
	if (!client) return fail('Client not found');
	const { data: rules, error: ruleError } = await supabase
		.from('client_contraindications')
		.select('id, movement_id, tag, description, substitute_movement_id')
		.eq('client_id', clientId)
		.order('created_at');
	if (ruleError) throw ruleError;
	const movements = await loadMovements(supabase);
	return jsonResult({
		client,
		contraindications: (rules ?? []).map((rule) => ({
			...rule,
			movement: movements.find((item) => item.id === rule.movement_id) ?? null,
			substitute: movements.find((item) => item.id === rule.substitute_movement_id) ?? null
		}))
	});
}

export async function getClientHistory(
	supabase: CoachClient,
	clientId: string,
	fromDate?: string,
	toDate?: string
) {
	const { data: client, error } = await supabase
		.from('clients')
		.select('id')
		.eq('id', clientId)
		.maybeSingle();
	if (error) throw error;
	if (!client) return fail('Client not found');

	const { data: memberships, error: memberError } = await supabase
		.from('session_participants')
		.select('session_id')
		.eq('client_id', clientId);
	if (memberError) throw memberError;
	const sessionIds = (memberships ?? []).map((row) => row.session_id);

	let sessions: unknown[] = [];
	if (sessionIds.length > 0) {
		let sessionQuery = supabase
			.from('sessions')
			.select(
				'id, performed_on, session_type, status, plan_state, created_by_kind, duration_minutes, notes'
			)
			.in('id', sessionIds)
			.order('performed_on', { ascending: false });
		if (fromDate) sessionQuery = sessionQuery.gte('performed_on', fromDate);
		if (toDate) sessionQuery = sessionQuery.lte('performed_on', toDate);
		const { data, error: sessionError } = await sessionQuery;
		if (sessionError) throw sessionError;
		sessions = data ?? [];
	}

	let logQuery = supabase
		.from('set_logs')
		.select(
			'id, session_id, movement_id, performed_on, set_number, load_type, load_kg, band_label, duration_seconds, reps, rpe, notes'
		)
		.eq('client_id', clientId)
		.order('performed_on', { ascending: false })
		.order('set_number', { ascending: true });
	if (fromDate) logQuery = logQuery.gte('performed_on', fromDate);
	if (toDate) logQuery = logQuery.lte('performed_on', toDate);
	const { data: logs, error: logError } = await logQuery;
	if (logError) throw logError;

	return jsonResult({ client_id: clientId, sessions, set_logs: logs ?? [] });
}

export async function searchMovements(supabase: CoachClient, query: string, includeInactive = false) {
	const movements = await loadMovements(supabase);
	const matches = movements.filter((movement) => {
		if (!includeInactive && !movement.active) return false;
		return matchesMovementQuery(movement, query);
	});
	return jsonResult({
		movements: matches.map((movement) => ({
			id: movement.id,
			movement_id: movement.movement_id,
			name_en: movement.name_en,
			name_zh: movement.name_zh,
			pattern: movement.pattern,
			aliases: movement.aliases ?? [],
			tags: movement.tags ?? [],
			load_type: movement.load_type,
			active: movement.active
		}))
	});
}

export async function getSession(supabase: CoachClient, sessionId: string) {
	const draft = await loadDraft(supabase, sessionId);
	if (!draft) return fail('Session not found');
	return jsonResult(draft);
}

async function planningContext(supabase: CoachClient, clientIds: string[]) {
	const movements = await loadMovements(supabase);
	const { data: rules, error } = await supabase
		.from('client_contraindications')
		.select('*')
		.in('client_id', clientIds);
	if (error) throw error;
	const rulesByClient: Record<string, ContraindicationRecord[]> = {};
	for (const clientId of clientIds) rulesByClient[clientId] = [];
	for (const rule of (rules ?? []) as ContraindicationRecord[]) {
		rulesByClient[rule.client_id] = [...(rulesByClient[rule.client_id] ?? []), rule];
	}
	const { data: logs, error: logError } = await supabase
		.from('set_logs')
		.select('*')
		.in('client_id', clientIds);
	if (logError) throw logError;
	return { movements, rulesByClient, logs: (logs ?? []) as SetLogRecord[] };
}

export async function createDraftSession(
	supabase: CoachClient,
	input: {
		client_ids: string[];
		performed_on: string;
		session_type?: 'one_to_one' | 'group' | 'homework';
		duration_minutes?: number;
		notes?: string;
		slots?: AgentSlotInput[];
	}
) {
	if (!input.client_ids?.length) return fail('Choose at least one client');
	const coach = await coachId(supabase);
	const { data: clients, error: clientError } = await supabase
		.from('clients')
		.select('id')
		.in('id', input.client_ids);
	if (clientError) throw clientError;
	if ((clients ?? []).length !== input.client_ids.length) return fail('Client not found');

	const context = await planningContext(supabase, input.client_ids);
	const plan = planAgentSlots({
		clientIds: input.client_ids,
		slots: input.slots,
		previousFourth: await previousFourth(supabase),
		...context
	});

	const { data: session, error } = await supabase
		.from('sessions')
		.insert({
			coach_id: coach,
			performed_on: input.performed_on,
			session_type: input.session_type ?? (input.client_ids.length > 1 ? 'group' : 'one_to_one'),
			status: 'planned',
			plan_state: 'draft',
			created_by_kind: 'agent',
			duration_minutes: input.duration_minutes ?? 60,
			notes: input.notes?.trim() ?? ''
		})
		.select('*')
		.single();
	if (error) throw error;

	await writeDraftSlots(supabase, coach, session.id, input.client_ids, plan.slots);
	const { error: auditError } = await supabase.from('session_agent_events').insert({
		coach_id: coach,
		session_id: session.id,
		action: 'created'
	});
	if (auditError) throw auditError;

	return jsonResult({
		session,
		warnings: plan.warnings,
		needs_decision: plan.needs_decision,
		plan_state: 'draft',
		created_by_kind: 'agent'
	});
}

export async function updateDraftSession(
	supabase: CoachClient,
	input: {
		session_id: string;
		performed_on?: string;
		session_type?: 'one_to_one' | 'group' | 'homework';
		duration_minutes?: number;
		notes?: string;
		client_ids?: string[];
		slots?: AgentSlotInput[];
	}
) {
	const existing = await loadDraft(supabase, input.session_id);
	if (!existing) return fail('Session not found');
	if (existing.session.plan_state !== 'draft') {
		return fail('Only draft sessions can be updated by an agent');
	}

	const clientIds =
		input.client_ids ?? existing.participants.map((row: { client_id: string }) => row.client_id);
	if (clientIds.length === 0) return fail('Choose at least one client');
	const coach = await coachId(supabase);
	const context = await planningContext(supabase, clientIds);
	const slots =
		input.slots ??
		existing.slots.map((slot: { pattern: string; movement_id: string | null; set_count: number }) => ({
			pattern: slot.pattern,
			movement_id: slot.movement_id,
			set_count: slot.set_count
		}));
	const plan = planAgentSlots({
		clientIds,
		slots,
		previousFourth: await previousFourth(supabase, input.session_id),
		...context
	});

	const { error } = await supabase
		.from('sessions')
		.update({
			performed_on: input.performed_on ?? existing.session.performed_on,
			session_type: input.session_type ?? existing.session.session_type,
			duration_minutes: input.duration_minutes ?? existing.session.duration_minutes,
			notes: input.notes === undefined ? existing.session.notes : input.notes.trim(),
			plan_state: 'draft'
		})
		.eq('id', input.session_id);
	if (error) throw error;

	await replaceDraftPlan(supabase, coach, input.session_id, clientIds, plan.slots);
	const { error: auditError } = await supabase.from('session_agent_events').insert({
		coach_id: coach,
		session_id: input.session_id,
		action: 'updated'
	});
	if (auditError) throw auditError;

	return jsonResult({
		session_id: input.session_id,
		warnings: plan.warnings,
		needs_decision: plan.needs_decision,
		plan_state: 'draft'
	});
}
