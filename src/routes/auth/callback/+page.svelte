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

		const url = new URL(window.location.href);
		const code = url.searchParams.get('code');
		if (code) {
			const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
			if (exchangeError) {
				error = m.auth_error();
				return;
			}
		}

		await initAuth();
		if (authState.user) {
			await goto(resolve(localizeHref('/app') as Path));
			return;
		}

		error = m.auth_error();
	});
</script>

<svelte:head>
	<title>{m.auth_callback()} · {m.app_name()}</title>
</svelte:head>

<main class="page">
	<section class="card stack">
		<h1>{m.auth_callback()}</h1>
		{#if error}
			<p class="error">{error}</p>
			<a href={resolve(localizeHref('/') as Path)}>{m.sign_in_title()}</a>
		{/if}
	</section>
</main>
