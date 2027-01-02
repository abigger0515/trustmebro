<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		applyCopiedSessionPlan,
		createPlannedSession,
		listClients,
		loadLastSessionDraftForClients
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { ClientRecord } from '#lib/clients.js';
	import {
		DEFAULT_SESSION_MINUTES,
		SESSION_TYPES,
		todayIsoDate,
		type SessionType
	} from '#lib/sessions.js';

	let clients = $state<ClientRecord[]>([]);
	let performedOn = $state(todayIsoDate());
	let sessionType = $state<SessionType>('one_to_one');
	let durationMinutes = $state(DEFAULT_SESSION_MINUTES);
	let selected = $state<string[]>([]);
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let startMode = $state<'copy' | 'ai' | 'blank'>('copy');

	async function load() {
		loading = true;
		error = null;
		try {
			clients = await listClients(false);
		} catch {
			error = m.error_generic();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void load();
	});

	function toggle(id: string) {
		selected = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
		if (selected.length > 1) sessionType = 'group';
		if (selected.length === 1 && sessionType === 'group') sessionType = 'one_to_one';
	}

	async function submit(event: Event) {
		event.preventDefault();
		if (!authState.coach) return;
		if (selected.length === 0) {
			error = m.session_clients_required();
			return;
		}
		busy = true;
		error = null;
		try {
			const previous = startMode === 'copy' ? await loadLastSessionDraftForClients(selected) : null;
			const session = await createPlannedSession(authState.coach.id, {
				performed_on: performedOn,
				session_type: sessionType,
				duration_minutes: durationMinutes,
				participant_ids: selected,
				prefillDefaults: startMode === 'blank' || (startMode === 'copy' && !previous)
			});
			if (startMode === 'copy' && previous) {
				await applyCopiedSessionPlan(authState.coach.id, session.id, selected, previous);
			}
			const suffix = startMode === 'ai' ? '?ai=1' : '';
			await goto(resolve(localizeHref(`/app/sessions/${session.id}${suffix}`) as Path));
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{m.session_new_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack">
	<a
		class="back-link icon-btn"
		href={resolve(localizeHref('/app/sessions') as Path)}
		aria-label={m.sessions_back()}
		title={m.sessions_back()}
	>
		<Icon name="chevron-left" />
	</a>
	<h2>{m.session_new_title()}</h2>
	{#if loading}
		<p>{m.loading()}</p>
	{:else}
		<form class="stack" onsubmit={submit}>
			<div class="form-grid">
				<label>
					{m.session_date()}
					<input type="date" bind:value={performedOn} required />
				</label>
				<label>
					{m.session_type()}
					<select bind:value={sessionType}>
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
					<input type="number" min="15" max="240" bind:value={durationMinutes} />
				</label>
			</div>
			<fieldset class="stack client-picks">
				<legend>{m.session_clients()}</legend>
				{#if clients.length === 0}
					<p class="muted">{m.clients_empty()}</p>
				{:else}
					{#each clients as client (client.id)}
						<label class="row compact tap-row">
							<input
								type="checkbox"
								checked={selected.includes(client.id)}
								onchange={() => toggle(client.id)}
							/>
							{client.display_name}
						</label>
					{/each}
				{/if}
			</fieldset>
			<div class="stack">
				<p class="muted">{m.session_start_from()}</p>
				<div class="segmented stretch" role="group" aria-label={m.session_start_from()}>
					<button
						type="button"
						class={{ selected: startMode === 'copy' }}
						aria-pressed={startMode === 'copy'}
						onclick={() => (startMode = 'copy')}
					>
						{m.session_start_copy()}
					</button>
					<button
						type="button"
						class={{ selected: startMode === 'ai' }}
						aria-pressed={startMode === 'ai'}
						onclick={() => (startMode = 'ai')}
					>
						{m.session_start_ai()}
					</button>
					<button
						type="button"
						class={{ selected: startMode === 'blank' }}
						aria-pressed={startMode === 'blank'}
						onclick={() => (startMode = 'blank')}
					>
						{m.session_start_blank()}
					</button>
				</div>
			</div>
			{#if error}<p class="error">{error}</p>{/if}
			<button type="submit" disabled={busy}>{m.session_create()}</button>
		</form>
	{/if}
</section>
