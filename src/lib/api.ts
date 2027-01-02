import { getSupabase } from './supabase';
import type { ClientBilling, ClientRecord, CoachRecord } from './clients';
import { isValidClientName, normalizeClientName } from './clients';
import type { LedgerEntryRecord, PackageRecord, PaymentTiming } from './ledger';
import { isValidCurrency, normalizeCurrency } from './currency';
import {
	ensureMovementId,
	validateDraft,
	type MovementDraft,
	type MovementRecord
} from './movements';
import {
	isValidContraindicationDraft,
	normalizeTag,
	type ContraindicationDraft,
	type ContraindicationRecord
} from './contraindications';
import { prefillDefaultSlotMovements } from './session-plan';
import { latestResultForClient, plannedSetsFromResult, type SetLogRecord } from './set-logs';
import type { Json } from './database.types';
import type {
	LoggingOperationKind,
	LoggingSlotRecord,
	SessionLogSnapshot,
	SetDraftConflictRecord,
	SetDraftRecord
} from './logging';
import {
	isValidMcpTokenName,
	normalizeMcpTokenName,
	type CreatedMcpAccessToken,
	type McpAccessTokenRecord
} from './mcp-tokens';
import {
	DEFAULT_SESSION_MINUTES,
	cloneSlotsForCopy,
	defaultSlots,
	formatOptionalNumber,
	isSessionType,
	parseOptionalNumber,
	type ParticipantSlotRecord,
	type PlannedSetRecord,
	type SessionDraft,
	type SessionParticipantRecord,
	type SessionRecord,
	type SessionSlotRecord,
	type SlotDraft
} from './sessions';

function requireClient() {
	const supabase = getSupabase();
	if (!supabase) {
		throw new Error('Supabase is not configured');
	}
	return supabase;
}

export async function listClients(includeArchived: boolean): Promise<ClientRecord[]> {
	const supabase = requireClient();
	let query = supabase.from('clients').select('*').order('display_name');
	if (!includeArchived) {
		query = query.eq('status', 'active');
	}
	const { data, error } = await query;
	if (error) throw error;
	return data ?? [];
}

export async function getClient(id: string): Promise<ClientRecord | null> {
	const supabase = requireClient();
	const { data, error } = await supabase.from('clients').select('*').eq('id', id).maybeSingle();
	if (error) throw error;
	return data;
}

export async function createClient(
	coachId: string,
	displayName: string,
	billing: ClientBilling = 'billed'
): Promise<ClientRecord> {
	if (!isValidClientName(displayName)) {
		throw new Error('invalid_name');
	}
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('clients')
		.insert({
			coach_id: coachId,
			display_name: normalizeClientName(displayName),
			status: 'active',
			billing
		})
		.select('*')
		.single();
	if (error) throw error;
	return data;
}

export async function updateClient(
	id: string,
	patch: { display_name?: string; status?: 'active' | 'archived'; billing?: ClientBilling }
): Promise<ClientRecord> {
	if (patch.display_name !== undefined && !isValidClientName(patch.display_name)) {
		throw new Error('invalid_name');
	}
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('clients')
		.update({
			...patch,
			display_name:
				patch.display_name === undefined ? undefined : normalizeClientName(patch.display_name)
		})
		.eq('id', id)
		.select('*')
		.single();
	if (error) throw error;
	return data;
}

export async function updateCoach(
	coachId: string,
	patch: { display_name: string; default_currency: string }
): Promise<CoachRecord> {
	if (!isValidCurrency(patch.default_currency)) {
		throw new Error('invalid_currency');
	}
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('coaches')
		.update({
			display_name: patch.display_name.trim() || 'Coach',
			default_currency: normalizeCurrency(patch.default_currency)
		})
		.eq('id', coachId)
		.select('*')
		.single();
	if (error) throw error;
	return data;
}

function asMovement(row: MovementRecord): MovementRecord {
	return {
		...row,
		aliases: row.aliases ?? [],
		tags: row.tags ?? [],
		is_default: Boolean(row.is_default),
		hidden: Boolean(row.hidden),
		source: row.source ?? ''
	};
}

type DefaultMovementRow = {
	id: string;
	movement_id: string;
	name_en: string;
	name_zh_tw: string;
	pattern: MovementRecord['pattern'];
	equipment: string;
	load_type: MovementRecord['load_type'];
	aliases: string[] | null;
	source: string;
	created_at: string;
	updated_at: string;
};

function asDefaultMovement(row: DefaultMovementRow, hidden: boolean): MovementRecord {
	return {
		id: row.id,
		coach_id: '',
		movement_id: row.movement_id,
		name_en: row.name_en,
		name_zh: row.name_zh_tw,
		pattern: row.pattern,
		equipment: row.equipment,
		laterality: '',
		load_type: row.load_type,
		aliases: row.aliases ?? [],
		tags: [],
		active: true,
		notes: '',
		created_at: row.created_at,
		updated_at: row.updated_at,
		is_default: true,
		hidden,
		source: row.source
	};
}

async function listHiddenDefaultIds(): Promise<Set<string>> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('hidden_default_movements')
		.select('default_movement_id');
	if (error) throw error;
	return new Set((data ?? []).map((row) => row.default_movement_id));
}

async function listDefaultMovements(): Promise<MovementRecord[]> {
	const supabase = requireClient();
	const [{ data, error }, hidden] = await Promise.all([
		supabase.from('default_movements').select('*').order('name_en'),
		listHiddenDefaultIds()
	]);
	if (error) throw error;
	return (data ?? []).map((row) => asDefaultMovement(row, hidden.has(row.id)));
}

function mergeLibrary(custom: MovementRecord[], defaults: MovementRecord[]): MovementRecord[] {
	return [...defaults, ...custom].sort((a, b) => a.name_en.localeCompare(b.name_en));
}

function fieldsFromDraft(draft: MovementDraft) {
	const movementId = ensureMovementId(draft.movement_id);
	if (
		validateDraft({ ...draft, movement_id: movementId }).length > 0 ||
		!draft.pattern ||
		!draft.load_type
	) {
		throw new Error('invalid_movement');
	}
	return {
		movement_id: movementId,
		name_en: draft.name_en.trim(),
		name_zh: draft.name_zh.trim(),
		pattern: draft.pattern,
		equipment: draft.equipment.trim(),
		laterality: draft.laterality,
		load_type: draft.load_type,
		aliases: draft.aliases,
		tags: draft.tags,
		active: draft.active,
		notes: draft.notes.trim()
	};
}

export async function listMovements(): Promise<MovementRecord[]> {
	const supabase = requireClient();
	const [{ data, error }, defaults] = await Promise.all([
		supabase.from('movements').select('*').order('name_en'),
		listDefaultMovements()
	]);
	if (error) throw error;
	return mergeLibrary((data ?? []).map(asMovement), defaults);
}

export async function listSelectableMovements(): Promise<MovementRecord[]> {
	const movements = await listMovements();
	return movements.filter((movement) => movement.active && !movement.hidden);
}

export async function getMovement(id: string): Promise<MovementRecord | null> {
	const supabase = requireClient();
	const { data, error } = await supabase.from('movements').select('*').eq('id', id).maybeSingle();
	if (error) throw error;
	if (data) return asMovement(data);
	const [{ data: fallback, error: defaultError }, hidden] = await Promise.all([
		supabase.from('default_movements').select('*').eq('id', id).maybeSingle(),
		listHiddenDefaultIds()
	]);
	if (defaultError) throw defaultError;
	return fallback ? asDefaultMovement(fallback, hidden.has(fallback.id)) : null;
}

export async function hideDefaultMovement(coachId: string, id: string): Promise<void> {
	const supabase = requireClient();
	const { error } = await supabase
		.from('hidden_default_movements')
		.upsert(
			{ coach_id: coachId, default_movement_id: id },
			{ onConflict: 'coach_id,default_movement_id' }
		);
	if (error) throw error;
}

export async function unhideDefaultMovement(id: string): Promise<void> {
	const supabase = requireClient();
	const { error } = await supabase
		.from('hidden_default_movements')
		.delete()
		.eq('default_movement_id', id);
	if (error) throw error;
}

export async function createMovement(
	coachId: string,
	draft: MovementDraft
): Promise<MovementRecord> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('movements')
		.insert({ coach_id: coachId, ...fieldsFromDraft(draft) })
		.select('*')
		.single();
	if (error) throw error;
	return asMovement(data);
}

export async function updateMovement(id: string, draft: MovementDraft): Promise<MovementRecord> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('movements')
		.update(fieldsFromDraft(draft))
		.eq('id', id)
		.select('*')
		.single();
	if (error) throw error;
	return asMovement(data);
}

export async function setMovementActive(id: string, active: boolean): Promise<MovementRecord> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('movements')
		.update({ active })
		.eq('id', id)
		.select('*')
		.single();
	if (error) throw error;
	return asMovement(data);
}

export async function applyMovementImport(
	coachId: string,
	drafts: MovementDraft[]
): Promise<MovementRecord[]> {
	if (drafts.length === 0) return [];
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('movements')
		.upsert(
			drafts.map((draft) => ({ coach_id: coachId, ...fieldsFromDraft(draft) })),
			{ onConflict: 'coach_id,movement_id' }
		)
		.select('*');
	if (error) throw error;
	return (data ?? []).map(asMovement);
}

function asNumber(value: number | string | null): number | null {
	if (value === null || value === undefined || value === '') return null;
	const parsed = typeof value === 'number' ? value : Number(value);
	return Number.isFinite(parsed) ? parsed : null;
}

function asSetLog(row: SetLogRecord): SetLogRecord {
	return {
		...row,
		load_kg: asNumber(row.load_kg),
		duration_seconds: asNumber(row.duration_seconds),
		reps: asNumber(row.reps),
		rpe: asNumber(row.rpe)
	};
}

function asPlannedSet(row: PlannedSetRecord): PlannedSetRecord {
	return {
		...row,
		load_kg: asNumber(row.load_kg),
		duration_seconds: asNumber(row.duration_seconds),
		reps: asNumber(row.reps)
	};
}

export async function listConfirmedSessionsForDay(performedOn: string): Promise<SessionRecord[]> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('sessions')
		.select('*')
		.eq('performed_on', performedOn)
		.eq('plan_state', 'confirmed')
		.order('created_at');
	if (error) throw error;
	return data ?? [];
}

export async function confirmSession(sessionId: string): Promise<SessionRecord> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('sessions')
		.update({ plan_state: 'confirmed' })
		.eq('id', sessionId)
		.select('*')
		.single();
	if (error) throw error;
	return data;
}

export async function listClientSessionDates(): Promise<
	Record<string, { last: string | null; next: string | null }>
> {
	const supabase = requireClient();
	const [{ data: sessions, error: sessionError }, { data: participants, error: participantError }] =
		await Promise.all([
			supabase.from('sessions').select('id, performed_on, plan_state'),
			supabase.from('session_participants').select('session_id, client_id')
		]);
	if (sessionError) throw sessionError;
	if (participantError) throw participantError;
	const today = new Date();
	const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
	const bySession = new Map((sessions ?? []).map((session) => [session.id, session]));
	const result: Record<string, { last: string | null; next: string | null }> = {};
	for (const row of participants ?? []) {
		const session = bySession.get(row.session_id);
		if (!session) continue;
		const current = result[row.client_id] ?? { last: null, next: null };
		if (session.performed_on < todayIso) {
			if (!current.last || session.performed_on > current.last) current.last = session.performed_on;
		} else if (session.plan_state === 'confirmed' || session.performed_on >= todayIso) {
			if (!current.next || session.performed_on < current.next) current.next = session.performed_on;
		}
		result[row.client_id] = current;
	}
	return result;
}

export async function loadLastSessionDraftForClients(
	clientIds: string[],
	excludeSessionId?: string
): Promise<SessionDraft | null> {
	if (clientIds.length === 0) return null;
	const sessions = await listSessions();
	for (const session of sessions) {
		if (excludeSessionId && session.id === excludeSessionId) continue;
		const participants = await listSessionParticipants(session.id);
		const ids = participants.map((participant) => participant.client_id);
		const matches = clientIds.length === ids.length && clientIds.every((id) => ids.includes(id));
		if (!matches && !(clientIds.length === 1 && ids.includes(clientIds[0] ?? ''))) continue;
		return loadSessionDraft(session.id);
	}
	return null;
}

export async function applyCopiedSessionPlan(
	coachId: string,
	sessionId: string,
	clientIds: string[],
	source: SessionDraft
): Promise<void> {
	const logs = await listSetLogsForClients(clientIds);
	const current = await loadSessionDraft(sessionId);
	if (!current) throw new Error('session_missing');
	const slots = cloneSlotsForCopy(source.slots, clientIds, (clientId, movementId, setCount) =>
		plannedSetsFromResult(
			movementId ? latestResultForClient(logs, clientId, movementId) : null,
			setCount
		)
	);
	await savePlannedSession(coachId, sessionId, {
		...current,
		session_type: source.session_type,
		duration_minutes: source.duration_minutes,
		slots
	});
}

export async function listSessions(): Promise<SessionRecord[]> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('sessions')
		.select('*')
		.order('performed_on', { ascending: false })
		.order('created_at', { ascending: false });
	if (error) throw error;
	return data ?? [];
}

export async function getSession(id: string): Promise<SessionRecord | null> {
	const supabase = requireClient();
	const { data, error } = await supabase.from('sessions').select('*').eq('id', id).maybeSingle();
	if (error) throw error;
	return data;
}

export async function listSessionParticipants(
	sessionId: string
): Promise<SessionParticipantRecord[]> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('session_participants')
		.select('*')
		.eq('session_id', sessionId)
		.order('created_at');
	if (error) throw error;
	return data ?? [];
}

export async function previousFourthSlotPattern(excludeSessionId?: string): Promise<string | null> {
	const supabase = requireClient();
	let query = supabase
		.from('sessions')
		.select('id')
		.order('performed_on', { ascending: false })
		.order('created_at', { ascending: false })
		.limit(8);
	if (excludeSessionId) {
		query = query.neq('id', excludeSessionId);
	}
	const { data: sessions, error } = await query;
	if (error) throw error;
	for (const session of sessions ?? []) {
		const { data: slots, error: slotError } = await supabase
			.from('session_slots')
			.select('pattern, position')
			.eq('session_id', session.id)
			.order('position');
		if (slotError) throw slotError;
		const fourth = (slots ?? []).find((slot) => slot.position === 4);
		if (fourth) return fourth.pattern;
	}
	return null;
}

export async function createPlannedSession(
	coachId: string,
	input: {
		performed_on: string;
		session_type: SessionDraft['session_type'];
		duration_minutes?: number;
		participant_ids: string[];
		prefillDefaults?: boolean;
	}
): Promise<SessionRecord> {
	if (!isSessionType(input.session_type) || input.participant_ids.length === 0) {
		throw new Error('invalid_session');
	}
	const supabase = requireClient();
	const previousFourth = await previousFourthSlotPattern();
	let slots = defaultSlots(previousFourth, input.participant_ids);
	if (input.prefillDefaults) {
		const [movements, logs, rules] = await Promise.all([
			listMovements(),
			listSetLogsForClients(input.participant_ids),
			listContraindications()
		]);
		const rulesByClient: Record<string, ContraindicationRecord[]> = {};
		for (const rule of rules) {
			if (!input.participant_ids.includes(rule.client_id)) continue;
			(rulesByClient[rule.client_id] ??= []).push(rule);
		}
		slots = prefillDefaultSlotMovements({
			slots,
			movements,
			rulesByClient,
			logs
		});
	}
	const { data: session, error } = await supabase
		.from('sessions')
		.insert({
			coach_id: coachId,
			performed_on: input.performed_on,
			session_type: input.session_type,
			status: 'planned',
			plan_state: 'draft',
			created_by_kind: 'coach',
			duration_minutes: input.duration_minutes ?? DEFAULT_SESSION_MINUTES,
			notes: ''
		})
		.select('*')
		.single();
	if (error) throw error;

	const { data: participants, error: participantError } = await supabase
		.from('session_participants')
		.insert(
			input.participant_ids.map((client_id) => ({
				coach_id: coachId,
				session_id: session.id,
				client_id
			}))
		)
		.select('*');
	if (participantError) throw participantError;

	await writeSessionSlots(coachId, session.id, participants ?? [], slots);
	return session;
}

export async function loadSessionDraft(sessionId: string): Promise<SessionDraft | null> {
	const session = await getSession(sessionId);
	if (!session) return null;
	const supabase = requireClient();
	const [{ data: participants, error: participantError }, { data: slots, error: slotError }] =
		await Promise.all([
			supabase.from('session_participants').select('*').eq('session_id', sessionId),
			supabase.from('session_slots').select('*').eq('session_id', sessionId).order('position')
		]);
	if (participantError) throw participantError;
	if (slotError) throw slotError;

	const [{ data: participantSlots, error: overrideError }, { data: plannedSets, error: setError }] =
		await Promise.all([
			supabase.from('participant_slots').select('*').eq('session_id', sessionId),
			supabase.from('planned_sets').select('*').eq('session_id', sessionId).order('set_number')
		]);
	if (overrideError) throw overrideError;
	if (setError) throw setError;

	const participantRows = participants ?? [];
	const slotRows = (slots ?? []) as SessionSlotRecord[];
	const overrideRows = (participantSlots ?? []) as ParticipantSlotRecord[];
	const setRows = ((plannedSets ?? []) as PlannedSetRecord[]).map(asPlannedSet);

	return {
		performed_on: session.performed_on,
		session_type: session.session_type,
		plan_state: session.plan_state,
		created_by_kind: session.created_by_kind,
		duration_minutes: session.duration_minutes,
		notes: session.notes,
		participant_ids: participantRows.map((row) => row.client_id),
		slots: slotRows.map((slot) => ({
			id: slot.id,
			position: slot.position,
			pattern: slot.pattern,
			movement_id: slot.movement_id,
			set_count: slot.set_count,
			participants: participantRows.map((participant) => {
				const override = overrideRows.find(
					(row) => row.participant_id === participant.id && row.slot_id === slot.id
				);
				const sets = setRows
					.filter((row) => row.participant_id === participant.id && row.slot_id === slot.id)
					.sort((a, b) => a.set_number - b.set_number)
					.map((row) => ({
						set_number: row.set_number,
						load_kg: formatOptionalNumber(row.load_kg),
						band_label: row.band_label ?? '',
						duration_seconds: formatOptionalNumber(row.duration_seconds),
						reps: formatOptionalNumber(row.reps)
					}));
				return {
					client_id: participant.client_id,
					movement_id: override?.movement_id ?? null,
					contraindication_decision: override?.contraindication_decision ?? 'none',
					sets:
						sets.length > 0
							? sets
							: Array.from({ length: slot.set_count }, (_, index) => ({
									set_number: index + 1,
									load_kg: '',
									band_label: '',
									duration_seconds: '',
									reps: ''
								}))
				};
			})
		}))
	};
}

async function writeSessionSlots(
	coachId: string,
	sessionId: string,
	participants: SessionParticipantRecord[],
	slots: SlotDraft[]
): Promise<void> {
	const supabase = requireClient();
	const { error: slotError } = await supabase.from('session_slots').insert(
		slots.map((slot, index) => ({
			id: slot.id,
			coach_id: coachId,
			session_id: sessionId,
			position: index + 1,
			pattern: slot.pattern,
			movement_id: slot.movement_id,
			set_count: slot.set_count
		}))
	);
	if (slotError) throw slotError;

	const participantByClient = new Map(participants.map((row) => [row.client_id, row]));
	const overrideRows = [];
	const plannedRows = [];
	for (const slot of slots) {
		for (const participant of slot.participants) {
			const participantRow = participantByClient.get(participant.client_id);
			if (!participantRow) continue;
			overrideRows.push({
				coach_id: coachId,
				session_id: sessionId,
				participant_id: participantRow.id,
				slot_id: slot.id,
				movement_id: participant.movement_id,
				contraindication_decision: participant.contraindication_decision
			});
			for (const set of participant.sets) {
				plannedRows.push({
					coach_id: coachId,
					session_id: sessionId,
					participant_id: participantRow.id,
					slot_id: slot.id,
					set_number: set.set_number,
					load_kg: parseOptionalNumber(set.load_kg),
					band_label: set.band_label.trim() || null,
					duration_seconds: parseOptionalNumber(set.duration_seconds),
					reps: parseOptionalNumber(set.reps)
				});
			}
		}
	}

	if (overrideRows.length > 0) {
		const { error } = await supabase.from('participant_slots').insert(overrideRows);
		if (error) throw error;
	}
	if (plannedRows.length > 0) {
		const { error } = await supabase.from('planned_sets').insert(plannedRows);
		if (error) throw error;
	}
}

export async function savePlannedSession(
	coachId: string,
	sessionId: string,
	draft: SessionDraft
): Promise<void> {
	if (!isSessionType(draft.session_type) || draft.participant_ids.length === 0) {
		throw new Error('invalid_session');
	}
	const supabase = requireClient();
	const { error: sessionError } = await supabase
		.from('sessions')
		.update({
			performed_on: draft.performed_on,
			session_type: draft.session_type,
			plan_state: draft.plan_state,
			duration_minutes: draft.duration_minutes,
			notes: draft.notes.trim()
		})
		.eq('id', sessionId);
	if (sessionError) throw sessionError;

	const { error: deleteSetsError } = await supabase
		.from('planned_sets')
		.delete()
		.eq('session_id', sessionId);
	if (deleteSetsError) throw deleteSetsError;
	const { error: deleteOverridesError } = await supabase
		.from('participant_slots')
		.delete()
		.eq('session_id', sessionId);
	if (deleteOverridesError) throw deleteOverridesError;
	const { error: deleteSlotsError } = await supabase
		.from('session_slots')
		.delete()
		.eq('session_id', sessionId);
	if (deleteSlotsError) throw deleteSlotsError;
	const { error: deleteParticipantsError } = await supabase
		.from('session_participants')
		.delete()
		.eq('session_id', sessionId);
	if (deleteParticipantsError) throw deleteParticipantsError;

	const { data: participants, error: participantError } = await supabase
		.from('session_participants')
		.insert(
			draft.participant_ids.map((client_id) => ({
				coach_id: coachId,
				session_id: sessionId,
				client_id
			}))
		)
		.select('*');
	if (participantError) throw participantError;

	await writeSessionSlots(
		coachId,
		sessionId,
		participants ?? [],
		draft.slots.map((slot, index) => ({ ...slot, position: index + 1 }))
	);
}

export async function listContraindications(clientId?: string): Promise<ContraindicationRecord[]> {
	const supabase = requireClient();
	let query = supabase.from('client_contraindications').select('*').order('created_at');
	if (clientId) query = query.eq('client_id', clientId);
	const { data, error } = await query;
	if (error) throw error;
	return data ?? [];
}

function contraindicationFields(draft: ContraindicationDraft) {
	if (!isValidContraindicationDraft(draft)) {
		throw new Error('invalid_contraindication');
	}
	return {
		movement_id: draft.target === 'movement' ? draft.movement_id : null,
		tag: draft.target === 'tag' ? normalizeTag(draft.tag) : null,
		description: draft.description.trim(),
		substitute_movement_id: draft.substitute_movement_id || null
	};
}

export async function createContraindication(
	coachId: string,
	clientId: string,
	draft: ContraindicationDraft
): Promise<ContraindicationRecord> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('client_contraindications')
		.insert({
			coach_id: coachId,
			client_id: clientId,
			...contraindicationFields(draft)
		})
		.select('*')
		.single();
	if (error) throw error;
	return data;
}

export async function deleteContraindication(id: string): Promise<void> {
	const supabase = requireClient();
	const { error } = await supabase.from('client_contraindications').delete().eq('id', id);
	if (error) throw error;
}

export async function listMcpAccessTokens(): Promise<McpAccessTokenRecord[]> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('mcp_access_tokens')
		.select('id, coach_id, name, token_prefix, created_at, last_used_at, revoked_at')
		.order('created_at', { ascending: false });
	if (error) throw error;
	return data ?? [];
}

export async function createMcpAccessToken(name: string): Promise<CreatedMcpAccessToken> {
	if (!isValidMcpTokenName(name)) {
		throw new Error('invalid_token_name');
	}
	const supabase = requireClient();
	const { data, error } = await supabase.rpc('create_mcp_access_token', {
		p_name: normalizeMcpTokenName(name)
	});
	if (error) throw error;
	const row = Array.isArray(data) ? data[0] : data;
	if (!row?.token) throw new Error('token_create_failed');
	return {
		id: row.id,
		name: row.name,
		token: row.token,
		token_prefix: row.token_prefix,
		created_at: row.created_at
	};
}

export async function revokeMcpAccessToken(id: string): Promise<void> {
	const supabase = requireClient();
	const { error } = await supabase.rpc('revoke_mcp_access_token', { p_id: id });
	if (error) throw error;
}

export async function restoreMcpAccessToken(id: string): Promise<void> {
	const supabase = requireClient();
	const { error } = await supabase.rpc('restore_mcp_access_token', { p_id: id });
	if (error) throw error;
}

export async function listSessionAgentEvents(
	sessionId: string
): Promise<{ id: string; action: 'created' | 'updated'; created_at: string }[]> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('session_agent_events')
		.select('id, action, created_at')
		.eq('session_id', sessionId)
		.order('created_at', { ascending: false });
	if (error) throw error;
	return data ?? [];
}

export async function listSetLogsForClients(clientIds: string[]): Promise<SetLogRecord[]> {
	if (clientIds.length === 0) return [];
	const supabase = requireClient();
	const { data, error } = await supabase.from('set_logs').select('*').in('client_id', clientIds);
	if (error) throw error;
	return ((data ?? []) as SetLogRecord[]).map(asSetLog);
}

function asSetDraft(row: SetDraftRecord): SetDraftRecord {
	return {
		...row,
		load_kg: asNumber(row.load_kg),
		duration_seconds: asNumber(row.duration_seconds),
		reps: asNumber(row.reps),
		rpe: asNumber(row.rpe)
	};
}

export async function loadSessionLogSnapshot(
	sessionId: string
): Promise<SessionLogSnapshot | null> {
	const session = await getSession(sessionId);
	if (!session) return null;
	const supabase = requireClient();
	const [
		{ data: participants, error: participantError },
		{ data: slots, error: slotError },
		{ data: participantSlots, error: overrideError },
		{ data: plannedSets, error: setError },
		{ data: clients, error: clientError },
		movements
	] = await Promise.all([
		supabase
			.from('session_participants')
			.select('*')
			.eq('session_id', sessionId)
			.order('created_at'),
		supabase.from('session_slots').select('*').eq('session_id', sessionId).order('position'),
		supabase.from('participant_slots').select('*').eq('session_id', sessionId),
		supabase.from('planned_sets').select('*').eq('session_id', sessionId).order('set_number'),
		supabase.from('clients').select('id, display_name'),
		listMovements()
	]);
	if (participantError) throw participantError;
	if (slotError) throw slotError;
	if (overrideError) throw overrideError;
	if (setError) throw setError;
	if (clientError) throw clientError;

	const names = new Map((clients ?? []).map((client) => [client.id, client.display_name]));
	return {
		session,
		participants: (participants ?? []).map((participant) => ({
			...participant,
			display_name: names.get(participant.client_id) ?? ''
		})),
		slots: slots ?? [],
		participant_slots: participantSlots ?? [],
		planned_sets: (plannedSets ?? []).map(asPlannedSet),
		movements: movements.map((movement) => ({
			id: movement.id,
			name_en: movement.name_en,
			name_zh: movement.name_zh,
			pattern: movement.pattern,
			load_type: movement.load_type,
			active: movement.active && !movement.hidden,
			aliases: movement.aliases ?? []
		})),
		cached_at: new Date().toISOString()
	};
}

export async function listLoggingState(sessionId: string): Promise<{
	drafts: SetDraftRecord[];
	logging_slots: LoggingSlotRecord[];
	conflicts: SetDraftConflictRecord[];
}> {
	const supabase = requireClient();
	const [
		{ data: drafts, error: draftError },
		{ data: loggingSlots, error: slotError },
		{ data: conflicts, error: conflictError }
	] = await Promise.all([
		supabase.from('set_drafts').select('*').eq('session_id', sessionId).order('set_number'),
		supabase.from('logging_slots').select('*').eq('session_id', sessionId),
		supabase.from('set_draft_conflicts').select('*').eq('status', 'open')
	]);
	if (draftError) throw draftError;
	if (slotError) throw slotError;
	if (conflictError) throw conflictError;
	const draftRows = (drafts ?? []).map(asSetDraft);
	const draftIds = new Set(draftRows.map((draft) => draft.id));
	return {
		drafts: draftRows,
		logging_slots: loggingSlots ?? [],
		conflicts: (conflicts ?? [])
			.filter((conflict) => draftIds.has(conflict.set_draft_id))
			.map((conflict) => ({
				id: conflict.id,
				coach_id: conflict.coach_id,
				set_draft_id: conflict.set_draft_id,
				current_payload:
					conflict.current_payload && typeof conflict.current_payload === 'object'
						? (conflict.current_payload as Record<string, unknown>)
						: {},
				incoming_payload:
					conflict.incoming_payload && typeof conflict.incoming_payload === 'object'
						? (conflict.incoming_payload as Record<string, unknown>)
						: {},
				status: conflict.status,
				created_at: conflict.created_at
			}))
	};
}

export type LoggingOperationResult = {
	status: 'applied' | 'conflict';
	session_status?: string;
	draft?: Record<string, unknown>;
	conflict?: {
		id: string;
		set_draft_id: string;
		current_payload: Record<string, unknown>;
		incoming_payload: Record<string, unknown>;
		status: string;
	};
	logging_slot?: Record<string, unknown>;
	conflict_id?: string;
};

export async function applyLoggingOperation(input: {
	idempotency_key: string;
	session_id: string;
	operation_kind: LoggingOperationKind;
	payload: Record<string, unknown>;
	base_version: number;
}): Promise<LoggingOperationResult> {
	const supabase = requireClient();
	const { data, error } = await supabase.rpc('apply_logging_operation', {
		p_idempotency_key: input.idempotency_key,
		p_session_id: input.session_id,
		p_operation_kind: input.operation_kind,
		p_payload: input.payload as Json,
		p_base_version: input.base_version
	});
	if (error) throw error;
	return data as LoggingOperationResult;
}

export async function listPackages(clientId?: string): Promise<PackageRecord[]> {
	const supabase = requireClient();
	let query = supabase.from('packages').select('*').order('block_number');
	if (clientId) query = query.eq('client_id', clientId);
	const { data, error } = await query;
	if (error) throw error;
	return data ?? [];
}

export async function listLedgerEntries(clientId?: string): Promise<LedgerEntryRecord[]> {
	const supabase = requireClient();
	let query = supabase.from('ledger_entries').select('*').order('created_at').order('id');
	if (clientId) query = query.eq('client_id', clientId);
	const { data, error } = await query;
	if (error) throw error;
	return data ?? [];
}

export async function createPackage(input: {
	client_id: string;
	capacity: number;
	payment_timing: PaymentTiming;
	idempotency_key: string;
	agreed_price_minor?: number | null;
	per_session_rate_minor?: number | null;
	currency?: string | null;
}): Promise<Json> {
	const supabase = requireClient();
	const { data, error } = await supabase.rpc('create_package', {
		p_client_id: input.client_id,
		p_capacity: input.capacity,
		p_payment_timing: input.payment_timing,
		p_idempotency_key: input.idempotency_key,
		p_agreed_price_minor: input.agreed_price_minor ?? null,
		p_per_session_rate_minor: input.per_session_rate_minor ?? null,
		p_currency: input.currency ?? null
	});
	if (error) throw error;
	return data;
}

export async function recordPayment(input: {
	client_id: string;
	package_id: string;
	idempotency_key: string;
	paid_on: string;
	amount_minor?: number | null;
	sessions?: number | null;
	method?: string | null;
	note?: string | null;
}): Promise<Json> {
	const supabase = requireClient();
	const { data, error } = await supabase.rpc('record_payment', {
		p_client_id: input.client_id,
		p_package_id: input.package_id,
		p_idempotency_key: input.idempotency_key,
		p_paid_on: input.paid_on,
		p_amount_minor: input.amount_minor ?? null,
		p_sessions: input.sessions ?? null,
		p_method: input.method ?? null,
		p_note: input.note ?? null
	});
	if (error) throw error;
	return data;
}

export async function recordComplimentary(input: {
	client_id: string;
	sessions: number;
	idempotency_key: string;
	package_id?: string | null;
	note?: string | null;
}): Promise<Json> {
	const supabase = requireClient();
	const { data, error } = await supabase.rpc('record_complimentary', {
		p_client_id: input.client_id,
		p_sessions: input.sessions,
		p_idempotency_key: input.idempotency_key,
		p_package_id: input.package_id ?? null,
		p_note: input.note ?? null
	});
	if (error) throw error;
	return data;
}

export async function reverseLedgerEntry(input: {
	entry_id: string;
	reason: string;
	idempotency_key: string;
}): Promise<Json> {
	const supabase = requireClient();
	const { data, error } = await supabase.rpc('reverse_ledger_entry', {
		p_entry_id: input.entry_id,
		p_reason: input.reason,
		p_idempotency_key: input.idempotency_key
	});
	if (error) throw error;
	return data;
}

export async function consumePackageSession(input: {
	client_id: string;
	session_id: string;
	idempotency_key: string;
	attendance?: 'attended' | 'absent' | 'cancelled' | 'no_show';
	attendance_event_id?: string | null;
}): Promise<Json> {
	const supabase = requireClient();
	const { data, error } = await supabase.rpc('consume_package_session', {
		p_client_id: input.client_id,
		p_session_id: input.session_id,
		p_idempotency_key: input.idempotency_key,
		p_attendance: input.attendance ?? 'attended',
		p_attendance_event_id: input.attendance_event_id ?? null
	});
	if (error) throw error;
	return data;
}
