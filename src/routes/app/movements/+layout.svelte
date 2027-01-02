<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from '#lib/components/Icon.svelte';
	import { movementLibrary, refreshMovements } from '#lib/movement-library.svelte.js';
	import { filterMovements, movementLabel, MOVEMENT_PATTERNS } from '#lib/movements.js';
	import { patternLabel } from '#lib/pattern-labels.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let query = $state('');
	let pattern = $state('');
	let includeInactive = $state(false);
	let includeHidden = $state(false);
	const locale = $derived(getLocale());
	const path = $derived(page.url.pathname);
	const isImport = $derived(path.includes('/movements/import'));
	const isIndex = $derived(/\/movements\/?$/.test(path.replace(/\/zh-tw(?=\/|$)/, '')));
	const selectedId = $derived(page.params.id ?? '');

	$effect(() => {
		void refreshMovements();
	});

	const visible = $derived(
		filterMovements(movementLibrary.items, {
			query,
			pattern,
			includeInactive,
			includeHidden
		}).sort((a, b) => movementLabel(a, locale).localeCompare(movementLabel(b, locale), locale))
	);

	function statusLabel(movement: (typeof visible)[number]): string {
		if (movement.hidden) return m.movement_hidden();
		if (!movement.active) return m.movement_inactive();
		if (movement.is_default) return m.movement_default();
		return m.movement_active();
	}
</script>

{#if isImport}
	{@render children()}
{:else}
	<main class="page">
		<div class="spread page-head">
			<h1>{m.movements_title()}</h1>
			<div class="row">
				<a
					class="icon-btn secondary"
					href={resolve(localizeHref('/app/movements/import') as Path)}
					aria-label={m.movements_import()}
					title={m.movements_import()}
				>
					<Icon name="upload" />
				</a>
				<a
					class="icon-btn"
					href={resolve(localizeHref('/app/movements/new') as Path)}
					aria-label={m.movements_add()}
					title={m.movements_add()}
				>
					<Icon name="plus" />
				</a>
			</div>
		</div>

		<div class={['master-detail', { 'show-detail': !isIndex }]}>
			<section class="pane-list stack">
				<label>
					{m.movements_search()}
					<input
						bind:value={query}
						placeholder={m.movements_search_placeholder()}
						autocomplete="off"
					/>
				</label>
				<div class="filters">
					<label>
						{m.movement_pattern()}
						<select bind:value={pattern}>
							<option value="">{m.movements_all_patterns()}</option>
							{#each MOVEMENT_PATTERNS as item (item)}
								<option value={item}>{patternLabel(item)}</option>
							{/each}
						</select>
					</label>
					<label class="row compact">
						<input type="checkbox" bind:checked={includeInactive} />
						{m.movements_show_inactive()}
					</label>
					<label class="row compact">
						<input type="checkbox" bind:checked={includeHidden} />
						{m.movements_show_hidden()}
					</label>
				</div>

				{#if movementLibrary.loading}
					<p>{m.loading()}</p>
				{:else if movementLibrary.error}
					<p class="error">{m.error_generic()}</p>
				{:else if visible.length === 0}
					<section class="empty-panel"><p>{m.movements_empty()}</p></section>
				{:else}
					<ul class="list phone-list">
						{#each visible as movement (movement.id)}
							<li>
								<a
									href={resolve(localizeHref(`/app/movements/${movement.id}`) as Path)}
									aria-current={selectedId === movement.id ? 'page' : undefined}
								>
									<span class="client-status">
										<strong>{movementLabel(movement, locale)}</strong>
										<span class="meta">
											{patternLabel(movement.pattern)} · {statusLabel(movement)}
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
									<th>{m.movement_name()}</th>
									<th>{m.movement_pattern()}</th>
									<th>{m.movement_load_type()}</th>
									<th>{m.movement_equipment()}</th>
									<th>{m.movement_status()}</th>
								</tr>
							</thead>
							<tbody>
								{#each visible as movement (movement.id)}
									<tr class={{ selected: selectedId === movement.id }}>
										<td>
											<a href={resolve(localizeHref(`/app/movements/${movement.id}`) as Path)}>
												{movementLabel(movement, locale)}
											</a>
										</td>
										<td>{patternLabel(movement.pattern)}</td>
										<td>{movement.load_type}</td>
										<td>{movement.equipment}</td>
										<td>{statusLabel(movement)}</td>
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
{/if}
