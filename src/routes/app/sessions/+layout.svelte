<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { listClients, listSessionParticipants, listSessions } from '#lib/api.js';
	import { type SessionRecord } from '#lib/sessions.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let sessions = $state<SessionRecord[]>([]);
	let namesBySession = $state<Record<string, string>>({});
	let loading = $state(true);
	let error = $state<string | null>(null);
	const path = $derived(page.url.pathname.replace(/\/zh-tw(?=\/|$)/, ''));
	const isIndex = $derived(/\/sessions\/?$/.test(path));

	function typeLabel(type: SessionRecord['session_type']): string {
		if (type === 'group') return m.session_type_group();
		if (type === 'homework') return m.session_type_homework();
		return m.session_type_one_to_one();
	}

	function planLabel(session: SessionRecord): string {
		const state =
			session.plan_state === 'confirmed' ? m.session_plan_confirmed() : m.session_draft();
		return session.created_by_kind === 'agent'
			? `${state} · ${m.session_created_by_agent()}`
			: state;
	}

	async function load() {
		loading = true;
		error = null;
		try {
			const [sessionRows, clientRows] = await Promise.all([listSessions(), listClients(true)]);
			sessions = sessionRows;
			const names: Record<string, string> = {};
			await Promise.all(
				sessionRows.map(async (session) => {
					const participants = await listSessionParticipants(session.id);
					names[session.id] = participants
						.map(
							(participant) =>
								clientRows.find((client) => client.id === participant.client_id)?.display_name ?? ''
						)
						.filter(Boolean)
						.join(', ');
				})
			);
			namesBySession = names;
		} catch {
			error = m.error_generic();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void page.url.pathname;
		void load();
	});
</script>

<main class="page">
	{#if isIndex}
		<div class="spread page-head">
			<h1>{m.sessions_title()}</h1>
			<a class="button" href={resolve(localizeHref('/app/sessions/new') as Path)}>
				{m.sessions_add()}
			</a>
		</div>

		{#if loading}
			<p>{m.loading()}</p>
		{:else if error}
			<p class="error">{error}</p>
		{:else if sessions.length === 0}
			<section class="card empty-state"><p>{m.sessions_empty()}</p></section>
		{:else}
			<ul class="list phone-list">
				{#each sessions as session (session.id)}
					<li>
						<a href={resolve(localizeHref(`/app/sessions/${session.id}`) as Path)}>
							<span>
								<strong>{session.performed_on}</strong>
								<span class="muted block">
									{namesBySession[session.id] || m.session_no_clients()}
								</span>
							</span>
							<span class="muted">{planLabel(session)} · {typeLabel(session.session_type)}</span>
						</a>
					</li>
				{/each}
			</ul>
			<div class="table-wrap desktop-table wide">
				<table>
					<thead>
						<tr>
							<th>{m.session_date()}</th>
							<th>{m.session_clients()}</th>
							<th>{m.session_type()}</th>
							<th>{m.session_duration()}</th>
							<th>{m.session_draft()} / {m.session_plan_confirmed()}</th>
						</tr>
					</thead>
					<tbody>
						{#each sessions as session (session.id)}
							<tr>
								<td>
									<a href={resolve(localizeHref(`/app/sessions/${session.id}`) as Path)}>
										{session.performed_on}
									</a>
								</td>
								<td>{namesBySession[session.id] || m.session_no_clients()}</td>
								<td>{typeLabel(session.session_type)}</td>
								<td>{session.duration_minutes} {m.session_minutes()}</td>
								<td>{planLabel(session)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	{:else}
		{@render children()}
	{/if}
</main>
