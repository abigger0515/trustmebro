<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { listClientSessionDates, listClients } from '#lib/api.js';
	import type { ClientRecord } from '#lib/clients.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let clients = $state<ClientRecord[]>([]);
	let dates = $state<Record<string, { last: string | null; next: string | null }>>({});
	let includeArchived = $state(false);
	let loading = $state(true);
	let error = $state<string | null>(null);
	const path = $derived(page.url.pathname.replace(/\/zh-tw(?=\/|$)/, ''));
	const isIndex = $derived(/\/clients\/?$/.test(path));
	const selectedId = $derived(page.params.id ?? '');
	const showingDetail = $derived(!isIndex);

	async function load() {
		loading = true;
		error = null;
		try {
			[clients, dates] = await Promise.all([
				listClients(includeArchived),
				listClientSessionDates()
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
			<label class="row compact tap-row">
				<input type="checkbox" bind:checked={includeArchived} />
				{m.clients_show_archived()}
			</label>

			{#if loading}
				<p>{m.loading()}</p>
			{:else if error}
				<p class="error">{error}</p>
			{:else if clients.length === 0}
				<section class="card empty-state"><p>{m.clients_empty()}</p></section>
			{:else}
				<ul class="list phone-list">
					{#each clients as client (client.id)}
						<li>
							<a
								href={resolve(localizeHref(`/app/clients/${client.id}`) as Path)}
								aria-current={selectedId === client.id ? 'page' : undefined}
							>
								<span>
									<strong>{client.display_name}</strong>
									<span class="muted block">{m.clients_block_placeholder()}</span>
								</span>
								<span class="client-row-meta muted">
									<span>{m.clients_last_session()}: {dates[client.id]?.last ?? '—'}</span>
									<span>{m.clients_next_session()}: {dates[client.id]?.next ?? '—'}</span>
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
								<th>{m.clients_last_session()}</th>
								<th>{m.clients_next_session()}</th>
							</tr>
						</thead>
						<tbody>
							{#each clients as client (client.id)}
								<tr class={{ selected: selectedId === client.id }}>
									<td>
										<a href={resolve(localizeHref(`/app/clients/${client.id}`) as Path)}>
											{client.display_name}
										</a>
									</td>
									<td class="muted">{m.clients_block_placeholder()}</td>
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
