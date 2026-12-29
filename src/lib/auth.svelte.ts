import type { Session, User } from '@supabase/supabase-js';
import { getSupabase } from './supabase';
import type { CoachRecord } from './clients';

type AuthState = {
	ready: boolean;
	session: Session | null;
	user: User | null;
	coach: CoachRecord | null;
	error: string | null;
};

export const authState: AuthState = $state({
	ready: false,
	session: null,
	user: null,
	coach: null,
	error: null
});

function displayNameFromUser(user: User): string {
	const meta = user.user_metadata as Record<string, unknown>;
	const candidates = [meta.full_name, meta.name, meta.display_name, user.email];
	for (const candidate of candidates) {
		if (typeof candidate === 'string' && candidate.trim()) {
			return candidate.trim();
		}
	}
	return 'Coach';
}

export async function loadCoachWorkspace(): Promise<CoachRecord | null> {
	const supabase = getSupabase();
	if (!supabase || !authState.user) {
		authState.coach = null;
		return null;
	}

	const { data, error } = await supabase.rpc('ensure_coach_workspace', {
		p_display_name: displayNameFromUser(authState.user)
	});

	if (error) {
		authState.error = error.message;
		authState.coach = null;
		return null;
	}

	authState.coach = data;
	authState.error = null;
	return authState.coach;
}

export async function refreshCoach(): Promise<CoachRecord | null> {
	const supabase = getSupabase();
	if (!supabase || !authState.user) {
		authState.coach = null;
		return null;
	}

	const { data, error } = await supabase
		.from('coaches')
		.select('*')
		.eq('profile_id', authState.user.id)
		.maybeSingle();

	if (error) {
		authState.error = error.message;
		authState.coach = null;
		return null;
	}

	authState.coach = data;
	return authState.coach;
}

export async function initAuth(): Promise<void> {
	const supabase = getSupabase();
	if (!supabase) {
		authState.ready = true;
		return;
	}

	const { data } = await supabase.auth.getSession();
	authState.session = data.session;
	authState.user = data.session?.user ?? null;

	if (authState.user) {
		await refreshCoach();
		// Phase 1 auto-creates a coach workspace on first sign-in, except for the
		// local visitor stub used to verify the no-coach-access path.
		if (!authState.coach && authState.user.email !== 'visitor@localhost.test') {
			await loadCoachWorkspace();
		}
	}

	supabase.auth.onAuthStateChange((_event, session) => {
		authState.session = session;
		authState.user = session?.user ?? null;
		if (!session) {
			authState.coach = null;
		}
	});

	authState.ready = true;
}

export async function signInWithGoogle(): Promise<string | null> {
	const supabase = getSupabase();
	if (!supabase) {
		return 'Supabase is not configured';
	}

	const redirectTo = `${window.location.origin}/auth/callback`;
	const { error } = await supabase.auth.signInWithOAuth({
		provider: 'google',
		options: { redirectTo }
	});

	return error?.message ?? null;
}

export async function signInWithLocalStub(kind: 'coach' | 'visitor'): Promise<string | null> {
	const supabase = getSupabase();
	if (!supabase) {
		return 'Supabase is not configured';
	}

	const email = kind === 'coach' ? 'coach@localhost.test' : 'visitor@localhost.test';
	const { error } = await supabase.auth.signInWithPassword({
		email,
		password: 'local-dev-password'
	});

	if (error) {
		return error.message;
	}

	const { data } = await supabase.auth.getSession();
	authState.session = data.session;
	authState.user = data.session?.user ?? null;
	if (kind === 'coach') {
		await loadCoachWorkspace();
	} else {
		await refreshCoach();
	}
	return null;
}

export async function signOut(): Promise<void> {
	const supabase = getSupabase();
	if (supabase) {
		await supabase.auth.signOut();
	}
	authState.session = null;
	authState.user = null;
	authState.coach = null;
}
