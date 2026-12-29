import { getSupabase } from './supabase';
import type { ClientRecord, CoachRecord } from './clients';
import { isValidClientName, normalizeClientName } from './clients';
import { isValidCurrency, normalizeCurrency } from './currency';
import {
	ensureMovementId,
	validateDraft,
	type MovementDraft,
	type MovementRecord
} from './movements';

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

export async function createClient(coachId: string, displayName: string): Promise<ClientRecord> {
	if (!isValidClientName(displayName)) {
		throw new Error('invalid_name');
	}
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('clients')
		.insert({
			coach_id: coachId,
			display_name: normalizeClientName(displayName),
			status: 'active'
		})
		.select('*')
		.single();
	if (error) throw error;
	return data;
}

export async function updateClient(
	id: string,
	patch: { display_name?: string; status?: 'active' | 'archived' }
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
		tags: row.tags ?? []
	};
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
	const { data, error } = await supabase.from('movements').select('*').order('name_en');
	if (error) throw error;
	return (data ?? []).map(asMovement);
}

export async function listSelectableMovements(): Promise<MovementRecord[]> {
	const supabase = requireClient();
	const { data, error } = await supabase
		.from('movements')
		.select('*')
		.eq('active', true)
		.order('name_en');
	if (error) throw error;
	return (data ?? []).map(asMovement);
}

export async function getMovement(id: string): Promise<MovementRecord | null> {
	const supabase = requireClient();
	const { data, error } = await supabase.from('movements').select('*').eq('id', id).maybeSingle();
	if (error) throw error;
	return data ? asMovement(data) : null;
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
