import { m } from '#lib/paraglide/messages.js';
import { authState, signOut } from './auth.svelte';
import { clearLoggingCache, hasUnsyncedLogging } from './logging-sync';

export async function performCoachSignOut(): Promise<boolean> {
	const userId = authState.user?.id;
	if (userId && (await hasUnsyncedLogging(userId))) {
		if (!window.confirm(m.sign_out_unsynced())) return false;
	}
	if (userId) await clearLoggingCache(userId);
	else await clearLoggingCache();
	await signOut();
	return true;
}
