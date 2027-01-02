<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getClient, listLedgerEntries, listPackages, recordPayment } from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { ClientRecord } from '#lib/clients.js';
	import {
		defaultPaymentAmountMinor,
		majorToMinor,
		minorToMajor,
		parseMoneyInput,
		type LedgerEntryRecord,
		type PackageRecord
	} from '#lib/ledger.js';

	let client = $state<ClientRecord | null>(null);
	let packages = $state<PackageRecord[]>([]);
	let entries = $state<LedgerEntryRecord[]>([]);
	let packageId = $state('');
	let paidOn = $state(new Date().toISOString().slice(0, 10));
	let amount = $state('');
	let sessions = $state('');
	let method = $state('');
	let note = $state('');
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let idempotencyKey = $state(crypto.randomUUID());

	const selected = $derived(packages.find((item) => item.id === packageId) ?? null);
	const currency = $derived(selected?.currency ?? authState.coach?.default_currency ?? 'TWD');

	async function load() {
		loading = true;
		error = null;
		try {
			const id = page.params.id ?? '';
			client = await getClient(id);
			if (!client) return;
			[packages, entries] = await Promise.all([
				listPackages(client.id),
				listLedgerEntries(client.id)
			]);
			const latest = packages.at(-1);
			packageId = latest?.id ?? '';
			if (latest) {
				amount = String(minorToMajor(defaultPaymentAmountMinor(latest, entries), latest.currency));
				sessions = String(latest.capacity);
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

	function onPackageChange() {
		if (!selected) return;
		amount = String(minorToMajor(defaultPaymentAmountMinor(selected, entries), selected.currency));
		sessions = String(selected.capacity);
	}

	async function submit(event: Event) {
		event.preventDefault();
		if (!client || !selected) return;
		const parsedAmount = parseMoneyInput(amount);
		const parsedSessions = sessions.trim() ? Number(sessions) : null;
		busy = true;
		error = null;
		try {
			await recordPayment({
				client_id: client.id,
				package_id: selected.id,
				idempotency_key: idempotencyKey,
				paid_on: paidOn,
				amount_minor: parsedAmount === null ? null : majorToMinor(parsedAmount, selected.currency),
				sessions: parsedSessions && parsedSessions > 0 ? parsedSessions : null,
				method: method.trim() || null,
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
	<title>{m.ledger_pay_title()} · {m.app_name()}</title>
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
	<h2>{m.ledger_pay_title()}</h2>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if !client}
		<p>{m.client_not_found()}</p>
	{:else if client.billing === 'non_billed'}
		<p class="muted">{m.ledger_non_billed()}</p>
	{:else if packages.length === 0}
		<p class="muted">{m.ledger_no_block()}</p>
	{:else}
		<form class="stack" onsubmit={submit}>
			<label>
				{m.clients_block_payment()}
				<select bind:value={packageId} onchange={onPackageChange}>
					{#each packages as pkg (pkg.id)}
						<option value={pkg.id}>#{pkg.block_number}</option>
					{/each}
				</select>
			</label>
			<label>
				{m.ledger_date()}
				<input type="date" bind:value={paidOn} />
			</label>
			<label>
				{m.ledger_sessions()}
				<input type="number" min="1" bind:value={sessions} />
			</label>
			<label>
				{m.ledger_amount_currency({ label: m.ledger_amount(), currency })}
				<input inputmode="decimal" bind:value={amount} />
			</label>
			<label>
				{m.ledger_method()}
				<input bind:value={method} maxlength="40" />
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
