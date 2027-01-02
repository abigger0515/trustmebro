<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { matchesMovementQuery, movementLabel, type MovementRecord } from '#lib/movements.js';
	import { movementsForSlot } from '#lib/sessions.js';
	import type { MovementPattern } from '#lib/movements.js';

	let {
		movements,
		pattern,
		value = '',
		includeId = null,
		onchange
	}: {
		movements: MovementRecord[];
		pattern: MovementPattern;
		value?: string;
		includeId?: string | null;
		onchange: (value: string) => void;
	} = $props();

	let query = $state('');
	let showAll = $state(false);
	const locale = $derived(getLocale());
	const pool = $derived.by(() => {
		const selected = movementsForSlot(
			movements.filter((movement) => !movement.hidden),
			pattern,
			showAll
		);
		if (includeId && !selected.some((movement) => movement.id === includeId)) {
			const current = movements.find((movement) => movement.id === includeId);
			return current ? [current, ...selected] : selected;
		}
		return selected;
	});
	const visible = $derived(pool.filter((movement) => matchesMovementQuery(movement, query)));
</script>

<div class="stack slot-select">
	<label>
		{m.session_movement()}
		<input bind:value={query} placeholder={m.movements_search_placeholder()} autocomplete="off" />
	</label>
	<label class="row compact">
		<input type="checkbox" bind:checked={showAll} />
		{m.session_show_all_movements()}
	</label>
	<select {value} onchange={(event) => onchange(event.currentTarget.value)}>
		<option value="">{m.movement_choose()}</option>
		{#each visible as movement (movement.id)}
			<option value={movement.id}>
				{movementLabel(movement, locale)}{movement.active ? '' : ` (${m.movement_inactive()})`}
			</option>
		{/each}
	</select>
</div>
