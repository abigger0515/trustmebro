<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { authState, initAuth } from '#lib/auth.svelte.js';
	import { getSupabase } from '#lib/supabase.js';

	let error = $state<string | null>(null);

	onMount(async () => {
		const supabase = getSupabase();
		if (!supabase) {
			error = m.config_missing_body();
			return;
		}

		// The client is created with detectSessionInUrl + PKCE, so it exchanges the
		// ?code= itself during initialization. Exchanging it again here fails because
		// the code verifier is already consumed, so only wait for that session.
		const url = new URL(window.location.href);
		const providerError =
			url.searchParams.get('error_description') ?? url.searchParams.get('error');
		const { data, error: sessionError } = await supabase.auth.getSession();
		if (sessionError) console.error('Auth callback session error', sessionError);
		if (providerError) console.error('Auth callback provider error', providerError);

		await initAuth();
		if (data.session || authState.user) {
			await goto(resolve(localizeHref('/app') as Path));
			return;
		}

		error = m.auth_error();
	});
</script>

<svelte:head>
	<title>{error ? m.auth_failed_title() : m.auth_callback()} · {m.app_name()}</title>
</svelte:head>

<main class="page">
	<section class="card stack">
		<h1>{error ? m.auth_failed_title() : m.auth_callback()}</h1>
		{#if error}
			<p class="error">{error}</p>
			<a class="back-link" href={resolve(localizeHref('/') as Path)}>{m.sign_in_title()}</a>
		{/if}
	</section>
</main>
