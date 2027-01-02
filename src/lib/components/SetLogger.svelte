<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { movementLabel } from '#lib/movements.js';
	import {
		COMMON_BANDS,
		collapsedSetLabel,
		describePlannedSet,
		formatDraftNumber,
		nextIncompleteSet,
		parseDraftNumber,
		plannedSetFor,
		stepNumeric,
		type CachedMovement,
		type LocalConflict,
		type LocalSetDraft,
		type SessionLogSnapshot
	} from '#lib/logging.js';
	import type { MovementPattern, MovementRecord } from '#lib/movements.js';
	import type { LogView } from '#lib/prefs.js';
	import type { SetLogRecord } from '#lib/set-logs.js';
	import IconButton from '#lib/components/IconButton.svelte';
	import SwapMovementList from '#lib/components/SwapMovementList.svelte';

	export type AthleteLogRow = {
		participantId: string;
		clientId: string;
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
		logs,
		view,
		loadStep,
		focusParticipantId,
		history,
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
		logs: SetLogRecord[];
		view: LogView;
		loadStep: number;
		focusParticipantId: string;
		history: string[];
		onConfirm: (draft: LocalSetDraft) => void;
		onEdit: (draft: LocalSetDraft, patch: Partial<LocalSetDraft>) => void;
		onSwap: (participantId: string, movementId: string) => void;
	} = $props();

	const locale = $derived(getLocale());
	let swappingId = $state('');
	let extraOpen = $state<Record<string, boolean>>({});
	let editingKey = $state('');

	function conflictFor(draft: LocalSetDraft): LocalConflict | undefined {
		return conflicts.find(
			(conflict) => conflict.set_key === draft.key && conflict.status === 'open'
		);
	}

	function plannedLabel(athlete: AthleteLogRow, draft: LocalSetDraft): string {
		const planned = plannedSetFor(snapshot, athlete.participantId, draft.slot_id, draft.set_number);
		const loadType = athlete.plannedMovement?.load_type ?? draft.load_type;
		return describePlannedSet(planned, loadType);
	}

	function visibleDrafts(athlete: AthleteLogRow): LocalSetDraft[] {
		if (view === 'all') return athlete.drafts;
		const next = nextIncompleteSet(
			athlete.drafts,
			athlete.participantId,
			athlete.drafts[0]?.slot_id ?? ''
		);
		const editing = athlete.drafts.find((draft) => draft.key === editingKey);
		if (editing) return [editing];
		return next ? [next] : [];
	}

	function clientNames(): Record<string, string> {
		return Object.fromEntries(athletes.map((athlete) => [athlete.clientId, athlete.athleteName]));
	}
</script>

<section class="stack logger">
	<div>
		<h2>{slotMovement ? movementLabel(slotMovement, locale) : m.session_movement()}</h2>
	</div>

	{#each athletes as athlete (athlete.participantId)}
		<article
			class={[
				'athlete-row',
				'stack',
				view === 'focus' ? 'compact-athlete' : '',
				focusParticipantId === athlete.participantId ? 'focus-target' : ''
			]}
		>
			<div class="spread">
				<div>
					<h3>{athlete.athleteName}</h3>
					{#if athlete.movement && (!slotMovement || athlete.movement.id !== slotMovement.id)}
						<p class="meta">
							{movementLabel(athlete.movement, locale)}
						</p>
					{/if}
					{#if athlete.plannedMovement && athlete.movement && athlete.plannedMovement.id !== athlete.movement.id}
						<p class="muted">
							{m.log_swapped({
								from: movementLabel(athlete.plannedMovement, locale),
								to: movementLabel(athlete.movement, locale)
							})}
						</p>
					{/if}
				</div>
				<IconButton
					icon="refresh-cw"
					label={m.session_swap_movement()}
					onclick={() =>
						(swappingId = swappingId === athlete.participantId ? '' : athlete.participantId)}
				/>
			</div>

			{#if swappingId === athlete.participantId}
				<p class="muted">{m.log_swap_help()}</p>
				<SwapMovementList
					{movements}
					{pattern}
					clientIds={[athlete.clientId]}
					clientNames={clientNames()}
					{logs}
					includeId={athlete.movement?.id ?? null}
					onchange={(value: string) => {
						if (!value) return;
						onSwap(athlete.participantId, value);
						swappingId = '';
					}}
				/>
			{/if}

			{#if view === 'focus'}
				<div class="collapsed-sets">
					{#each athlete.drafts.filter((draft) => draft.completed) as draft (draft.key)}
						<button type="button" onclick={() => (editingKey = draft.key)}>
							{collapsedSetLabel(draft)}
						</button>
					{/each}
				</div>
			{/if}

			{#each visibleDrafts(athlete) as draft (draft.key)}
				<div
					class={[
						'set-card',
						draft.completed ? 'done' : '',
						conflictFor(draft) ? 'conflict' : '',
						focusParticipantId === athlete.participantId ? 'focus-target' : ''
					]}
				>
					<p class="meta">
						{m.session_set_n({ n: draft.set_number })} · {m.log_planned({
							value: plannedLabel(athlete, draft) || '—'
						})}
					</p>

					{#if draft.load_type === 'band'}
						<label>
							{m.session_band()}
							<input
								value={draft.band_label ?? ''}
								oninput={(event) => onEdit(draft, { band_label: event.currentTarget.value })}
							/>
						</label>
					{:else}
						<div class="lift-readout" aria-hidden="true">
							<strong>
								{draft.load_type === 'time'
									? formatDraftNumber(draft.duration_seconds) || '—'
									: draft.load_type === 'BW' && (draft.load_kg === 0 || draft.load_kg === null)
										? '0'
										: formatDraftNumber(draft.load_kg) || '—'}
							</strong>
							<span>×</span>
							<strong>{formatDraftNumber(draft.reps) || '—'}</strong>
						</div>
						<div class="lift-steppers">
							{#if draft.load_type === 'time'}
								<div class="stepper">
									<button
										type="button"
										aria-label={m.log_decrease_seconds()}
										title={m.log_decrease_seconds()}
										onclick={() =>
											onEdit(draft, {
												duration_seconds: stepNumeric(draft.duration_seconds, -1)
											})}
									>
										−
									</button>
									<input
										inputmode="numeric"
										aria-label={m.session_seconds()}
										value={formatDraftNumber(draft.duration_seconds)}
										oninput={(event) =>
											onEdit(draft, {
												duration_seconds: parseDraftNumber(event.currentTarget.value)
											})}
									/>
									<button
										type="button"
										aria-label={m.log_increase_seconds()}
										title={m.log_increase_seconds()}
										onclick={() =>
											onEdit(draft, {
												duration_seconds: stepNumeric(draft.duration_seconds, 1)
											})}
									>
										+
									</button>
								</div>
							{:else}
								<div class="stepper">
									<button
										type="button"
										aria-label={m.log_decrease_load()}
										title={m.log_decrease_load()}
										onclick={() =>
											onEdit(draft, { load_kg: stepNumeric(draft.load_kg, -loadStep) })}
									>
										−
									</button>
									<input
										inputmode="decimal"
										aria-label={draft.load_type === 'BW' ? m.log_bodyweight() : m.session_load()}
										value={draft.load_type === 'BW' &&
										(draft.load_kg === 0 || draft.load_kg === null)
											? '0'
											: formatDraftNumber(draft.load_kg)}
										oninput={(event) =>
											onEdit(draft, { load_kg: parseDraftNumber(event.currentTarget.value) })}
									/>
									<button
										type="button"
										aria-label={m.log_increase_load()}
										title={m.log_increase_load()}
										onclick={() => onEdit(draft, { load_kg: stepNumeric(draft.load_kg, loadStep) })}
									>
										+
									</button>
								</div>
							{/if}
							<div class="stepper">
								<button
									type="button"
									aria-label={m.log_decrease_reps()}
									title={m.log_decrease_reps()}
									onclick={() => onEdit(draft, { reps: stepNumeric(draft.reps, -1) })}
								>
									−
								</button>
								<input
									inputmode="numeric"
									aria-label={m.session_reps()}
									value={formatDraftNumber(draft.reps)}
									oninput={(event) =>
										onEdit(draft, { reps: parseDraftNumber(event.currentTarget.value) })}
								/>
								<button
									type="button"
									aria-label={m.log_increase_reps()}
									title={m.log_increase_reps()}
									onclick={() => onEdit(draft, { reps: stepNumeric(draft.reps, 1) })}
								>
									+
								</button>
							</div>
						</div>
					{/if}

					<button
						type="button"
						class="done-btn focus-done"
						disabled={draft.completed && !draft.dirty}
						onclick={() => {
							onConfirm(draft);
							editingKey = '';
						}}
					>
						{draft.completed ? m.log_update_set() : m.log_done()}
					</button>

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

					<IconButton
						icon="sticky-note"
						label={m.log_notes()}
						variant="ghost"
						onclick={() => (extraOpen = { ...extraOpen, [draft.key]: !extraOpen[draft.key] })}
					/>
					{#if extraOpen[draft.key]}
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

	{#if history.length > 0}
		<aside class="history-pane stack desktop-only">
			<h3>{m.client_history_trend()}</h3>
			<ul class="flat-list">
				{#each history as line, index (index)}
					<li class="flat-row meta">{line}</li>
				{/each}
			</ul>
		</aside>
	{/if}
</section>
