<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { loadSessionLogSnapshot, listMovements } from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import SetLogger from '#lib/components/SetLogger.svelte';
	import {
		actualMovementId,
		confirmSet,
		editSet,
		hydrateDrafts,
		plannedMovementId,
		swapLoggingMovement,
		type CachedMovement,
		type LocalSetDraft,
		type LoggingSessionState
	} from '#lib/logging.js';
	import {
		currentSyncStatus,
		flushLoggingQueue,
		loadCachedSession,
		pendingOperations,
		persistSessionState,
		queueOperation,
		refreshFromServer,
		resolveConflictOperation,
		startSessionOperation,
		swapOperation,
		upsertSetOperation
	} from '#lib/logging-sync.js';
	import { type MovementRecord } from '#lib/movements.js';
	import { patternLabel } from '#lib/pattern-labels.js';

	let sessionState = $state<LoggingSessionState | null>(null);
	let movements = $state<MovementRecord[]>([]);
	let activeParticipantId = $state('');
	let activeSlotId = $state('');
	let loading = $state(true);
	let error = $state<string | null>(null);
	let pendingCount = $state(0);
	let loadGeneration = 0;
	const sessionId = $derived(page.params.id ?? '');
	const syncStatus = $derived(
		sessionState ? currentSyncStatus(sessionState, pendingCount) : 'local'
	);
	const participants = $derived(sessionState?.snapshot.participants ?? []);
	const slots = $derived(sessionState?.snapshot.slots ?? []);
	const activeParticipant = $derived(
		participants.find((participant) => participant.id === activeParticipantId) ?? participants[0]
	);
	const activeSlot = $derived(slots.find((slot) => slot.id === activeSlotId) ?? slots[0]);

	function movementById(id: string | null): CachedMovement | null {
		if (!id || !sessionState) return null;
		return (
			sessionState.snapshot.movements.find((movement) => movement.id === id) ??
			movements.find((movement) => movement.id === id) ??
			null
		);
	}

	function participantSlot(participantId: string, slotId: string) {
		return sessionState?.snapshot.participant_slots.find(
			(row) => row.participant_id === participantId && row.slot_id === slotId
		);
	}

	function draftsFor(participantId: string, slotId: string): LocalSetDraft[] {
		return (sessionState?.drafts ?? [])
			.filter((draft) => draft.participant_id === participantId && draft.slot_id === slotId)
			.sort((a, b) => a.set_number - b.set_number);
	}

	function statusText(): string {
		if (syncStatus === 'conflict') return m.log_status_conflict();
		if (syncStatus === 'pending') return m.log_status_pending();
		if (syncStatus === 'synced') return m.log_status_synced();
		return m.log_status_local();
	}

	async function persistAndSync(next: LoggingSessionState) {
		if (!authState.user) return;
		sessionState = next;
		try {
			await persistSessionState(authState.user.id, next);
		} catch {
			// Keep the in-memory log even if the device cache write fails.
		}
		if (navigator.onLine) {
			sessionState = await flushLoggingQueue(authState.user.id, next);
		}
		pendingCount = (await pendingOperations(authState.user.id)).filter(
			(item) => item.session_id === sessionId
		).length;
	}

	async function load() {
		const generation = ++loadGeneration;
		loading = true;
		error = null;
		try {
			const userId = authState.user?.id;
			if (!userId) return;
			let next = await loadCachedSession(userId, sessionId);
			try {
				const snapshot = await loadSessionLogSnapshot(sessionId);
				if (!snapshot) {
					error = m.session_not_found();
					sessionState = null;
					return;
				}
				if (snapshot.session.plan_state !== 'confirmed') {
					error = m.log_not_confirmed();
					sessionState = null;
					return;
				}
				movements = await listMovements();
				const cached = next;
				next = {
					snapshot: {
						...snapshot,
						movements:
							snapshot.movements.length > 0
								? snapshot.movements
								: movements.map((movement) => ({
										id: movement.id,
										name_en: movement.name_en,
										name_zh: movement.name_zh,
										pattern: movement.pattern,
										load_type: movement.load_type,
										active: movement.active,
										aliases: movement.aliases
									}))
					},
					drafts: cached?.drafts ?? [],
					logging_slots: cached?.logging_slots ?? [],
					conflicts: cached?.conflicts ?? []
				};
				next.drafts = hydrateDrafts({
					snapshot: next.snapshot,
					existing: next.drafts,
					loggingSlots: next.logging_slots
				});
				await persistSessionState(userId, next);
				await queueOperation(userId, startSessionOperation(sessionId));
				next = await flushLoggingQueue(userId, next);
				next = await refreshFromServer(userId, next);
			} catch {
				if (!next) {
					error = m.log_offline_empty();
					sessionState = null;
					return;
				}
				const cachedSession = next;
				movements = cachedSession.snapshot.movements.map((movement) => ({
					...movement,
					coach_id: cachedSession.snapshot.session.coach_id,
					movement_id: movement.id,
					equipment: '',
					laterality: '',
					tags: [],
					notes: '',
					created_at: '',
					updated_at: ''
				}));
			}
			if (generation !== loadGeneration) return;
			sessionState = next;
			activeParticipantId = next.snapshot.participants[0]?.id ?? '';
			activeSlotId = next.snapshot.slots[0]?.id ?? '';
			pendingCount = (await pendingOperations(userId)).filter(
				(item) => item.session_id === sessionId
			).length;
		} catch {
			if (generation === loadGeneration) error = m.error_generic();
		} finally {
			if (generation === loadGeneration) loading = false;
		}
	}

	$effect(() => {
		void sessionId;
		void authState.user?.id;
		void load();
	});

	$effect(() => {
		const onOnline = () => {
			if (!sessionState || !authState.user) return;
			void persistAndSync(sessionState);
		};
		window.addEventListener('online', onOnline);
		window.addEventListener('focus', onOnline);
		return () => {
			window.removeEventListener('online', onOnline);
			window.removeEventListener('focus', onOnline);
		};
	});

	async function confirmDraft(draft: LocalSetDraft) {
		if (!sessionState || !authState.user) return;
		const nextDraft = confirmSet(draft);
		const next = {
			...sessionState,
			drafts: sessionState.drafts.map((row) => (row.key === draft.key ? nextDraft : row))
		};
		await queueOperation(authState.user.id, upsertSetOperation(nextDraft));
		await persistAndSync(next);
	}

	async function editDraft(draft: LocalSetDraft, patch: Partial<LocalSetDraft>) {
		if (!sessionState || !authState.user) return;
		const nextDraft = editSet(draft, patch);
		const next = {
			...sessionState,
			drafts: sessionState.drafts.map((row) => (row.key === draft.key ? nextDraft : row))
		};
		sessionState = next;
		await persistSessionState(authState.user.id, next);
	}

	async function swapMovement(movementId: string, participantId = activeParticipant?.id) {
		if (!sessionState || !authState.user || !participantId || !activeSlot) return;
		const movement = movementById(movementId);
		if (!movement) return;
		const swapped = swapLoggingMovement(sessionState.drafts, sessionState.logging_slots, {
			sessionId,
			participantId,
			slotId: activeSlot.id,
			movementId,
			loadType: movement.load_type
		});
		const next = { ...sessionState, ...swapped };
		await queueOperation(
			authState.user.id,
			swapOperation(sessionId, participantId, activeSlot.id, movementId)
		);
		await persistAndSync(next);
	}

	async function resolveConflict(conflictId: string, keep: 'current' | 'incoming') {
		if (!sessionState || !authState.user) return;
		const conflict = sessionState.conflicts.find((row) => row.id === conflictId);
		if (!conflict) return;
		const chosen = keep === 'incoming' ? conflict.incoming : conflict.current;
		const next = {
			...sessionState,
			conflicts: sessionState.conflicts.map((row) =>
				row.id === conflictId ? { ...row, status: 'resolved' as const } : row
			),
			drafts: sessionState.drafts.map((draft) =>
				draft.key === conflict.set_key
					? { ...draft, ...chosen, dirty: true, sync_status: 'local' as const, prefilled: false }
					: draft
			)
		};
		if (!conflictId.startsWith('local-')) {
			await queueOperation(
				authState.user.id,
				resolveConflictOperation(sessionId, conflictId, keep)
			);
		}
		await persistAndSync(next);
	}
</script>

<svelte:head>
	<title>{m.log_session_title()} · {m.app_name()}</title>
</svelte:head>

<section class="stack log-page">
	<a class="muted" href={resolve(localizeHref('/app/log') as Path)}>{m.log_back_today()}</a>

	{#if loading}
		<p>{m.loading()}</p>
	{:else if error}
		<section class="card"><p class="error">{error}</p></section>
	{:else if sessionState && activeParticipant && activeSlot}
		<div class="spread page-head">
			<div>
				<h1>{m.log_session_title()}</h1>
				<p class="muted">{sessionState.snapshot.session.performed_on}</p>
			</div>
			<p class="sync-pill" data-status={syncStatus}>{statusText()}</p>
		</div>

		{#if participants.length > 1}
			<div class="athlete-switch">
				{#each participants as participant (participant.id)}
					<button
						type="button"
						class={['chip', participant.id === activeParticipant.id ? 'selected' : '']}
						onclick={() => (activeParticipantId = participant.id)}
					>
						{participant.display_name}
					</button>
				{/each}
			</div>
		{/if}

		<div class="slot-switch">
			{#each slots as slot (slot.id)}
				<button
					type="button"
					class={['chip', slot.id === activeSlot.id ? 'selected' : '']}
					onclick={() => (activeSlotId = slot.id)}
				>
					{patternLabel(slot.pattern)}
				</button>
			{/each}
		</div>

		{#if sessionState.conflicts.some((conflict) => conflict.status === 'open')}
			<section class="card stack">
				<h2>{m.log_status_conflict()}</h2>
				{#each sessionState.conflicts.filter((conflict) => conflict.status === 'open') as conflict (conflict.id)}
					<div class="warn stack">
						<p>{m.log_conflict_help()}</p>
						<p>
							{m.log_conflict_current()}: {conflict.current.load_kg ??
								conflict.current.band_label ??
								'—'}
							× {conflict.current.reps ?? '—'}
						</p>
						<p>
							{m.log_conflict_other()}: {conflict.incoming.load_kg ??
								conflict.incoming.band_label ??
								'—'}
							× {conflict.incoming.reps ?? '—'}
						</p>
						<div class="row">
							<button type="button" onclick={() => resolveConflict(conflict.id, 'current')}>
								{m.log_keep_current()}
							</button>
							<button
								type="button"
								class="secondary"
								onclick={() => resolveConflict(conflict.id, 'incoming')}
							>
								{m.log_keep_other()}
							</button>
						</div>
					</div>
				{/each}
			</section>
		{/if}

		<div class="log-layout">
			<div class="phone-athlete">
				<SetLogger
					athleteName={activeParticipant.display_name}
					pattern={activeSlot.pattern}
					movement={movementById(
						actualMovementId(
							activeSlot,
							activeParticipant.id,
							participantSlot(activeParticipant.id, activeSlot.id),
							sessionState.logging_slots
						)
					)}
					plannedMovement={movementById(
						plannedMovementId(activeSlot, participantSlot(activeParticipant.id, activeSlot.id))
					)}
					drafts={draftsFor(activeParticipant.id, activeSlot.id)}
					conflicts={sessionState.conflicts}
					{movements}
					onConfirm={confirmDraft}
					onEdit={editDraft}
					onSwap={swapMovement}
				/>
			</div>

			<div class="desktop-athletes">
				{#each participants as participant (participant.id)}
					<SetLogger
						athleteName={participant.display_name}
						pattern={activeSlot.pattern}
						movement={movementById(
							actualMovementId(
								activeSlot,
								participant.id,
								participantSlot(participant.id, activeSlot.id),
								sessionState.logging_slots
							)
						)}
						plannedMovement={movementById(
							plannedMovementId(activeSlot, participantSlot(participant.id, activeSlot.id))
						)}
						drafts={draftsFor(participant.id, activeSlot.id)}
						conflicts={sessionState.conflicts}
						{movements}
						onConfirm={confirmDraft}
						onEdit={editDraft}
						onSwap={(movementId: string) => {
							void swapMovement(movementId, participant.id);
						}}
					/>
				{/each}
			</div>
		</div>
	{/if}
</section>
