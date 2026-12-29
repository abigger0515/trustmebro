<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { listClients } from '#lib/api.js';
	import type { ClientRecord } from '#lib/clients.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let clients = $state<ClientRecord[]>([]);
	let includeArchived = $state(false);
	let loading = $state(true);
	let error = $state<string | null>(null);
	const path = $derived(page.url.pathname.replace(/\/zh-tw(?=\/|$)/, ''));
	const isIndex = $derived(/\/clients\/?$/.test(path));
	const selectedId = $derived(page.params.id ?? '');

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
		void page.url.pathname;
		void load();
	});
</script>

<main class="page">
	<div class="spread page-head">
		<h1>{m.clients_title()}</h1>
		<a class="button" href={resolve(localizeHref('/app/clients/new') as Path)}>{m.clients_add()}</a>
	</div>

	<div class={['master-detail', { 'show-detail': !isIndex }]}>
		<section class="pane-list stack">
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
				<ul class="list phone-list">
					{#each clients as client (client.id)}
						<li>
							<a
								href={resolve(localizeHref(`/app/clients/${client.id}`) as Path)}
								aria-current={selectedId === client.id ? 'page' : undefined}
							>
								<span>{client.display_name}</span>
								<span class="muted">
									{client.status === 'archived' ? m.clients_archived() : m.clients_active()}
								</span>
							</a>
						</li>
					{/each}
				</ul>
				<div class="table-wrap desktop-table">
					<table>
						<thead>
							<tr>
								<th>{m.client_name()}</th>
								<th>{m.client_status()}</th>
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
									<td>
										{client.status === 'archived' ? m.clients_archived() : m.clients_active()}
									</td>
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
