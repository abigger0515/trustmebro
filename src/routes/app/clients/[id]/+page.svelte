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
		listLedgerEntries,
		listMovements,
		listClientSessionDates,
		listPackages,
		listSetLogsForClients,
		updateClient
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import ClientLedger from '#lib/components/ClientLedger.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import { isValidClientName, type ClientBilling, type ClientRecord } from '#lib/clients.js';
	import {
		summarizeClientLedger,
		type LedgerEntryRecord,
		type PackageRecord
	} from '#lib/ledger.js';
	import {
		emptyContraindicationDraft,
		isValidContraindicationDraft,
		type ContraindicationDraft,
		type ContraindicationRecord
	} from '#lib/contraindications.js';
	import { movementLabel, type MovementRecord } from '#lib/movements.js';
	import type { SetLogRecord } from '#lib/set-logs.js';
	import { showUndoToast } from '#lib/toast.svelte.js';

	let client = $state<ClientRecord | null>(null);
	let displayName = $state('');
	let rules = $state<ContraindicationRecord[]>([]);
	let movements = $state<MovementRecord[]>([]);
	let logs = $state<SetLogRecord[]>([]);
	let draft = $state<ContraindicationDraft>(emptyContraindicationDraft());
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let confirmArchive = $state(false);
	let nextSession = $state<string | null>(null);
	let packages = $state<PackageRecord[]>([]);
	let ledger = $state<LedgerEntryRecord[]>([]);
	const locale = $derived(getLocale());
	const ledgerSummary = $derived(
		client
			? summarizeClientLedger(client.billing ?? 'billed', packages, ledger)
			: summarizeClientLedger('billed', [], [])
	);

	function movementName(id: string | null): string {
		const movement = movements.find((item) => item.id === id);
		return movement ? movementLabel(movement, locale) : '';
	}

	const historyByDate = $derived.by(() => {
		const groups: { date: string; rows: SetLogRecord[] }[] = [];
		for (const log of [...logs].sort((a, b) => (a.performed_on < b.performed_on ? 1 : -1))) {
			const existing = groups.find((group) => group.date === log.performed_on);
			if (existing) existing.rows.push(log);
			else groups.push({ date: log.performed_on, rows: [log] });
		}
		return groups;
	});

	const historyByMovement = $derived.by(() => {
		const groups: { movementId: string; rows: SetLogRecord[] }[] = [];
		for (const log of logs) {
			const existing = groups.find((group) => group.movementId === log.movement_id);
			if (existing) existing.rows.push(log);
			else groups.push({ movementId: log.movement_id, rows: [log] });
		}
		return groups.map((group) => ({
			movementId: group.movementId,
			rows: group.rows.sort((a, b) => (a.performed_on < b.performed_on ? 1 : -1)).slice(0, 6)
		}));
	});

	async function load() {
		loading = true;
		error = null;
		try {
			const id = page.params.id ?? '';
			client = await getClient(id);
			displayName = client?.display_name ?? '';
			if (client) {
				const [nextRules, nextMovements, nextLogs, dates, nextPackages, nextLedger] =
					await Promise.all([
						listContraindications(client.id),
						listMovements(),
						listSetLogsForClients([client.id]),
						listClientSessionDates(),
						listPackages(client.id),
						listLedgerEntries(client.id)
					]);
				rules = nextRules;
				movements = nextMovements;
				logs = nextLogs;
				nextSession = dates[client.id]?.next ?? null;
				packages = nextPackages;
				ledger = nextLedger;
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

	async function setBilling(billing: ClientBilling) {
		if (!client) return;
		busy = true;
		error = null;
		try {
			client = await updateClient(client.id, { billing });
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

	async function archiveClient() {
		confirmArchive = false;
		await setStatus('archived');
		showUndoToast({
			message: m.client_archived_toast(),
			undoLabel: m.undo(),
			onUndo: () => setStatus('active')
		});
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
	<title>{client?.display_name ?? m.client_edit_title()} · {m.app_name()}</title>
</svelte:head>

<section class="stack">
	<a
		class="back-link icon-btn"
		href={resolve(localizeHref('/app/clients') as Path)}
		aria-label={m.clients_back()}
		title={m.clients_back()}
	>
		<Icon name="chevron-left" />
	</a>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if !client}
		<h2>{m.client_not_found()}</h2>
	{:else}
		<header class="stack">
			<h1>{client.display_name}</h1>
			<p class="meta">{m.clients_next_session()}: {nextSession ?? '—'}</p>
		</header>
		<ClientLedger
			clientId={client.id}
			summary={ledgerSummary}
			entries={ledger}
			currency={authState.coach?.default_currency ?? 'TWD'}
			onchanged={load}
		/>
		<form class="stack" onsubmit={save}>
			<label>
				{m.client_name()}
				<input bind:value={displayName} maxlength="80" />
			</label>
			<div>
				<p class="meta">{m.client_billing()}</p>
				<div class="segmented" role="group" aria-label={m.client_billing()}>
					<button
						type="button"
						class={{ selected: (client.billing ?? 'billed') === 'billed' }}
						disabled={busy}
						onclick={() => setBilling('billed')}
					>
						{m.client_billed()}
					</button>
					<button
						type="button"
						class={{ selected: client.billing === 'non_billed' }}
						disabled={busy}
						onclick={() => setBilling('non_billed')}
					>
						{m.client_non_billed()}
					</button>
				</div>
			</div>
			{#if error}<p class="error">{error}</p>{/if}
			<div class="row">
				<button type="submit" disabled={busy}>{m.client_save()}</button>
				{#if client.status === 'active'}
					<IconButton
						icon="archive"
						label={m.client_archive()}
						variant="danger"
						disabled={busy}
						onclick={() => (confirmArchive = true)}
					/>
				{:else}
					<IconButton
						icon="archive-restore"
						label={m.client_restore()}
						disabled={busy}
						onclick={() => setStatus('active')}
					/>
				{/if}
			</div>
		</form>
	{/if}

	{#if client}
		<section class="stack">
			<h2>{m.client_history_dates()}</h2>
			{#if historyByDate.length === 0}
				<p class="muted">{m.client_history_empty()}</p>
			{:else}
				{#each historyByDate as group (group.date)}
					<div class="history-block">
						<strong>{group.date}</strong>
						<ul>
							{#each group.rows as row (row.id)}
								<li>
									{movementName(row.movement_id)} · {row.load_kg ?? row.band_label ?? '—'} × {row.reps ??
										'—'}
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			{/if}
		</section>

		<section class="stack">
			<h2>{m.client_history_trend()}</h2>
			{#if historyByMovement.length === 0}
				<p class="muted">{m.client_history_empty()}</p>
			{:else}
				{#each historyByMovement as group (group.movementId)}
					<div class="history-block">
						<strong>{movementName(group.movementId)}</strong>
						<p class="muted">
							{group.rows
								.map((row) => `${row.performed_on}: ${row.load_kg ?? row.band_label ?? '—'}`)
								.join(' · ')}
						</p>
					</div>
				{/each}
			{/if}
		</section>

		<section class="stack">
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
							<IconButton
								icon="trash-2"
								label={m.contraindication_remove()}
								variant="danger"
								disabled={busy}
								onclick={() => removeRule(rule.id)}
							/>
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

<ConfirmDialog
	open={confirmArchive}
	title={m.client_archive()}
	body={m.client_archive_confirm()}
	confirmLabel={m.client_archive()}
	danger
	onconfirm={archiveClient}
	oncancel={() => (confirmArchive = false)}
/>
