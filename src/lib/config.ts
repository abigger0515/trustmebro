import {
	PUBLIC_AUTH_STUB,
	PUBLIC_SUPABASE_PUBLISHABLE_KEY,
	PUBLIC_SUPABASE_URL
} from '$app/env/public';

export type PublicConfig = {
	supabaseUrl: string;
	supabasePublishableKey: string;
	authStubEnabled: boolean;
};

export function readPublicConfig(): PublicConfig {
	return {
		supabaseUrl: PUBLIC_SUPABASE_URL,
		supabasePublishableKey: PUBLIC_SUPABASE_PUBLISHABLE_KEY,
		authStubEnabled: PUBLIC_AUTH_STUB === 'true'
	};
}

export function isSupabaseConfigured(config: PublicConfig = readPublicConfig()): boolean {
	return Boolean(config.supabaseUrl && config.supabasePublishableKey);
}
