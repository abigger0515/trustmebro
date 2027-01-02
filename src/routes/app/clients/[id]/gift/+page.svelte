<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getClient, listPackages, recordComplimentary } from '#lib/api.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { ClientRecord } from '#lib/clients.js';
	import type { PackageRecord } from '#lib/ledger.js';

	let client = $state<ClientRecord | null>(null);
	let packages = $state<PackageRecord[]>([]);
	let sessions = $state('1');
	let note = $state('');
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let idempotencyKey = $state(crypto.randomUUID());

	async function load() {
		loading = true;
		error = null;
		try {
			const id = page.params.id ?? '';
			client = await getClient(id);
			if (client) packages = await listPackages(client.id);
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

	async function submit(event: Event) {
		event.preventDefault();
		if (!client) return;
		const count = Number(sessions);
		if (!Number.isInteger(count) || count < 1) {
			error = m.error_generic();
			return;
		}
		busy = true;
		error = null;
		try {
			await recordComplimentary({
				client_id: client.id,
				sessions: count,
				idempotency_key: idempotencyKey,
				package_id: packages.at(-1)?.id ?? null,
				note: note.trim() || null
			});
			await goto(resolve(localizeHref(`/app/clients/${client.id}`) as Path));
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{m.ledger_gift_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack">
	<a
		class="back-link icon-btn"
		href={resolve(localizeHref(`/app/clients/${page.params.id}`) as Path)}
		aria-label={m.clients_back()}
		title={m.clients_back()}
	>
		<Icon name="chevron-left" />
	</a>
	<h2>{m.ledger_gift_title()}</h2>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if !client}
		<p>{m.client_not_found()}</p>
	{:else if client.billing === 'non_billed'}
		<p class="muted">{m.ledger_non_billed()}</p>
	{:else}
		<form class="stack" onsubmit={submit}>
			<label>
				{m.ledger_sessions()}
				<input type="number" min="1" max="99" bind:value={sessions} />
			</label>
			<label>
				{m.ledger_note()}
				<input bind:value={note} maxlength="500" />
			</label>
			{#if error}<p class="error">{error}</p>{/if}
			<button type="submit" disabled={busy}>{m.ledger_save()}</button>
		</form>
	{/if}
</section>
