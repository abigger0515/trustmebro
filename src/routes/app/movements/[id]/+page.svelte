<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getMovement, setMovementActive, updateMovement } from '#lib/api.js';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import MovementForm from '#lib/components/MovementForm.svelte';
	import { showUndoToast } from '#lib/toast.svelte.js';
	import { refreshMovements } from '#lib/movement-library.svelte.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import {
		draftFromRecord,
		emptyMovementDraft,
		movementLabel,
		type MovementRecord
	} from '#lib/movements.js';

	let movement = $state<MovementRecord | null>(null);
	let draft = $state(emptyMovementDraft());
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let saved = $state(false);
	let confirmDeactivate = $state(false);
	const locale = $derived(getLocale());

	async function load() {
		loading = true;
		error = null;
		saved = false;
		try {
			movement = await getMovement(page.params.id ?? '');
			draft = movement ? draftFromRecord(movement) : emptyMovementDraft();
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

	async function save(event: Event) {
		event.preventDefault();
		if (!movement) return;
		busy = true;
		error = null;
		saved = false;
		try {
			movement = await updateMovement(movement.id, draft);
			draft = draftFromRecord(movement);
			await refreshMovements();
			saved = true;
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}

	async function setActive(active: boolean) {
		if (!movement) return;
		busy = true;
		error = null;
		try {
			movement = await setMovementActive(movement.id, active);
			draft = draftFromRecord(movement);
			await refreshMovements();
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}

	async function deactivate() {
		confirmDeactivate = false;
		await setActive(false);
		showUndoToast({
			message: m.movement_deactivated_toast(),
			undoLabel: m.undo(),
			onUndo: () => setActive(true)
		});
	}
</script>

<svelte:head>
	<title>{m.movement_edit_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack">
	<a
		class="back-link icon-btn"
		href={resolve(localizeHref('/app/movements') as Path)}
		aria-label={m.movements_back()}
		title={m.movements_back()}
	>
		<Icon name="chevron-left" />
	</a>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if !movement}
		<h2>{m.movement_not_found()}</h2>
	{:else}
		<h2>{movementLabel(movement, locale)}</h2>
		{#if !movement.active}
			<p class="muted">{m.movement_inactive_help()}</p>
		{/if}
		{#key movement.id}
			<MovementForm bind:draft {busy} submitLabel={m.movement_save()} onsubmit={save} />
		{/key}
		{#if saved}<p class="ok">{m.movement_saved()}</p>{/if}
		{#if error}<p class="error">{error}</p>{/if}
		{#if movement.active}
			<IconButton
				icon="ban"
				label={m.movement_deactivate()}
				variant="danger"
				disabled={busy}
				onclick={() => (confirmDeactivate = true)}
			/>
		{:else}
			<IconButton
				icon="archive-restore"
				label={m.movement_reactivate()}
				disabled={busy}
				onclick={() => setActive(true)}
			/>
		{/if}
	{/if}
</section>

<ConfirmDialog
	open={confirmDeactivate}
	title={m.movement_deactivate()}
	body={m.movement_deactivate_confirm()}
	confirmLabel={m.movement_deactivate()}
	danger
	onconfirm={deactivate}
	oncancel={() => (confirmDeactivate = false)}
/>
