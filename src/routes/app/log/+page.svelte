<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		listClients,
		listConfirmedSessionsForDay,
		listSessionParticipants,
		loadSessionLogSnapshot
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import { cacheTodaySnapshots } from '#lib/logging-sync.js';
	import { getLoggingStore } from '#lib/logging-store.js';
	import { todayIsoDate, type SessionRecord } from '#lib/sessions.js';

	let sessions = $state<SessionRecord[]>([]);
	let namesBySession = $state<Record<string, string>>({});
	let loading = $state(true);
	let error = $state<string | null>(null);
	let offline = $state(false);

	function typeLabel(type: SessionRecord['session_type']): string {
		if (type === 'group') return m.session_type_group();
		if (type === 'homework') return m.session_type_homework();
		return m.session_type_one_to_one();
	}

	async function loadCached() {
		const userId = authState.user?.id;
		if (!userId) return;
		const data = await getLoggingStore().load(userId);
		const today = todayIsoDate();
		const cached = data.snapshots
			.filter((row) => row.session.performed_on === today && row.session.plan_state === 'confirmed')
			.map((row) => row.session);
		sessions = cached;
		const names: Record<string, string> = {};
		for (const snapshot of data.snapshots) {
			names[snapshot.session.id] = snapshot.participants
				.map((participant) => participant.display_name)
				.filter(Boolean)
				.join(', ');
		}
		namesBySession = names;
		offline = true;
	}

	async function load() {
		loading = true;
		error = null;
		offline = false;
		try {
			const today = todayIsoDate();
			const [confirmed, clientRows] = await Promise.all([
				listConfirmedSessionsForDay(today),
				listClients(true)
			]);
			sessions = confirmed;
			const names: Record<string, string> = {};
			const snapshots = [];
			for (const session of confirmed) {
				const participants = await listSessionParticipants(session.id);
				names[session.id] = participants
					.map(
						(participant) =>
							clientRows.find((client) => client.id === participant.client_id)?.display_name ?? ''
					)
					.filter(Boolean)
					.join(', ');
				const snapshot = await loadSessionLogSnapshot(session.id);
				if (snapshot) snapshots.push(snapshot);
			}
			namesBySession = names;
			if (authState.user) await cacheTodaySnapshots(authState.user.id, snapshots);
		} catch {
			await loadCached();
			if (sessions.length === 0) error = m.log_offline_empty();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void authState.user?.id;
		void load();
	});
</script>

<svelte:head>
	<title>{m.log_today_title()} · {m.app_name()}</title>
</svelte:head>

<main class="page stack">
	<div class="page-head">
		<h1>{m.log_today_title()}</h1>
		<p class="muted">{todayIsoDate()}</p>
	</div>

	{#if loading}
		<p>{m.loading()}</p>
	{:else if error}
		<p class="error">{error}</p>
	{:else if sessions.length === 0}
		<section class="card"><p>{m.sessions_today_empty()}</p></section>
	{:else}
		{#if offline}<p class="warn">{m.log_offline_cached()}</p>{/if}
		<ul class="list phone-list">
			{#each sessions as session (session.id)}
				<li>
					<a href={resolve(localizeHref(`/app/sessions/${session.id}/log`) as Path)}>
						<span>
							<strong>{namesBySession[session.id] || m.session_no_clients()}</strong>
							<span class="muted block">{typeLabel(session.session_type)}</span>
						</span>
						<span class="muted">{m.log_open()}</span>
					</a>
				</li>
			{/each}
		</ul>
		<div class="table-wrap desktop-table wide">
			<table>
				<thead>
					<tr>
						<th>{m.session_clients()}</th>
						<th>{m.session_type()}</th>
						<th>{m.log_open()}</th>
					</tr>
				</thead>
				<tbody>
					{#each sessions as session (session.id)}
						<tr>
							<td>{namesBySession[session.id] || m.session_no_clients()}</td>
							<td>{typeLabel(session.session_type)}</td>
							<td>
								<a href={resolve(localizeHref(`/app/sessions/${session.id}/log`) as Path)}>
									{m.log_open()}
								</a>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</main>
