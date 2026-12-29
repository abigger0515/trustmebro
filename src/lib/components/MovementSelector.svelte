<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { listSelectableMovements } from '#lib/api.js';
	import { matchesMovementQuery, movementLabel, type MovementRecord } from '#lib/movements.js';

	let {
		value = $bindable(''),
		includeId = null
	}: {
		value?: string;
		includeId?: string | null;
	} = $props();

	let movements = $state<MovementRecord[]>([]);
	let query = $state('');
	let loading = $state(true);
	let error = $state<string | null>(null);
	const locale = $derived(getLocale());

	async function load() {
		loading = true;
		error = null;
		try {
			movements = await listSelectableMovements();
			if (includeId && !movements.some((movement) => movement.id === includeId)) {
				const { getMovement } = await import('#lib/api.js');
				const current = await getMovement(includeId);
				if (current) movements = [current, ...movements];
			}
		} catch {
			error = m.error_generic();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void includeId;
		void load();
	});

	const visible = $derived(movements.filter((movement) => matchesMovementQuery(movement, query)));
</script>

<div class="stack">
	<label>
		{m.movement_selector()}
		<input bind:value={query} placeholder={m.movements_search_placeholder()} />
	</label>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if error}
		<p class="error">{error}</p>
	{:else}
		<select bind:value size="6">
			<option value="">{m.movement_choose()}</option>
			{#each visible as movement (movement.id)}
				<option value={movement.id}>
					{movementLabel(movement, locale)}{movement.active ? '' : ` (${m.movement_inactive()})`}
				</option>
			{/each}
		</select>
	{/if}
</div>
