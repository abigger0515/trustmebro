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
		confirmSession,
		listSessionAgentEvents,
		loadSessionDraft,
		savePlannedSession
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import type { ClientRecord } from '#lib/clients.js';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import MovementPickerPanel from '#lib/components/MovementPickerPanel.svelte';
	import SwapMovementList from '#lib/components/SwapMovementList.svelte';
	import {
		participantNeedsDecision,
		sessionNeedsDecision,
		type ContraindicationRecord
	} from '#lib/contraindications.js';
	import {
		movementLabel,
		MOVEMENT_PATTERNS,
		type MovementPattern,
		type MovementRecord
	} from '#lib/movements.js';
	import { patternLabel } from '#lib/pattern-labels.js';
	import {
		ADD_SLOT_PATTERNS,
		createPendingSlot,
		defaultMovementForPendingSlot,
		formatLastPatternLoad,
		lastPatternResult,
		movementsForPendingPattern,
		pendingSlotBlocksPlan
	} from '#lib/pending-slot.js';
	import {
		applyParticipantMovement,
		applySlotMovement,
		participantLastResult
	} from '#lib/session-plan.js';
	import {
		DEFAULT_SET_COUNT,
		effectiveMovementId,
		reorderSlots,
		resizeSets,
		SESSION_TYPES,
		slotPlanSummary,
		type SessionDraft,
		type SlotDraft
	} from '#lib/sessions.js';
	import type { SetLogRecord } from '#lib/set-logs.js';
	import {
		isSlotDragControl,
		isSlotMovementName,
		keyboardReorderDelta,
		LONG_PRESS_MS,
		MOUSE_DRAG_THRESHOLD_PX,
		movedBeyond,
		previewSlotOrder,
		slotIndexFromPoint,
		touchHoldIntent
	} from '#lib/slot-dnd.js';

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
	let autosaved = $state(false);
	let hydrated = $state(false);
	let skipAutosave = $state(true);
	let agentEvents = $state<{ action: 'created' | 'updated'; created_at: string }[]>([]);
	let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
	let draggedId = $state<string | null>(null);
	let dragIndex = $state<number | null>(null);
	let liftX = $state(0);
	let liftY = $state(0);
	let liftWidth = $state(0);
	let slotGrid = $state<HTMLElement | null>(null);
	let pressTimer: ReturnType<typeof setTimeout> | null = null;
	let pendingPress: {
		slotId: string;
		pointerId: number;
		startX: number;
		startY: number;
		pointerType: string;
		card: HTMLElement;
		allowDrag: boolean;
		openSwap: boolean;
	} | null = null;
	let grabOffsetX = 0;
	let grabOffsetY = 0;
	let manualScroll = false;
	let lastTouchY = 0;
	let expandedSlotId = $state<string | null>(null);
	let detailsOpen = $state(false);
	let picker = $state<{ mode: 'add' } | { mode: 'swap'; index: number } | null>(null);
	let pendingSlotIds = $state<string[]>([]);
	const locale = $derived(getLocale());
	const aiDraft = $derived(page.url.searchParams.get('ai') === '1');
	const pendingBlocked = $derived(pendingSlotBlocksPlan(pendingSlotIds));
	const confirmBlocked = $derived(
		pendingBlocked || (draft ? sessionNeedsDecision(draft.slots, rulesByClient, movements) : false)
	);
	const addPatterns = $derived(
		ADD_SLOT_PATTERNS.filter((pattern) => movementsForPendingPattern(movements, pattern).length > 0)
	);
	const displaySlots = $derived.by(() => {
		if (!draft) return [];
		if (!draggedId || dragIndex === null) return draft.slots;
		const from = draft.slots.findIndex((slot) => slot.id === draggedId);
		return from < 0 ? draft.slots : previewSlotOrder(draft.slots, from, dragIndex);
	});
	const draggedSlot = $derived(draft?.slots.find((slot) => slot.id === draggedId) ?? null);

	function clientName(id: string): string {
		return clients.find((client) => client.id === id)?.display_name ?? '';
	}

	function typeLabel(type: SessionDraft['session_type']): string {
		if (type === 'group') return m.session_type_group();
		if (type === 'homework') return m.session_type_homework();
		return m.session_type_one_to_one();
	}

	function summaryDate(iso: string): string {
		const [, month, day] = iso.split('-');
		return `${Number(month)}/${Number(day)}`;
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

	function slotSummary(slot: SlotDraft) {
		const participant = slotParticipant(slot);
		return slotPlanSummary(
			participant?.sets ?? [],
			slot.set_count,
			slotEffectiveMovement(slot)?.load_type ?? null
		);
	}

	function slotPlanLabel(slot: SlotDraft): string {
		const summary = slotSummary(slot);
		const repsSets = summary.reps ? `${summary.reps}×${summary.sets}` : `×${summary.sets}`;
		return [summary.load, repsSets].filter(Boolean).join('  ');
	}

	function slotWarningKind(slot: SlotDraft): 'decision' | 'kept' | 'substituted' | null {
		const participant = slotParticipant(slot);
		if (!participant) return null;
		if (slotNeedsDecision(slot)) return 'decision';
		if (participant.contraindication_decision === 'kept') return 'kept';
		if (participant.contraindication_decision === 'substituted') return 'substituted';
		return null;
	}

	function toggleExpanded(slotId: string) {
		expandedSlotId = expandedSlotId === slotId ? null : slotId;
	}

	function openSwapPicker(slotId: string) {
		if (!draft) return;
		const index = draft.slots.findIndex((slot) => slot.id === slotId);
		if (index < 0) return;
		picker = { mode: 'swap', index };
	}

	function slotMovementName(slot: SlotDraft): string {
		const movement = slotEffectiveMovement(slot);
		return movement ? movementLabel(movement, locale) : m.session_movement();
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
			pendingSlotIds = [];
			activeClientId = sessionDraft?.participant_ids[0] ?? '';
			if (sessionDraft) {
				logs = await listSetLogsForClients(sessionDraft.participant_ids);
				agentEvents = await listSessionAgentEvents(page.params.id ?? '');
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
			hydrated = true;
			skipAutosave = true;
		}
	}

	$effect(() => {
		void page.params.id;
		hydrated = false;
		skipAutosave = true;
		void load();
	});

	$effect(() => {
		if (!draft || !hydrated || loading || draggedId) return;
		const snapshot = JSON.stringify(draft);
		if (skipAutosave) {
			skipAutosave = false;
			return;
		}
		if (autosaveTimer) clearTimeout(autosaveTimer);
		autosaveTimer = setTimeout(() => {
			void autosave(snapshot);
		}, 700);
		return () => {
			if (autosaveTimer) clearTimeout(autosaveTimer);
		};
	});

	async function autosave(snapshot: string) {
		if (!draft || !authState.coach) return;
		if (JSON.stringify(draft) !== snapshot) return;
		if (pendingSlotBlocksPlan(pendingSlotIds)) return;
		if (sessionNeedsDecision(draft.slots, rulesByClient, movements)) return;
		try {
			await savePlannedSession(authState.coach.id, page.params.id ?? '', draft);
			autosaved = draft.plan_state === 'draft';
			saved = false;
		} catch {
			error = m.error_generic();
		}
	}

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

	function clearPress() {
		if (pressTimer) {
			clearTimeout(pressTimer);
			pressTimer = null;
		}
		pendingPress = null;
		manualScroll = false;
		window.removeEventListener('pointermove', onWindowPointerMove);
		window.removeEventListener('pointerup', onWindowPointerUp);
		window.removeEventListener('pointercancel', onWindowPointerUp);
		window.removeEventListener('touchmove', onWindowTouchMove);
		window.removeEventListener('touchend', onWindowTouchEnd);
		window.removeEventListener('touchcancel', onWindowTouchEnd);
	}

	function scrollFromTouch(clientY: number) {
		window.scrollBy(0, lastTouchY - clientY);
		lastTouchY = clientY;
	}

	function onWindowTouchMove(event: TouchEvent) {
		if (!pendingPress && !draggedId) return;
		const touch = event.touches[0];
		if (!touch || !pendingPress) return;
		const intent = touchHoldIntent(
			Boolean(draggedId),
			touch.clientX - pendingPress.startX,
			touch.clientY - pendingPress.startY
		);
		if (intent === 'drag') {
			event.preventDefault();
			updateLift(touch.clientX, touch.clientY);
			return;
		}
		if (intent === 'scroll' || manualScroll) {
			if (pressTimer) {
				clearTimeout(pressTimer);
				pressTimer = null;
			}
			manualScroll = true;
			event.preventDefault();
			scrollFromTouch(touch.clientY);
			return;
		}
		event.preventDefault();
	}

	function onWindowTouchEnd() {
		if (!pendingPress && !draggedId) return;
		settlePress(false);
	}

	function updateLift(clientX: number, clientY: number) {
		liftX = clientX - grabOffsetX;
		liftY = clientY - grabOffsetY;
		const edge = 72;
		if (clientY < edge) window.scrollBy(0, -18);
		else if (clientY > window.innerHeight - edge) window.scrollBy(0, 18);
		const next = slotIndexFromPoint(clientX, clientY, slotGrid ?? document);
		if (next !== null) dragIndex = next;
	}

	function finishDrop() {
		if (draft && draggedId && dragIndex !== null) {
			const from = draft.slots.findIndex((slot) => slot.id === draggedId);
			if (from >= 0 && from !== dragIndex) {
				draft = { ...draft, slots: reorderSlots(draft.slots, from, dragIndex) };
				saved = false;
			}
		}
		document.body.classList.remove('slot-dragging');
		draggedId = null;
		dragIndex = null;
		clearPress();
	}

	function beginDrag(press: NonNullable<typeof pendingPress>, clientX: number, clientY: number) {
		const rect = press.card.getBoundingClientRect();
		grabOffsetX = clientX - rect.left;
		grabOffsetY = clientY - rect.top;
		liftWidth = rect.width;
		liftX = rect.left;
		liftY = rect.top;
		draggedId = press.slotId;
		dragIndex = draft?.slots.findIndex((slot) => slot.id === press.slotId) ?? null;
		document.body.classList.add('slot-dragging');
		if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
			navigator.vibrate(18);
		}
	}

	function onCardPointerDown(event: PointerEvent, slotId: string) {
		if (draggedId) return;
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		const openSwap = isSlotMovementName(event.target);
		const allowDrag = openSwap || !isSlotDragControl(event.target);
		if (!allowDrag && event.pointerType === 'mouse') return;
		const card = event.currentTarget as HTMLElement;
		pendingPress = {
			slotId,
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			pointerType: event.pointerType,
			card,
			allowDrag,
			openSwap
		};
		manualScroll = false;
		lastTouchY = event.clientY;
		try {
			card.setPointerCapture(event.pointerId);
		} catch {
			// Some browsers reject capture after the pointer is already gone.
		}
		window.addEventListener('pointermove', onWindowPointerMove);
		window.addEventListener('pointerup', onWindowPointerUp);
		window.addEventListener('pointercancel', onWindowPointerUp);
		window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
		window.addEventListener('touchend', onWindowTouchEnd);
		window.addEventListener('touchcancel', onWindowTouchEnd);
		if (allowDrag && event.pointerType !== 'mouse') {
			pressTimer = setTimeout(() => {
				if (!pendingPress?.allowDrag) return;
				beginDrag(pendingPress, pendingPress.startX, pendingPress.startY);
				pressTimer = null;
			}, LONG_PRESS_MS);
		}
	}

	function onWindowPointerMove(event: PointerEvent) {
		if (pendingPress && event.pointerId !== pendingPress.pointerId) return;
		if (!draggedId && pendingPress) {
			const dx = event.clientX - pendingPress.startX;
			const dy = event.clientY - pendingPress.startY;
			if (pendingPress.pointerType === 'mouse') {
				if (pendingPress.allowDrag && movedBeyond(dx, dy, MOUSE_DRAG_THRESHOLD_PX)) {
					beginDrag(pendingPress, event.clientX, event.clientY);
				}
				return;
			}
			if (manualScroll || touchHoldIntent(false, dx, dy) === 'scroll') {
				if (pressTimer) {
					clearTimeout(pressTimer);
					pressTimer = null;
				}
				manualScroll = true;
			}
			return;
		}
		if (!draggedId) return;
		event.preventDefault();
		updateLift(event.clientX, event.clientY);
	}

	function settlePress(cancelled: boolean) {
		const press = pendingPress;
		const wasDragging = Boolean(draggedId);
		const scrolled = manualScroll;
		finishDrop();
		if (!cancelled && !wasDragging && press && !scrolled) {
			if (press.openSwap) {
				openSwapPicker(press.slotId);
			} else if (press.allowDrag) {
				toggleExpanded(press.slotId);
			}
		}
	}

	function onWindowPointerUp(event: PointerEvent) {
		if (pendingPress && event.pointerId !== pendingPress.pointerId) return;
		settlePress(event.type === 'pointercancel');
	}

	function onCardKey(event: KeyboardEvent, slotId: string) {
		if (event.target !== event.currentTarget || !draft) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			toggleExpanded(slotId);
			return;
		}
		const delta = keyboardReorderDelta(event.key);
		if (!delta) return;
		event.preventDefault();
		const index = draft.slots.findIndex((slot) => slot.id === slotId);
		if (index >= 0) moveSlot(index, delta);
	}

	function isPendingSlot(slotId: string): boolean {
		return pendingSlotIds.includes(slotId);
	}

	function pendingHint(slot: SlotDraft) {
		return lastPatternResult({
			logs,
			movements,
			clientId: slotClientId(slot) || activeClientId,
			pattern: slot.pattern
		});
	}

	function pendingHintLabel(slot: SlotDraft): string {
		const hint = pendingHint(slot);
		if (!hint) return '';
		return m.session_last_pattern({
			movement: movementLabel(hint.movement, locale),
			load: formatLastPatternLoad(hint.result),
			reps: String(hint.result.reps ?? '')
		});
	}

	function pendingMovements(slot: SlotDraft): MovementRecord[] {
		return movementsForPendingPattern(movements, slot.pattern, slot.movement_id);
	}

	function appendPendingSlot(pattern: MovementPattern, movement: MovementRecord | null) {
		if (!draft) return;
		const nextIndex = draft.slots.length;
		const slot = createPendingSlot({
			pattern,
			participantIds: draft.participant_ids,
			position: nextIndex + 1
		});
		draft = { ...draft, slots: [...draft.slots, slot] };
		if (movement) onMovementChange(nextIndex, movement.id);
		pendingSlotIds = [...pendingSlotIds, slot.id];
		expandedSlotId = slot.id;
		picker = null;
		saved = false;
		error = null;
	}

	function addSlotForPattern(pattern: MovementPattern) {
		appendPendingSlot(pattern, defaultMovementForPendingSlot(pattern, movements));
	}

	function addSlotWithMovement(movementId: string) {
		const movement = movementById(movementId);
		if (!movement) return;
		appendPendingSlot(movement.pattern, movement);
	}

	function applyPendingHint(index: number) {
		if (!draft) return;
		const slot = draft.slots[index];
		const hint = slot ? pendingHint(slot) : null;
		if (!hint) return;
		onMovementChange(index, hint.movement.id);
	}

	function confirmPendingSlot(slotId: string) {
		const slot = draft?.slots.find((item) => item.id === slotId);
		if (!slot?.movement_id) return;
		pendingSlotIds = pendingSlotIds.filter((id) => id !== slotId);
		if (expandedSlotId === slotId) expandedSlotId = null;
		saved = false;
		error = null;
	}

	function pickMovement(movementId: string) {
		if (!picker) return;
		if (picker.mode === 'add') {
			addSlotWithMovement(movementId);
			return;
		}
		onMovementChange(picker.index, movementId);
		picker = null;
	}

	function removeSlot(index: number) {
		if (!draft || draft.slots.length <= 1) return;
		const removedId = draft.slots[index]?.id;
		draft = {
			...draft,
			slots: draft.slots
				.filter((_, slotIndex) => slotIndex !== index)
				.map((slot, slotIndex) => ({ ...slot, position: slotIndex + 1 }))
		};
		if (removedId) {
			pendingSlotIds = pendingSlotIds.filter((id) => id !== removedId);
			if (expandedSlotId === removedId) expandedSlotId = null;
		}
		saved = false;
	}

	async function save(event: Event) {
		event.preventDefault();
		if (!draft || !authState.coach) return;
		if (pendingSlotBlocksPlan(pendingSlotIds)) {
			error = m.session_pending_required();
			return;
		}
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
			autosaved = false;
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}

	async function confirmCurrent() {
		if (!draft || !authState.coach) return;
		if (pendingSlotBlocksPlan(pendingSlotIds)) {
			error = m.session_pending_required();
			return;
		}
		if (sessionNeedsDecision(draft.slots, rulesByClient, movements)) {
			error = m.session_decision_required();
			return;
		}
		busy = true;
		error = null;
		try {
			draft = { ...draft, plan_state: 'confirmed' };
			await savePlannedSession(authState.coach.id, page.params.id ?? '', draft);
			await confirmSession(page.params.id ?? '');
			saved = true;
			autosaved = false;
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

<section class="stack builder-page">
	<a
		class="back-link icon-btn"
		href={resolve(localizeHref('/app/sessions') as Path)}
		aria-label={m.sessions_back()}
		title={m.sessions_back()}
	>
		<Icon name="chevron-left" />
	</a>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if !draft}
		<section class="card"><h2>{m.session_not_found()}</h2></section>
	{:else}
		<form class="stack" onsubmit={save}>
			{#if aiDraft}
				<p class="warn">{m.session_ai_draft_help()}</p>
			{/if}
			<div class="builder-summary">
				<div>
					<h1>{m.session_edit_title()}</h1>
					<p class="summary-line">
						{summaryDate(draft.performed_on)} · {typeLabel(draft.session_type)} ·
						{draft.duration_minutes}
						{m.session_minutes()} · {m.session_athlete_count({
							count: String(draft.participant_ids.length)
						})}
					</p>
					<p class="meta">
						{draft.plan_state === 'confirmed' ? m.session_plan_confirmed() : m.session_draft()}
						{#if draft.created_by_kind === 'agent'}
							· {m.session_created_by_agent()}
						{/if}
					</p>
				</div>
				<IconButton
					icon="pencil"
					label={detailsOpen ? m.session_hide_details() : m.session_edit_details()}
					onclick={() => (detailsOpen = !detailsOpen)}
				/>
			</div>
			{#if agentEvents[0]}
				<p class="muted">
					{m.session_edited_by_agent()} · {agentEvents[0].created_at.slice(0, 16).replace('T', ' ')}
				</p>
			{/if}
			{#if pendingBlocked}<p class="warn">{m.session_pending_required()}</p>{/if}
			{#if draft && sessionNeedsDecision(draft.slots, rulesByClient, movements)}<p class="warn">
					{m.session_decision_required()}
				</p>{/if}
			{#if saved}<p class="ok">
					{draft.plan_state === 'confirmed' ? m.session_confirmed() : m.session_saved()}
				</p>{/if}
			{#if detailsOpen}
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
			{/if}

			{#if draft.participant_ids.length > 1}
				<div class="athlete-chips" role="group" aria-label={m.session_clients()}>
					{#each draft.participant_ids as clientId (clientId)}
						<button
							type="button"
							class={['chip', activeClientId === clientId ? 'selected' : '']}
							onclick={() => (activeClientId = clientId)}
						>
							{clientName(clientId)}
						</button>
					{/each}
				</div>
			{/if}

			<p class="muted">{m.session_reorder_help()}</p>
			<div class="slot-grid" bind:this={slotGrid}>
				{#each displaySlots as slot, index (slot.id)}
					<!-- Keyboard reordering needs a focusable card without a visible handle. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
					<div
						class={[
							'stack',
							'slot-card',
							{
								placeholder: draggedId === slot.id,
								'slot-pending': isPendingSlot(slot.id),
								'slot-collapsed': !isPendingSlot(slot.id) && expandedSlotId !== slot.id,
								'slot-expanded': !isPendingSlot(slot.id) && expandedSlotId === slot.id
							}
						]}
						data-slot-index={index}
						role="group"
						tabindex="0"
						aria-label={isPendingSlot(slot.id)
							? `${m.session_pending_slot()}. ${patternLabel(slot.pattern)}.`
							: `${slotEffectiveMovement(slot) ? movementLabel(slotEffectiveMovement(slot)!, locale) : m.session_movement()}. ${slotPlanLabel(slot)}${slotSummary(slot).varies ? ' +' : ''}. ${patternLabel(slot.pattern)}. ${expandedSlotId === slot.id ? m.session_collapse_slot() : m.session_expand_slot()}. ${m.session_reorder_slot()}`}
						onpointerdown={(event) => {
							if (!isPendingSlot(slot.id)) onCardPointerDown(event, slot.id);
						}}
						onkeydown={(event) => {
							if (!isPendingSlot(slot.id)) onCardKey(event, slot.id);
						}}
					>
						{#if isPendingSlot(slot.id)}
							<div class="slot-pending-head">
								<p class="muted">
									{m.session_pending_slot()} · {patternLabel(slot.pattern)}
								</p>
								<IconButton
									icon="check"
									label={m.session_confirm_slot()}
									disabled={!slot.movement_id}
									onclick={() => confirmPendingSlot(slot.id)}
								/>
							</div>
							<label>
								{m.session_movement()}
								<select
									value={slot.movement_id ?? ''}
									onchange={(event) => onMovementChange(index, event.currentTarget.value)}
								>
									{#each pendingMovements(slot) as movement (movement.id)}
										<option value={movement.id}>{movementLabel(movement, locale)}</option>
									{/each}
								</select>
							</label>
							{#if pendingHint(slot)}
								<button
									type="button"
									class="last-pattern-hint"
									aria-label={m.session_apply_last_pattern()}
									title={m.session_apply_last_pattern()}
									onclick={() => applyPendingHint(index)}
								>
									{pendingHintLabel(slot)}
								</button>
							{/if}
							<IconButton
								icon="trash-2"
								label={m.session_remove_slot()}
								variant="danger"
								disabled={draft.slots.length <= 1}
								onclick={() => removeSlot(index)}
							/>
						{:else if draggedId === slot.id}
							<div class="slot-summary">
								<p class="slot-summary-line">
									<strong>
										{slotEffectiveMovement(slot)
											? movementLabel(slotEffectiveMovement(slot)!, locale)
											: m.session_movement()}
									</strong>
									<span>{slotPlanLabel(slot)}</span>
								</p>
							</div>
						{:else}
							<div class="spread slot-summary">
								<div>
									<p class="slot-summary-line">
										<button
											type="button"
											class="slot-movement-name"
											aria-label={m.session_swap_movement()}
											title={m.session_swap_movement()}
											onclick={(event) => {
												if (event.detail === 0) openSwapPicker(slot.id);
											}}
										>
											<strong>{slotMovementName(slot)}</strong>
										</button>
										<span>{slotPlanLabel(slot)}</span>
										{#if slotSummary(slot).varies}
											<span class="slot-varies" title={m.session_slot_varies()}>+</span>
										{/if}
										{#if slotWarningKind(slot)}
											<span
												class="slot-warn-mark"
												title={m.session_slot_warning()}
												aria-label={m.session_slot_warning()}
											>
												!
											</span>
										{/if}
									</p>
									<p class="muted slot-pattern">{patternLabel(slot.pattern)}</p>
								</div>
								{#if expandedSlotId === slot.id}
									<IconButton
										icon="chevron-up"
										label={m.session_collapse_slot()}
										onclick={() => (expandedSlotId = null)}
									/>
								{/if}
							</div>
							{#if expandedSlotId === slot.id}
								<div class="row">
									<IconButton
										icon="refresh-cw"
										label={m.session_swap_movement()}
										onclick={() => (picker = { mode: 'swap', index })}
									/>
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
								</div>
								<div class="slot-body stack">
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

									{#if slotParticipant(slot) && slotEffectiveMovement(slot)}
										{#if slotLastResult(slot)}
											<p class="ok">{lastResultLabel(slot)}</p>
										{:else}
											<p class="muted">{m.session_no_history()}</p>
										{/if}

										<div class="set-grid">
											<div class="set-head">
												<span></span>
												<span>{m.session_load()}</span>
												<span>{m.session_reps()}</span>
											</div>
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

										{#if slotParticipant(slot)?.contraindication_decision === 'substituted' && slotEffectiveMovement(slot)}
											<p class="warn">{substitutedLabel(slot)}</p>
										{:else if slotNeedsDecision(slot)}
											<div class="warn stack">
												<p>{m.session_contraindication_warning()}</p>
												<div class="row">
													<button
														type="button"
														onclick={() => keepMovement(index, slotClientId(slot))}
													>
														{m.session_keep_movement()}
													</button>
												</div>
												<SwapMovementList
													{movements}
													pattern={slot.pattern}
													clientIds={[slotClientId(slot)]}
													clientNames={{ [slotClientId(slot)]: clientName(slotClientId(slot)) }}
													{logs}
													onchange={(value: string) =>
														chooseSubstitute(index, slotClientId(slot), value)}
												/>
											</div>
										{:else if slotParticipant(slot)?.contraindication_decision === 'kept'}
											<p class="warn">{m.session_kept_warning()}</p>
										{/if}
									{/if}

									<IconButton
										icon="trash-2"
										label={m.session_remove_slot()}
										variant="danger"
										disabled={draft.slots.length <= 1}
										onclick={() => removeSlot(index)}
									/>
								</div>
							{/if}
						{/if}
					</div>
				{/each}
			</div>

			{#if draggedSlot}
				<section
					class="stack slot-lift"
					style={`left:${liftX}px;top:${liftY}px;width:${liftWidth}px`}
				>
					<p class="slot-summary-line">
						<strong>
							{slotEffectiveMovement(draggedSlot)
								? movementLabel(slotEffectiveMovement(draggedSlot)!, locale)
								: m.session_movement()}
						</strong>
						<span>{slotPlanLabel(draggedSlot)}</span>
					</p>
				</section>
			{/if}

			<div class="add-slot-row" role="group" aria-label={m.session_add_slot()}>
				<IconButton
					icon="search"
					label={m.session_search_movements()}
					onclick={() => (picker = { mode: 'add' })}
				/>
				<div class="add-slot-patterns">
					{#each addPatterns as pattern (pattern)}
						<button type="button" class="chip" onclick={() => addSlotForPattern(pattern)}>
							{patternLabel(pattern)}
						</button>
					{/each}
				</div>
			</div>

			<div class="builder-footer">
				{#if pendingBlocked}<p class="warn">{m.session_pending_required()}</p>{/if}
				<div class="builder-actions">
					{#if draft.plan_state === 'draft'}
						<button type="button" disabled={busy || confirmBlocked} onclick={confirmCurrent}>
							{m.session_confirm()}
						</button>
					{:else if pendingBlocked}
						<button type="button" disabled>
							<Icon name="play" size={18} />
							{m.today_start_session()}
						</button>
					{:else}
						<a
							class="button"
							href={resolve(localizeHref(`/app/sessions/${page.params.id}/log`) as Path)}
						>
							<Icon name="play" size={18} />
							{m.today_start_session()}
						</a>
					{/if}
					<button type="submit" class="secondary" disabled={busy || pendingBlocked}>
						{m.session_save()}
					</button>
				</div>
			</div>
			{#if autosaved}<p class="ok">{m.session_autosaved()}</p>{/if}
			{#if error}<p class="error">{error}</p>{/if}
		</form>
		<MovementPickerPanel
			open={Boolean(picker)}
			mode={picker?.mode ?? 'add'}
			{movements}
			pattern={picker?.mode === 'swap' ? (draft?.slots[picker.index]?.pattern ?? null) : null}
			clientIds={draft?.participant_ids ?? []}
			clientNames={Object.fromEntries(
				(draft?.participant_ids ?? []).map((id) => [id, clientName(id)])
			)}
			{logs}
			includeId={picker?.mode === 'swap' ? (draft?.slots[picker.index]?.movement_id ?? null) : null}
			onpick={pickMovement}
			onclose={() => (picker = null)}
		/>
	{/if}
</section>
