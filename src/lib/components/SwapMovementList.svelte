<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		matchesMovementQuery,
		movementLabel,
		type MovementPattern,
		type MovementRecord
	} from '#lib/movements.js';
	import type { SetLogRecord } from '#lib/set-logs.js';
	import { swapCandidates } from '#lib/swap.js';

	let {
		movements,
		pattern,
		clientIds,
		clientNames = {},
		logs,
		includeId = null,
		onchange
	}: {
		movements: MovementRecord[];
		pattern: MovementPattern;
		clientIds: string[];
		clientNames?: Record<string, string>;
		logs: SetLogRecord[];
		includeId?: string | null;
		onchange: (movementId: string) => void;
	} = $props();

	let query = $state('');
	const locale = $derived(getLocale());
	const ranked = $derived(
		swapCandidates({ movements, pattern, clientIds, logs, includeId }).filter((row) =>
			matchesMovementQuery(row.movement, query)
		)
	);

	function recencyLabel(lastUsedByClient: Record<string, string | null>): string {
		if (clientIds.length <= 1) {
			const date = lastUsedByClient[clientIds[0] ?? ''];
			return date ? m.swap_last_used({ date }) : m.swap_never_used();
		}
		return clientIds
			.map((id) => {
				const date = lastUsedByClient[id];
				const name = clientNames[id] || id;
				return `${name}: ${date ?? m.swap_never_used()}`;
			})
			.join(' · ');
	}
</script>

<div class="stack">
	<label>
		{m.session_swap_movement()}
		<input bind:value={query} placeholder={m.movements_search_placeholder()} autocomplete="off" />
	</label>
	<div class="swap-list">
		{#each ranked as row (row.movement.id)}
			<button type="button" onclick={() => onchange(row.movement.id)}>
				<span>
					<strong>{movementLabel(row.movement, locale)}</strong>
					<span class="muted block">{recencyLabel(row.lastUsedByClient)}</span>
				</span>
			</button>
		{/each}
	</div>
</div>
