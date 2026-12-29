<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getClient, updateClient } from '#lib/api.js';
	import { isValidClientName, type ClientRecord } from '#lib/clients.js';

	let client = $state<ClientRecord | null>(null);
	let displayName = $state('');
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function load() {
		loading = true;
		error = null;
		try {
			client = await getClient(page.params.id ?? '');
			displayName = client?.display_name ?? '';
		} catch {
			error = m.error_generic();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void page.params.id;
		void load();
	});

	async function save(event: Event) {
		event.preventDefault();
		if (!client) return;
		if (!isValidClientName(displayName)) {
			error = m.client_name_required();
			return;
		}
		busy = true;
		error = null;
		try {
			client = await updateClient(client.id, { display_name: displayName });
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}

	async function setStatus(status: 'active' | 'archived') {
		if (!client) return;
		busy = true;
		error = null;
		try {
			client = await updateClient(client.id, { status });
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{m.client_edit_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack">
	<a class="phone-only muted" href={resolve(localizeHref('/app/clients') as Path)}>
		{m.clients_back()}
	</a>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if !client}
		<h2>{m.client_not_found()}</h2>
	{:else}
		<h2>{m.client_edit_title()}</h2>
		<form class="stack" onsubmit={save}>
			<label>
				{m.client_name()}
				<input bind:value={displayName} maxlength="80" />
			</label>
			{#if error}<p class="error">{error}</p>{/if}
			<button type="submit" disabled={busy}>{m.client_save()}</button>
		</form>
		{#if client.status === 'active'}
			<button type="button" class="danger" disabled={busy} onclick={() => setStatus('archived')}>
				{m.client_archive()}
			</button>
		{:else}
			<button type="button" class="secondary" disabled={busy} onclick={() => setStatus('active')}>
				{m.client_restore()}
			</button>
		{/if}
	{/if}
</section>
