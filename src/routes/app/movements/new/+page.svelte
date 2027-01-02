<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { createMovement } from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import MovementForm from '#lib/components/MovementForm.svelte';
	import { refreshMovements } from '#lib/movement-library.svelte.js';
	import { emptyMovementDraft } from '#lib/movements.js';

	let draft = $state(emptyMovementDraft());
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function submit(event: Event) {
		event.preventDefault();
		if (!authState.coach) return;
		busy = true;
		error = null;
		try {
			const created = await createMovement(authState.coach.id, draft);
			await refreshMovements();
			await goto(resolve(localizeHref(`/app/movements/${created.id}`) as Path));
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{m.movement_new_title()} · {m.app_name()}</title>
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
	<h2>{m.movement_new_title()}</h2>
	<MovementForm bind:draft {busy} submitLabel={m.movement_create()} onsubmit={submit} />
	{#if error}<p class="error">{error}</p>{/if}
</section>
