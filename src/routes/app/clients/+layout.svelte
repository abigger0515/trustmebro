<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { getLocale, localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		listClientSessionDates,
		listClients,
		listLedgerEntries,
		listPackages
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import type { ClientRecord } from '#lib/clients.js';
	import {
		amountOwedMinor,
		clientNeedsAttention,
		collectedInMonthMinor,
		compareClientsByDue,
		currentMonthKey,
		formatMoney,
		summarizeClientLedger,
		type ClientLedgerSummary,
		type LedgerEntryRecord,
		type PackageRecord
	} from '#lib/ledger.js';
	import { clientBadgeLabel, reminderLabel } from '#lib/ledger-labels.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let clients = $state<ClientRecord[]>([]);
	let packages = $state<PackageRecord[]>([]);
	let entries = $state<LedgerEntryRecord[]>([]);
	let dates = $state<Record<string, { last: string | null; next: string | null }>>({});
	let includeArchived = $state(false);
	let dueOnly = $state(false);
	let loading = $state(true);
	let error = $state<string | null>(null);
	const path = $derived(page.url.pathname.replace(/\/zh-tw(?=\/|$)/, ''));
	const isIndex = $derived(/\/clients\/?$/.test(path));
	const selectedId = $derived(page.params.id ?? '');
	const showingDetail = $derived(!isIndex);
	const locale = $derived(getLocale());
	const currency = $derived(authState.coach?.default_currency ?? 'TWD');
	const timeZone = $derived(authState.coach?.time_zone ?? 'Asia/Taipei');

	function summaryFor(client: ClientRecord): ClientLedgerSummary {
		return summarizeClientLedger(
			client.billing ?? 'billed',
			packages.filter((item) => item.client_id === client.id),
			entries.filter((item) => item.client_id === client.id)
		);
	}

	function owedFor(client: ClientRecord): number {
		return amountOwedMinor(summaryFor(client));
	}

	const visibleClients = $derived.by(() => {
		const rows = dueOnly
			? clients.filter((client) => clientNeedsAttention(summaryFor(client)))
			: clients;
		return [...rows].sort((a, b) =>
			compareClientsByDue(
				{
					name: a.display_name,
					owed: owedFor(a),
					attention: clientNeedsAttention(summaryFor(a))
				},
				{
					name: b.display_name,
					owed: owedFor(b),
					attention: clientNeedsAttention(summaryFor(b))
				}
			)
		);
	});

	const outstandingMinor = $derived(
		clients
			.filter((client) => client.status === 'active' || includeArchived)
			.reduce((sum, client) => sum + owedFor(client), 0)
	);
	const collectedMinor = $derived(
		collectedInMonthMinor(entries, currentMonthKey(timeZone), timeZone)
	);

	async function load() {
		loading = true;
		error = null;
		try {
			[clients, dates, packages, entries] = await Promise.all([
				listClients(includeArchived),
				listClientSessionDates(),
				listPackages(),
				listLedgerEntries()
			]);
		} catch {
			error = m.error_generic();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void includeArchived;
		void page.url.pathname;
		void load();
	});
</script>

<main class="page">
	{#if !showingDetail}
		<div class="spread page-head">
			<h1>{m.clients_title()}</h1>
			<a class="button" href={resolve(localizeHref('/app/clients/new') as Path)}>
				{m.clients_add()}
			</a>
		</div>
	{/if}

	<div class={['master-detail', { 'show-detail': showingDetail }]}>
		<section class="pane-list stack">
			{#if !loading && !error}
				<div class="who-owes">
					<div>
						<p class="meta">{m.clients_outstanding()}</p>
						<strong>{formatMoney(outstandingMinor, currency, locale)}</strong>
					</div>
					<div>
						<p class="meta">{m.clients_collected_month()}</p>
						<strong>{formatMoney(collectedMinor, currency, locale)}</strong>
					</div>
				</div>
			{/if}

			<div class="row">
				<div class="segmented" role="group" aria-label={m.clients_filter_due()}>
					<button type="button" class={{ selected: !dueOnly }} onclick={() => (dueOnly = false)}>
						{m.clients_filter_all()}
					</button>
					<button type="button" class={{ selected: dueOnly }} onclick={() => (dueOnly = true)}>
						{m.clients_filter_due()}
					</button>
				</div>
				<label class="row compact tap-row">
					<input type="checkbox" bind:checked={includeArchived} />
					{m.clients_show_archived()}
				</label>
			</div>

			{#if loading}
				<p>{m.loading()}</p>
			{:else if error}
				<p class="error">{error}</p>
			{:else if visibleClients.length === 0}
				<section class="empty-panel"><p>{m.clients_empty()}</p></section>
			{:else}
				<ul class="list phone-list">
					{#each visibleClients as client (client.id)}
						<li>
							<a
								href={resolve(localizeHref(`/app/clients/${client.id}`) as Path)}
								aria-current={selectedId === client.id ? 'page' : undefined}
							>
								<span class="client-status">
									<strong>{client.display_name}</strong>
									<span class="meta">
										{clientBadgeLabel(summaryFor(client))}
										{#if summaryFor(client).reminder}
											· {reminderLabel(summaryFor(client).reminder)}
										{/if}
										{#if owedFor(client) > 0}
											· {formatMoney(owedFor(client), currency, locale)}
										{/if}
										· {m.clients_next_session()}: {dates[client.id]?.next ?? '—'}
									</span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
				<div class="table-wrap desktop-table wide">
					<table>
						<thead>
							<tr>
								<th>{m.client_name()}</th>
								<th>{m.clients_block_payment()}</th>
								<th>{m.clients_owed()}</th>
								<th>{m.clients_last_session()}</th>
								<th>{m.clients_next_session()}</th>
							</tr>
						</thead>
						<tbody>
							{#each visibleClients as client (client.id)}
								<tr class={{ selected: selectedId === client.id }}>
									<td>
										<a href={resolve(localizeHref(`/app/clients/${client.id}`) as Path)}>
											{client.display_name}
										</a>
									</td>
									<td>
										{clientBadgeLabel(summaryFor(client))}
										{#if summaryFor(client).reminder}
											<span class="muted"> · {reminderLabel(summaryFor(client).reminder)}</span>
										{/if}
									</td>
									<td class="client-owed">
										{owedFor(client) > 0 ? formatMoney(owedFor(client), currency, locale) : '—'}
									</td>
									<td>{dates[client.id]?.last ?? '—'}</td>
									<td>{dates[client.id]?.next ?? '—'}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>
		<section class="pane-detail">
			{@render children()}
		</section>
	</div>
</main>
