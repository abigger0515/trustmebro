<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { listClients } from '#lib/api.js';
	import type { ClientRecord } from '#lib/clients.js';

	let clients = $state<ClientRecord[]>([]);
	let includeArchived = $state(false);
	let loading = $state(true);
	let error = $state<string | null>(null);

	async function load() {
		loading = true;
		error = null;
		try {
			clients = await listClients(includeArchived);
		} catch {
			error = m.error_generic();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void includeArchived;
		void load();
	});
</script>

<svelte:head>
	<title>{m.clients_title()} · {m.app_name()}</title>
</svelte:head>

<main class="page stack">
	<div class="spread">
		<h1>{m.clients_title()}</h1>
		<a class="button" href={resolve(localizeHref('/app/clients/new') as Path)}>{m.clients_add()}</a>
	</div>

	<label class="row compact">
		<input type="checkbox" bind:checked={includeArchived} />
		{m.clients_show_archived()}
	</label>

	{#if loading}
		<p>{m.loading()}</p>
	{:else if error}
		<p class="error">{error}</p>
	{:else if clients.length === 0}
		<section class="card"><p>{m.clients_empty()}</p></section>
	{:else}
		<ul class="list">
			{#each clients as client (client.id)}
				<li>
					<a href={resolve(localizeHref(`/app/clients/${client.id}`) as Path)}>
						<span>{client.display_name}</span>
						<span class="muted">
							{client.status === 'archived' ? m.clients_archived() : m.clients_active()}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</main>
