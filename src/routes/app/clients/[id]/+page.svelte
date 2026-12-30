<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		createContraindication,
		deleteContraindication,
		getClient,
		listContraindications,
		listMovements,
		updateClient
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import { isValidClientName, type ClientRecord } from '#lib/clients.js';
	import {
		emptyContraindicationDraft,
		isValidContraindicationDraft,
		type ContraindicationDraft,
		type ContraindicationRecord
	} from '#lib/contraindications.js';
	import { movementLabel, type MovementRecord } from '#lib/movements.js';

	let client = $state<ClientRecord | null>(null);
	let displayName = $state('');
	let rules = $state<ContraindicationRecord[]>([]);
	let movements = $state<MovementRecord[]>([]);
	let draft = $state<ContraindicationDraft>(emptyContraindicationDraft());
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	const locale = $derived(getLocale());

	function movementName(id: string | null): string {
		const movement = movements.find((item) => item.id === id);
		return movement ? movementLabel(movement, locale) : '';
	}

	async function load() {
		loading = true;
		error = null;
		try {
			const id = page.params.id ?? '';
			client = await getClient(id);
			displayName = client?.display_name ?? '';
			if (client) {
				[rules, movements] = await Promise.all([listContraindications(client.id), listMovements()]);
			}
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

	async function addRule(event: Event) {
		event.preventDefault();
		if (!client || !authState.coach) return;
		if (!isValidContraindicationDraft(draft)) {
			error = m.contraindication_invalid();
			return;
		}
		busy = true;
		error = null;
		try {
			await createContraindication(authState.coach.id, client.id, draft);
			draft = emptyContraindicationDraft();
			rules = await listContraindications(client.id);
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}

	async function removeRule(id: string) {
		if (!client) return;
		busy = true;
		error = null;
		try {
			await deleteContraindication(id);
			rules = await listContraindications(client.id);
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

<section class="stack">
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

	{#if client}
		<section class="card stack">
			<h2>{m.contraindications_title()}</h2>
			<p class="muted">{m.contraindications_help()}</p>
			{#if rules.length === 0}
				<p class="muted">{m.contraindications_empty()}</p>
			{:else}
				<ul class="list">
					{#each rules as rule (rule.id)}
						<li class="invalid-row">
							<span>
								<strong>
									{rule.movement_id ? movementName(rule.movement_id) : rule.tag}
								</strong>
								<span class="muted block">
									{rule.description || m.contraindication_no_note()}
									{#if rule.substitute_movement_id}
										· {m.contraindication_substitute()}: {movementName(rule.substitute_movement_id)}
									{/if}
								</span>
							</span>
							<button
								type="button"
								class="secondary"
								disabled={busy}
								onclick={() => removeRule(rule.id)}
							>
								{m.contraindication_remove()}
							</button>
						</li>
					{/each}
				</ul>
			{/if}

			<form class="stack" onsubmit={addRule}>
				<label>
					{m.contraindication_target()}
					<select bind:value={draft.target}>
						<option value="tag">{m.contraindication_by_tag()}</option>
						<option value="movement">{m.contraindication_by_movement()}</option>
					</select>
				</label>
				{#if draft.target === 'tag'}
					<label>
						{m.movement_tags()}
						<input bind:value={draft.tag} placeholder={m.movement_tags_hint()} />
					</label>
				{:else}
					<label>
						{m.session_movement()}
						<select bind:value={draft.movement_id}>
							<option value="">{m.movement_choose()}</option>
							{#each movements as movement (movement.id)}
								<option value={movement.id}>{movementLabel(movement, locale)}</option>
							{/each}
						</select>
					</label>
				{/if}
				<label>
					{m.contraindication_note()}
					<input bind:value={draft.description} maxlength="500" />
				</label>
				<label>
					{m.contraindication_substitute_optional()}
					<select bind:value={draft.substitute_movement_id}>
						<option value="">{m.contraindication_no_substitute()}</option>
						{#each movements.filter((movement) => movement.active) as movement (movement.id)}
							<option value={movement.id}>{movementLabel(movement, locale)}</option>
						{/each}
					</select>
				</label>
				<button type="submit" disabled={busy}>{m.contraindication_add()}</button>
			</form>
		</section>
	{/if}
</section>
