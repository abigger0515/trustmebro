<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { movementLabel } from '#lib/movements.js';
	import {
		COMMON_BANDS,
		describePlannedSet,
		formatDraftNumber,
		parseDraftNumber,
		plannedSetFor,
		type CachedMovement,
		type LocalConflict,
		type LocalSetDraft,
		type SessionLogSnapshot
	} from '#lib/logging.js';
	import type { MovementPattern, MovementRecord } from '#lib/movements.js';
	import { patternLabel } from '#lib/pattern-labels.js';
	import SlotMovementSelect from '#lib/components/SlotMovementSelect.svelte';

	export type AthleteLogRow = {
		participantId: string;
		athleteName: string;
		movement: CachedMovement | null;
		plannedMovement: CachedMovement | null;
		drafts: LocalSetDraft[];
	};

	let {
		pattern,
		slotMovement,
		athletes,
		snapshot,
		conflicts,
		movements,
		onConfirm,
		onEdit,
		onSwap
	}: {
		pattern: MovementPattern;
		slotMovement: CachedMovement | null;
		athletes: AthleteLogRow[];
		snapshot: SessionLogSnapshot;
		conflicts: LocalConflict[];
		movements: MovementRecord[];
		onConfirm: (draft: LocalSetDraft) => void;
		onEdit: (draft: LocalSetDraft, patch: Partial<LocalSetDraft>) => void;
		onSwap: (participantId: string, movementId: string) => void;
	} = $props();

	const locale = $derived(getLocale());
	let swappingId = $state('');
	let extraOpen = $state<Record<string, boolean>>({});

	function conflictFor(draft: LocalSetDraft): LocalConflict | undefined {
		return conflicts.find(
			(conflict) => conflict.set_key === draft.key && conflict.status === 'open'
		);
	}

	function statusLabel(draft: LocalSetDraft): string {
		if (conflictFor(draft) || draft.sync_status === 'conflict') return m.log_status_conflict();
		if (draft.completed && draft.sync_status === 'synced') return m.log_status_synced();
		if (draft.completed && draft.sync_status === 'pending') return m.log_status_pending();
		if (draft.completed) return m.log_status_local();
		if (draft.prefilled) return m.log_prefilled();
		return m.log_status_local();
	}

	function plannedLabel(athlete: AthleteLogRow, draft: LocalSetDraft): string {
		const planned = plannedSetFor(snapshot, athlete.participantId, draft.slot_id, draft.set_number);
		const loadType = athlete.plannedMovement?.load_type ?? draft.load_type;
		return describePlannedSet(planned, loadType);
	}
</script>

<section class="card stack logger">
	<div>
		<p class="muted">{patternLabel(pattern)}</p>
		<h2>{slotMovement ? movementLabel(slotMovement, locale) : m.session_movement()}</h2>
	</div>

	{#each athletes as athlete (athlete.participantId)}
		<article class="athlete-row stack">
			<div class="spread">
				<div>
					<h3>{athlete.athleteName}</h3>
					<p class="muted">
						{athlete.movement ? movementLabel(athlete.movement, locale) : m.session_movement()}
					</p>
					{#if athlete.plannedMovement && athlete.movement && athlete.plannedMovement.id !== athlete.movement.id}
						<p class="muted">
							{m.log_swapped({
								from: movementLabel(athlete.plannedMovement, locale),
								to: movementLabel(athlete.movement, locale)
							})}
						</p>
					{/if}
				</div>
				<button
					type="button"
					class="secondary"
					onclick={() =>
						(swappingId = swappingId === athlete.participantId ? '' : athlete.participantId)}
				>
					{m.log_swap()}
				</button>
			</div>

			{#if swappingId === athlete.participantId}
				<p class="muted">{m.log_swap_help()}</p>
				<SlotMovementSelect
					{movements}
					{pattern}
					value={athlete.movement?.id ?? ''}
					includeId={athlete.movement?.id ?? null}
					onchange={(value: string) => {
						if (!value) return;
						onSwap(athlete.participantId, value);
						swappingId = '';
					}}
				/>
			{/if}

			{#each athlete.drafts as draft (draft.key)}
				<div
					class={['set-card', draft.completed ? 'done' : '', conflictFor(draft) ? 'conflict' : '']}
				>
					<div class="spread">
						<strong>{m.session_set_n({ n: draft.set_number })}</strong>
						<span class="muted">
							{m.log_planned({ value: plannedLabel(athlete, draft) || '—' })}
							· {statusLabel(draft)}
						</span>
					</div>

					<div class="set-line">
						{#if draft.load_type === 'band'}
							<label>
								{m.session_band()}
								<input
									value={draft.band_label ?? ''}
									oninput={(event) => onEdit(draft, { band_label: event.currentTarget.value })}
								/>
							</label>
						{:else if draft.load_type === 'time'}
							<label>
								{m.session_seconds()}
								<input
									inputmode="numeric"
									value={formatDraftNumber(draft.duration_seconds)}
									oninput={(event) =>
										onEdit(draft, {
											duration_seconds: parseDraftNumber(event.currentTarget.value)
										})}
								/>
							</label>
						{:else}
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
						{/if}
						<label>
							{m.session_reps()}
							<input
								inputmode="numeric"
								value={formatDraftNumber(draft.reps)}
								oninput={(event) =>
									onEdit(draft, { reps: parseDraftNumber(event.currentTarget.value) })}
							/>
						</label>
						<button
							type="button"
							class="done-btn"
							disabled={draft.completed && !draft.dirty}
							onclick={() => onConfirm(draft)}
						>
							{draft.completed ? m.log_update_set() : m.log_done()}
						</button>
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
					{/if}

					<button
						type="button"
						class="more-link"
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

					{#if conflictFor(draft)}
						<p class="warn">{m.log_conflict_help()}</p>
					{/if}
				</div>
			{/each}
		</article>
	{/each}
</section>
