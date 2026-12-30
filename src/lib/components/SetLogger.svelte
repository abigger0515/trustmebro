<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { movementLabel } from '#lib/movements.js';
	import {
		COMMON_BANDS,
		displayLoad,
		formatDraftNumber,
		parseDraftNumber,
		type CachedMovement,
		type LocalConflict,
		type LocalSetDraft
	} from '#lib/logging.js';
	import type { MovementPattern, MovementRecord } from '#lib/movements.js';
	import { patternLabel } from '#lib/pattern-labels.js';
	import SlotMovementSelect from '#lib/components/SlotMovementSelect.svelte';

	let {
		athleteName,
		pattern,
		movement,
		plannedMovement,
		drafts,
		conflicts,
		movements,
		onConfirm,
		onEdit,
		onSwap
	}: {
		athleteName: string;
		pattern: MovementPattern;
		movement: CachedMovement | null;
		plannedMovement: CachedMovement | null;
		drafts: LocalSetDraft[];
		conflicts: LocalConflict[];
		movements: MovementRecord[];
		onConfirm: (draft: LocalSetDraft) => void;
		onEdit: (draft: LocalSetDraft, patch: Partial<LocalSetDraft>) => void;
		onSwap: (movementId: string) => void;
	} = $props();

	const locale = $derived(getLocale());
	let swapping = $state(false);
	let extraOpen = $state<Record<string, boolean>>({});

	function conflictFor(draft: LocalSetDraft): LocalConflict | undefined {
		return conflicts.find(
			(conflict) => conflict.set_key === draft.key && conflict.status === 'open'
		);
	}

	function bump(
		draft: LocalSetDraft,
		field: 'load_kg' | 'reps' | 'duration_seconds',
		delta: number
	) {
		const current = draft[field] ?? 0;
		onEdit(draft, { [field]: Math.max(0, Number((current + delta).toFixed(2))) });
	}

	function statusLabel(draft: LocalSetDraft): string {
		if (conflictFor(draft) || draft.sync_status === 'conflict') return m.log_status_conflict();
		if (draft.completed && draft.sync_status === 'synced') return m.log_status_synced();
		if (draft.completed && draft.sync_status === 'pending') return m.log_status_pending();
		if (draft.completed) return m.log_status_local();
		if (draft.prefilled) return m.log_prefilled();
		return m.log_status_local();
	}
</script>

<section class="card stack logger">
	<div class="spread">
		<div>
			<p class="muted">{patternLabel(pattern)} · {athleteName}</p>
			<h2>{movement ? movementLabel(movement, locale) : m.session_movement()}</h2>
			{#if plannedMovement && movement && plannedMovement.id !== movement.id}
				<p class="muted">
					{m.log_swapped({
						from: movementLabel(plannedMovement, locale),
						to: movementLabel(movement, locale)
					})}
				</p>
			{/if}
		</div>
		<button type="button" class="secondary" onclick={() => (swapping = !swapping)}>
			{m.log_swap()}
		</button>
	</div>

	{#if swapping}
		<p class="muted">{m.log_swap_help()}</p>
		<SlotMovementSelect
			{movements}
			{pattern}
			value={movement?.id ?? ''}
			includeId={movement?.id ?? null}
			onchange={(value: string) => {
				if (!value) return;
				onSwap(value);
				swapping = false;
			}}
		/>
	{/if}

	<div class="stack">
		{#each drafts as draft (draft.key)}
			<article
				class={['set-card', draft.completed ? 'done' : '', conflictFor(draft) ? 'conflict' : '']}
			>
				<div class="spread">
					<strong>{m.session_set_n({ n: draft.set_number })}</strong>
					<span class="muted">{statusLabel(draft)}</span>
				</div>

				{#if draft.load_type === 'band'}
					<div class="band-row">
						{#each COMMON_BANDS as band (band)}
							<button
								type="button"
								class={['chip', draft.band_label === band ? 'selected' : '']}
								onclick={() => onEdit(draft, { band_label: band, load_type: 'band' })}
							>
								{band}
							</button>
						{/each}
					</div>
					<label>
						{m.session_band()}
						<input
							value={draft.band_label ?? ''}
							oninput={(event) => onEdit(draft, { band_label: event.currentTarget.value })}
						/>
					</label>
				{:else if draft.load_type === 'time'}
					<div class="stepper">
						<button
							type="button"
							class="secondary"
							onclick={() => bump(draft, 'duration_seconds', -5)}
						>
							−
						</button>
						<label>
							{m.session_seconds()}
							<input
								inputmode="numeric"
								value={formatDraftNumber(draft.duration_seconds)}
								oninput={(event) =>
									onEdit(draft, { duration_seconds: parseDraftNumber(event.currentTarget.value) })}
							/>
						</label>
						<button
							type="button"
							class="secondary"
							onclick={() => bump(draft, 'duration_seconds', 5)}
						>
							+
						</button>
					</div>
				{:else}
					<div class="stepper">
						<button
							type="button"
							class="secondary"
							onclick={() => bump(draft, 'load_kg', draft.load_type === 'BW' ? -1 : -2.5)}
						>
							−
						</button>
						<label>
							{draft.load_type === 'BW' ? m.log_bodyweight() : m.session_load()}
							<input
								inputmode="decimal"
								value={draft.load_type === 'BW' && (draft.load_kg === 0 || draft.load_kg === null)
									? '0'
									: formatDraftNumber(draft.load_kg)}
								oninput={(event) =>
									onEdit(draft, { load_kg: parseDraftNumber(event.currentTarget.value) })}
							/>
						</label>
						<button
							type="button"
							class="secondary"
							onclick={() => bump(draft, 'load_kg', draft.load_type === 'BW' ? 1 : 2.5)}
						>
							+
						</button>
					</div>
				{/if}

				<div class="stepper">
					<button type="button" class="secondary" onclick={() => bump(draft, 'reps', -1)}>−</button>
					<label>
						{m.session_reps()}
						<input
							inputmode="numeric"
							value={formatDraftNumber(draft.reps)}
							oninput={(event) =>
								onEdit(draft, { reps: parseDraftNumber(event.currentTarget.value) })}
						/>
					</label>
					<button type="button" class="secondary" onclick={() => bump(draft, 'reps', 1)}>+</button>
				</div>

				<button
					type="button"
					class="secondary extra-toggle"
					onclick={() => (extraOpen = { ...extraOpen, [draft.key]: !extraOpen[draft.key] })}
				>
					{m.log_more()}
				</button>
				{#if extraOpen[draft.key]}
					<label>
						{m.log_rpe()}
						<input
							inputmode="decimal"
							value={formatDraftNumber(draft.rpe)}
							oninput={(event) =>
								onEdit(draft, { rpe: parseDraftNumber(event.currentTarget.value) })}
						/>
					</label>
					<label>
						{m.log_notes()}
						<input
							value={draft.notes}
							oninput={(event) => onEdit(draft, { notes: event.currentTarget.value })}
						/>
					</label>
				{/if}

				<p class="muted">{displayLoad(draft)} × {formatDraftNumber(draft.reps) || '—'}</p>

				{#if conflictFor(draft)}
					<p class="warn">{m.log_conflict_help()}</p>
				{/if}

				<button
					type="button"
					class="done-btn"
					disabled={draft.completed && !draft.dirty}
					onclick={() => onConfirm(draft)}
				>
					{draft.completed ? m.log_update_set() : m.log_done()}
				</button>
			</article>
		{/each}
	</div>
</section>
