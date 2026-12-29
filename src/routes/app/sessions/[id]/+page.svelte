<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		listClients,
		listContraindications,
		listMovements,
		listSetLogsForClients,
		loadSessionDraft,
		savePlannedSession
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import type { ClientRecord } from '#lib/clients.js';
	import SlotMovementSelect from '#lib/components/SlotMovementSelect.svelte';
	import {
		participantNeedsDecision,
		sessionNeedsDecision,
		type ContraindicationRecord
	} from '#lib/contraindications.js';
	import { movementLabel, MOVEMENT_PATTERNS, type MovementRecord } from '#lib/movements.js';
	import { patternLabel } from '#lib/pattern-labels.js';
	import {
		applyParticipantMovement,
		applySlotMovement,
		participantLastResult
	} from '#lib/session-plan.js';
	import {
		DEFAULT_SET_COUNT,
		effectiveMovementId,
		emptySets,
		newSlotId,
		reorderSlots,
		resizeSets,
		SESSION_TYPES,
		type SessionDraft,
		type SlotDraft
	} from '#lib/sessions.js';
	import type { SetLogRecord } from '#lib/set-logs.js';
	import { keyboardReorderDelta, slotIndexFromPoint } from '#lib/slot-dnd.js';

	let draft = $state<SessionDraft | null>(null);
	let clients = $state<ClientRecord[]>([]);
	let movements = $state<MovementRecord[]>([]);
	let logs = $state<SetLogRecord[]>([]);
	let rulesByClient = $state<Record<string, ContraindicationRecord[]>>({});
	let activeClientId = $state('');
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let saved = $state(false);
	let dragFrom = $state<number | null>(null);
	let dragOver = $state<number | null>(null);
	let slotGrid = $state<HTMLElement | null>(null);
	const locale = $derived(getLocale());

	function clientName(id: string): string {
		return clients.find((client) => client.id === id)?.display_name ?? '';
	}

	function movementById(id: string | null): MovementRecord | null {
		return movements.find((movement) => movement.id === id) ?? null;
	}

	function slotParticipant(slot: SlotDraft) {
		return (
			slot.participants.find((item) => item.client_id === activeClientId) ?? slot.participants[0]
		);
	}

	function slotEffectiveMovement(slot: SlotDraft) {
		const participant = slotParticipant(slot);
		return movementById(
			participant ? effectiveMovementId(slot.movement_id, participant.movement_id) : null
		);
	}

	function slotLastResult(slot: SlotDraft) {
		const participant = slotParticipant(slot);
		return participant ? participantLastResult(slot, participant, logs) : null;
	}

	function slotNeedsDecision(slot: SlotDraft) {
		const participant = slotParticipant(slot);
		return participant
			? participantNeedsDecision(
					slot.movement_id,
					participant,
					rulesByClient[participant.client_id] ?? [],
					movements
				)
			: false;
	}

	function substitutedLabel(slot: SlotDraft): string {
		const from = movementById(slot.movement_id);
		const to = slotEffectiveMovement(slot);
		return m.session_substituted({
			from: from ? movementLabel(from, locale) : '',
			to: to ? movementLabel(to, locale) : ''
		});
	}

	function slotClientId(slot: SlotDraft): string {
		return slotParticipant(slot)?.client_id ?? '';
	}

	function lastResultLabel(slot: SlotDraft): string {
		const last = slotLastResult(slot);
		if (!last) return '';
		const load =
			last.load_type === 'band'
				? (last.band_label ?? '')
				: last.load_type === 'time'
					? String(last.duration_seconds ?? '')
					: last.load_type === 'BW'
						? 'BW'
						: last.load_kg === null
							? ''
							: String(Number(last.load_kg));
		return m.session_last_result({ load, reps: String(last.reps ?? '') });
	}

	async function load() {
		loading = true;
		error = null;
		saved = false;
		try {
			const sessionId = page.params.id ?? '';
			const [sessionDraft, clientRows, movementRows] = await Promise.all([
				loadSessionDraft(sessionId),
				listClients(true),
				listMovements()
			]);
			draft = sessionDraft;
			clients = clientRows;
			movements = movementRows;
			activeClientId = sessionDraft?.participant_ids[0] ?? '';
			if (sessionDraft) {
				logs = await listSetLogsForClients(sessionDraft.participant_ids);
				const rules: Record<string, ContraindicationRecord[]> = {};
				await Promise.all(
					sessionDraft.participant_ids.map(async (clientId) => {
						rules[clientId] = await listContraindications(clientId);
					})
				);
				rulesByClient = rules;
			}
		} catch {
			error = m.error_generic();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void page.params.id;
		void load();
	});

	function updateSlot(index: number, next: SlotDraft) {
		if (!draft) return;
		draft = {
			...draft,
			slots: draft.slots.map((slot, slotIndex) => (slotIndex === index ? next : slot))
		};
		saved = false;
	}

	function onMovementChange(index: number, movementId: string) {
		if (!draft) return;
		const slot = draft.slots[index];
		updateSlot(
			index,
			applySlotMovement({
				slot,
				movement: movementById(movementId || null),
				movements,
				rulesByClient,
				logs
			})
		);
	}

	function onSetCountChange(index: number, value: string) {
		if (!draft) return;
		const slot = draft.slots[index];
		const count = Math.min(20, Math.max(1, Number(value) || DEFAULT_SET_COUNT));
		updateSlot(index, {
			...slot,
			set_count: count,
			participants: slot.participants.map((participant) => ({
				...participant,
				sets: resizeSets(participant.sets, count)
			}))
		});
	}

	function keepMovement(index: number, clientId: string) {
		if (!draft) return;
		const slot = draft.slots[index];
		const participant = slot.participants.find((item) => item.client_id === clientId);
		if (!participant) return;
		updateSlot(index, {
			...slot,
			participants: slot.participants.map((item) =>
				item.client_id === clientId
					? applyParticipantMovement({
							participant: item,
							slotMovement: movementById(slot.movement_id),
							rules: rulesByClient[clientId] ?? [],
							logs,
							setCount: slot.set_count,
							decision: 'kept'
						})
					: item
			)
		});
	}

	function chooseSubstitute(index: number, clientId: string, movementId: string) {
		if (!draft || !movementId) return;
		const slot = draft.slots[index];
		const participant = slot.participants.find((item) => item.client_id === clientId);
		if (!participant) return;
		updateSlot(index, {
			...slot,
			participants: slot.participants.map((item) =>
				item.client_id === clientId
					? applyParticipantMovement({
							participant: item,
							slotMovement: movementById(slot.movement_id),
							rules: rulesByClient[clientId] ?? [],
							logs,
							setCount: slot.set_count,
							overrideMovementId: movementId
						})
					: item
			)
		});
	}

	function moveSlot(index: number, direction: -1 | 1) {
		if (!draft) return;
		const next = index + direction;
		if (next < 0 || next >= draft.slots.length) return;
		draft = { ...draft, slots: reorderSlots(draft.slots, index, next) };
		saved = false;
	}

	function startDrag(event: PointerEvent, index: number) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		event.preventDefault();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		dragFrom = index;
		dragOver = index;
	}

	function moveDrag(event: PointerEvent) {
		if (dragFrom === null) return;
		const edge = 72;
		if (event.clientY < edge) window.scrollBy(0, -18);
		else if (event.clientY > window.innerHeight - edge) window.scrollBy(0, 18);
		const next = slotIndexFromPoint(event.clientX, event.clientY, slotGrid ?? document);
		if (next !== null) dragOver = next;
	}

	function endDrag() {
		if (draft && dragFrom !== null && dragOver !== null && dragFrom !== dragOver) {
			draft = { ...draft, slots: reorderSlots(draft.slots, dragFrom, dragOver) };
			saved = false;
		}
		dragFrom = null;
		dragOver = null;
	}

	function onHandleKey(event: KeyboardEvent, index: number) {
		const delta = keyboardReorderDelta(event.key);
		if (!delta) return;
		event.preventDefault();
		moveSlot(index, delta);
	}

	function addSlot() {
		if (!draft) return;
		draft = {
			...draft,
			slots: [
				...draft.slots,
				{
					id: newSlotId(),
					position: draft.slots.length + 1,
					pattern: 'core',
					movement_id: null,
					set_count: DEFAULT_SET_COUNT,
					participants: draft.participant_ids.map((client_id) => ({
						client_id,
						movement_id: null,
						contraindication_decision: 'none',
						sets: emptySets(DEFAULT_SET_COUNT)
					}))
				}
			]
		};
		saved = false;
	}

	function removeSlot(index: number) {
		if (!draft || draft.slots.length <= 1) return;
		draft = {
			...draft,
			slots: draft.slots
				.filter((_, slotIndex) => slotIndex !== index)
				.map((slot, slotIndex) => ({ ...slot, position: slotIndex + 1 }))
		};
		saved = false;
	}

	async function save(event: Event) {
		event.preventDefault();
		if (!draft || !authState.coach) return;
		if (sessionNeedsDecision(draft.slots, rulesByClient, movements)) {
			error = m.session_decision_required();
			return;
		}
		busy = true;
		error = null;
		saved = false;
		try {
			await savePlannedSession(authState.coach.id, page.params.id ?? '', draft);
			saved = true;
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{m.session_edit_title()} · {m.app_name()}</title>
</svelte:head>

<section class="stack">
	<a class="muted" href={resolve(localizeHref('/app/sessions') as Path)}>
		{m.sessions_back()}
	</a>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if !draft}
		<section class="card"><h2>{m.session_not_found()}</h2></section>
	{:else}
		<form class="stack" onsubmit={save}>
			<section class="card stack">
				<h2>{m.session_edit_title()}</h2>
				<div class="form-grid">
					<label>
						{m.session_date()}
						<input type="date" bind:value={draft.performed_on} required />
					</label>
					<label>
						{m.session_type()}
						<select bind:value={draft.session_type}>
							{#each SESSION_TYPES as type (type)}
								<option value={type}>
									{type === 'group'
										? m.session_type_group()
										: type === 'homework'
											? m.session_type_homework()
											: m.session_type_one_to_one()}
								</option>
							{/each}
						</select>
					</label>
					<label>
						{m.session_duration()}
						<input type="number" min="15" max="240" bind:value={draft.duration_minutes} />
					</label>
				</div>
				<p class="muted">
					{draft.participant_ids.map((id) => clientName(id)).join(', ')}
				</p>
			</section>

			{#if draft.participant_ids.length > 1}
				<div class="row participant-switch">
					{#each draft.participant_ids as clientId (clientId)}
						<button
							type="button"
							class={activeClientId === clientId ? '' : 'secondary'}
							onclick={() => (activeClientId = clientId)}
						>
							{clientName(clientId)}
						</button>
					{/each}
				</div>
			{/if}

			<p class="muted">{m.session_reorder_help()}</p>
			<div class="slot-grid" bind:this={slotGrid}>
				{#each draft.slots as slot, index (slot.id)}
					<section
						class={[
							'card',
							'stack',
							'slot-card',
							{
								dragging: dragFrom === index,
								'drop-target': dragFrom !== null && dragOver === index && dragFrom !== index
							}
						]}
						data-slot-index={index}
					>
						<div class="spread">
							<h3>{patternLabel(slot.pattern)}</h3>
							<button
								type="button"
								class="drag-handle"
								aria-label={m.session_reorder_slot()}
								onpointerdown={(event) => startDrag(event, index)}
								onpointermove={moveDrag}
								onpointerup={endDrag}
								onpointercancel={endDrag}
								onkeydown={(event) => onHandleKey(event, index)}
							>
								<span class="drag-handle-grip" aria-hidden="true">
									<span></span>
									<span></span>
									<span></span>
								</span>
							</button>
						</div>
						<label>
							{m.movement_pattern()}
							<select
								value={slot.pattern}
								onchange={(event) =>
									updateSlot(index, {
										...slot,
										pattern: event.currentTarget.value as SlotDraft['pattern']
									})}
							>
								{#each MOVEMENT_PATTERNS as pattern (pattern)}
									<option value={pattern}>{patternLabel(pattern)}</option>
								{/each}
							</select>
						</label>
						<SlotMovementSelect
							{movements}
							pattern={slot.pattern}
							value={slot.movement_id ?? ''}
							includeId={slot.movement_id}
							onchange={(value: string) => onMovementChange(index, value)}
						/>
						{#if slotParticipant(slot)?.contraindication_decision === 'substituted'}
							<label>
								{m.session_client_movement()}
								<select
									value={slotParticipant(slot)?.movement_id ?? ''}
									onchange={(event) =>
										chooseSubstitute(index, slotClientId(slot), event.currentTarget.value)}
								>
									{#each movements.filter((movement) => movement.active || movement.id === slotParticipant(slot)?.movement_id) as movement (movement.id)}
										<option value={movement.id}>{movementLabel(movement, locale)}</option>
									{/each}
								</select>
							</label>
						{/if}
						<label>
							{m.session_sets()}
							<input
								type="number"
								min="1"
								max="20"
								value={slot.set_count}
								onchange={(event) => onSetCountChange(index, event.currentTarget.value)}
							/>
						</label>

						{#if slotParticipant(slot) && slot.movement_id}
							{#if slotParticipant(slot)?.contraindication_decision === 'substituted' && slotEffectiveMovement(slot)}
								<p class="warn">{substitutedLabel(slot)}</p>
							{:else if slotNeedsDecision(slot)}
								<div class="warn stack">
									<p>{m.session_contraindication_warning()}</p>
									<div class="row">
										<button type="button" onclick={() => keepMovement(index, slotClientId(slot))}>
											{m.session_keep_movement()}
										</button>
									</div>
									<label>
										{m.session_choose_substitute()}
										<select
											onchange={(event) =>
												chooseSubstitute(index, slotClientId(slot), event.currentTarget.value)}
										>
											<option value="">{m.movement_choose()}</option>
											{#each movements.filter((movement) => movement.active) as movement (movement.id)}
												<option value={movement.id}>{movementLabel(movement, locale)}</option>
											{/each}
										</select>
									</label>
								</div>
							{:else if slotParticipant(slot)?.contraindication_decision === 'kept'}
								<p class="warn">{m.session_kept_warning()}</p>
							{/if}

							{#if slotLastResult(slot)}
								<p class="ok">{lastResultLabel(slot)}</p>
							{:else}
								<p class="muted">{m.session_no_history()}</p>
							{/if}

							<div class="set-grid">
								{#each slotParticipant(slot)?.sets ?? [] as set (set.set_number)}
									<div class="set-row">
										<span>{m.session_set_n({ n: String(set.set_number) })}</span>
										{#if slotEffectiveMovement(slot)?.load_type === 'band'}
											<input bind:value={set.band_label} placeholder={m.session_band()} />
										{:else if slotEffectiveMovement(slot)?.load_type === 'time'}
											<input
												bind:value={set.duration_seconds}
												inputmode="numeric"
												placeholder={m.session_seconds()}
											/>
										{:else}
											<input
												bind:value={set.load_kg}
												inputmode="decimal"
												placeholder={m.session_load()}
											/>
										{/if}
										<input
											bind:value={set.reps}
											inputmode="numeric"
											placeholder={m.session_reps()}
										/>
									</div>
								{/each}
							</div>
						{/if}

						<button
							type="button"
							class="secondary"
							disabled={draft.slots.length <= 1}
							onclick={() => removeSlot(index)}
						>
							{m.session_remove_slot()}
						</button>
					</section>
				{/each}
			</div>

			<div class="row">
				<button type="button" class="secondary" onclick={addSlot}>{m.session_add_slot()}</button>
				<button type="submit" disabled={busy}>{m.session_save()}</button>
			</div>
			{#if saved}<p class="ok">{m.session_saved()}</p>{/if}
			{#if error}<p class="error">{error}</p>{/if}
		</form>
	{/if}
</section>
