import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, readPublicConfig } from './config';
import type { Database } from './database.types';

let client: SupabaseClient<Database> | null = null;

export function getSupabase(): SupabaseClient<Database> | null {
	if (!isSupabaseConfigured()) {
		return null;
	}

	if (!client) {
		const config = readPublicConfig();
		client = createClient(config.supabaseUrl, config.supabasePublishableKey, {
			auth: {
				persistSession: true,
				autoRefreshToken: true,
				detectSessionInUrl: true,
				flowType: 'pkce'
			}
		});
	}

	return client;
}
