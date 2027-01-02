<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { getLocale, localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		listClients,
		listConfirmedSessionsForDay,
		listSessionParticipants,
		loadSessionLogSnapshot
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { cacheTodaySnapshots } from '#lib/logging-sync.js';
	import { getLoggingStore } from '#lib/logging-store.js';
	import { todayIsoDate, type SessionRecord } from '#lib/sessions.js';

	let sessions = $state<SessionRecord[]>([]);
	let namesBySession = $state<Record<string, string>>({});
	let loading = $state(true);
	let error = $state<string | null>(null);
	let offline = $state(false);
	const locale = $derived(getLocale());

	function typeLabel(type: SessionRecord['session_type']): string {
		if (type === 'group') return m.session_type_group();
		if (type === 'homework') return m.session_type_homework();
		return m.session_type_one_to_one();
	}

	function formatTodayHeader(iso: string): string {
		const date = new Date(`${iso}T12:00:00`);
		if (locale.startsWith('zh')) {
			const weekday = new Intl.DateTimeFormat('zh-TW', { weekday: 'short' }).format(date);
			return `${date.getMonth() + 1}月 ${date.getDate()} 日 ${weekday}`;
		}
		return new Intl.DateTimeFormat('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric'
		}).format(date);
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
			}
			namesBySession = names;
			loading = false;
			for (const session of confirmed) {
				const snapshot = await loadSessionLogSnapshot(session.id);
				if (snapshot) snapshots.push(snapshot);
			}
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
	<title>{m.nav_today()} · {m.app_name()}</title>
</svelte:head>

<main class="page stack">
	<div class="page-head">
		<h1>{m.nav_today()}</h1>
		<p class="today-date">{formatTodayHeader(todayIsoDate())}</p>
	</div>

	{#if loading}
		<p>{m.loading()}</p>
	{:else if error}
		<p class="error">{error}</p>
	{:else if sessions.length === 0}
		<section class="empty-panel">
			<h2>{m.sessions_today_empty()}</h2>
			<p class="muted">{m.today_empty_help()}</p>
			<a class="button" href={resolve(localizeHref('/app/sessions/new') as Path)}>
				{m.sessions_add()}
			</a>
		</section>
	{:else}
		{#if offline}<p class="warn">{m.log_offline_cached()}</p>{/if}
		<ul class="flat-list">
			{#each sessions as session, index (session.id)}
				<li class="today-row">
					<span class="today-order">{m.today_order({ n: String(index + 1) })}</span>
					<div>
						<strong>{namesBySession[session.id] || m.session_no_clients()}</strong>
						<p class="meta">
							{typeLabel(session.session_type)} · {session.duration_minutes}
							{m.session_minutes()}
						</p>
					</div>
					<a
						class="button start-compact"
						href={resolve(localizeHref(`/app/sessions/${session.id}/log`) as Path)}
					>
						<Icon name="play" size={18} />
						{m.today_start_session()}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</main>
