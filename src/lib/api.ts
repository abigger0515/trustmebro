import { getSupabase } from './supabase';
import type { ClientRecord, CoachRecord } from './clients';
import { isValidClientName, normalizeClientName } from './clients';
import { isValidCurrency, normalizeCurrency } from './currency';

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
