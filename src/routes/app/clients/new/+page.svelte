<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { createClient } from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { isValidClientName } from '#lib/clients.js';

	let displayName = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function submit(event: Event) {
		event.preventDefault();
		if (!authState.coach) return;
		if (!isValidClientName(displayName)) {
			error = m.client_name_required();
			return;
		}
		busy = true;
		error = null;
		try {
			const client = await createClient(authState.coach.id, displayName);
			await goto(resolve(localizeHref(`/app/clients/${client.id}`) as Path));
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{m.client_new_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack">
	<a
		class="back-link icon-btn"
		href={resolve(localizeHref('/app/clients') as Path)}
		aria-label={m.clients_back()}
		title={m.clients_back()}
	>
		<Icon name="chevron-left" />
	</a>
	<h2>{m.client_new_title()}</h2>
	<form class="stack" onsubmit={submit}>
		<label>
			{m.client_name()}
			<input bind:value={displayName} maxlength="80" autocomplete="name" />
		</label>
		{#if error}<p class="error">{error}</p>{/if}
		<button type="submit" disabled={busy}>{m.client_create()}</button>
	</form>
</section>
