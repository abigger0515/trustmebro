<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		matchesMovementQuery,
		movementLabel,
		type MovementPattern,
		type MovementRecord
	} from '#lib/movements.js';
	import Icon from '#lib/components/Icon.svelte';
	import { patternLabel } from '#lib/pattern-labels.js';
	import type { SetLogRecord } from '#lib/set-logs.js';
	import { swapCandidates } from '#lib/swap.js';

	let {
		open = false,
		mode,
		movements,
		pattern = null,
		clientIds = [],
		clientNames = {},
		logs = [],
		includeId = null,
		onpick,
		onclose
	}: {
		open?: boolean;
		mode: 'add' | 'swap';
		movements: MovementRecord[];
		pattern?: MovementPattern | null;
		clientIds?: string[];
		clientNames?: Record<string, string>;
		logs?: SetLogRecord[];
		includeId?: string | null;
		onpick: (movementId: string) => void;
		onclose: () => void;
	} = $props();

	let query = $state('');
	const locale = $derived(getLocale());
	const title = $derived(mode === 'add' ? m.session_add_slot() : m.session_swap_movement());

	const rows = $derived.by(() => {
		if (mode === 'swap' && pattern) {
			return swapCandidates({
				movements,
				pattern,
				clientIds,
				logs,
				includeId
			}).filter((row) => matchesMovementQuery(row.movement, query));
		}
		return movements
			.filter(
				(movement) => movement.active && !movement.hidden && matchesMovementQuery(movement, query)
			)
			.sort((a, b) => movementLabel(a, locale).localeCompare(movementLabel(b, locale), locale))
			.map((movement) => ({
				movement,
				lastUsedByClient: {}
			}));
	});

	function recencyLabel(lastUsedByClient: Record<string, string | null>): string {
		if (mode !== 'swap') {
			return '';
		}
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

	function onKey(event: KeyboardEvent) {
		if (event.key === 'Escape') onclose();
	}

	$effect(() => {
		if (open) query = '';
	});
</script>

<svelte:window onkeydown={open ? onKey : undefined} />

{#if open}
	<div class="picker-backdrop">
		<button class="picker-dismiss" type="button" aria-label={m.dialog_cancel()} onclick={onclose}
		></button>
		<div
			class="picker-panel"
			role="dialog"
			aria-modal="true"
			aria-labelledby="picker-title"
			tabindex="-1"
		>
			<div class="spread">
				<h2 id="picker-title">{title}</h2>
				<button
					type="button"
					class="icon-btn ghost"
					aria-label={m.dialog_close()}
					title={m.dialog_close()}
					onclick={onclose}
				>
					<Icon name="x" />
				</button>
			</div>
			{#if mode === 'swap' && pattern}
				<p class="muted">{patternLabel(pattern)}</p>
			{/if}
			<label>
				{m.movements_search()}
				<input
					bind:value={query}
					placeholder={m.movements_search_placeholder()}
					autocomplete="off"
				/>
			</label>
			<div class="swap-list picker-list">
				{#each rows as row (row.movement.id)}
					<button type="button" onclick={() => onpick(row.movement.id)}>
						<span>
							<strong>{movementLabel(row.movement, locale)}</strong>
							{#if mode === 'swap'}
								<span class="muted block">{recencyLabel(row.lastUsedByClient)}</span>
							{:else}
								<span class="muted block">{patternLabel(row.movement.pattern)}</span>
							{/if}
						</span>
					</button>
				{/each}
			</div>
		</div>
	</div>
{/if}
