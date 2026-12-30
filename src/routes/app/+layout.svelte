<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { authState, signOut } from '#lib/auth.svelte.js';
	import LocaleSwitch from '#lib/components/LocaleSwitch.svelte';
	import { clearLoggingCache, hasUnsyncedLogging } from '#lib/logging-sync.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	$effect(() => {
		if (authState.ready && !authState.user) {
			void goto(resolve(localizeHref('/') as Path));
		}
	});

	async function logout() {
		const userId = authState.user?.id;
		if (userId && (await hasUnsyncedLogging(userId))) {
			if (!window.confirm(m.sign_out_unsynced())) return;
		}
		if (userId) await clearLoggingCache(userId);
		else await clearLoggingCache();
		await signOut();
		await goto(resolve(localizeHref('/') as Path));
	}

	function current(path: string): 'page' | undefined {
		const pathname = page.url.pathname.replace(/\/zh-tw(?=\/|$)/, '') || '/';
		if (path === '/app') return pathname === '/app' || pathname === '/app/' ? 'page' : undefined;
		if (path === '/app/sessions') {
			if (pathname.includes('/log')) return undefined;
			return pathname === path || pathname.startsWith(`${path}/`) ? 'page' : undefined;
		}
		if (path === '/app/log') {
			return pathname === '/app/log' || pathname.includes('/log') ? 'page' : undefined;
		}
		return pathname === path || pathname.startsWith(`${path}/`) ? 'page' : undefined;
	}
</script>

<svelte:head>
	<title
		>{authState.coach ? m.home_title() : authState.user ? m.no_coach_title() : m.app_name()} · {m.app_name()}</title
	>
</svelte:head>

{#if !authState.ready}
	<main class="page"><p>{m.loading()}</p></main>
{:else if authState.user}
	<header class="topbar">
		<a class="brand" href={resolve(localizeHref('/app') as Path)}>{m.app_name()}</a>
		{#if authState.coach}
			<nav class="nav-desktop">
				<a href={resolve(localizeHref('/app') as Path)} aria-current={current('/app')}>
					{m.nav_home()}
				</a>
				<a
					href={resolve(localizeHref('/app/clients') as Path)}
					aria-current={current('/app/clients')}
				>
					{m.nav_clients()}
				</a>
				<a
					href={resolve(localizeHref('/app/movements') as Path)}
					aria-current={current('/app/movements')}
				>
					{m.nav_movements()}
				</a>
				<a href={resolve(localizeHref('/app/log') as Path)} aria-current={current('/app/log')}>
					{m.nav_log()}
				</a>
				<a
					href={resolve(localizeHref('/app/sessions') as Path)}
					aria-current={current('/app/sessions')}
				>
					{m.nav_sessions()}
				</a>
				<a
					href={resolve(localizeHref('/app/settings') as Path)}
					aria-current={current('/app/settings')}
				>
					{m.nav_settings()}
				</a>
			</nav>
		{/if}
		<div class="row">
			<LocaleSwitch />
			<button type="button" class="secondary" onclick={logout}>{m.sign_out()}</button>
		</div>
	</header>

	{#if !authState.coach}
		<main class="page">
			<section class="card stack">
				<h1>{m.no_coach_title()}</h1>
				<p>{m.no_coach_body()}</p>
			</section>
		</main>
	{:else}
		{@render children()}
		<nav class="nav">
			<a href={resolve(localizeHref('/app') as Path)} aria-current={current('/app')}>
				{m.nav_home()}
			</a>
			<a
				href={resolve(localizeHref('/app/clients') as Path)}
				aria-current={current('/app/clients')}
			>
				{m.nav_clients()}
			</a>
			<a
				href={resolve(localizeHref('/app/movements') as Path)}
				aria-current={current('/app/movements')}
			>
				{m.nav_movements()}
			</a>
			<a href={resolve(localizeHref('/app/log') as Path)} aria-current={current('/app/log')}>
				{m.nav_log()}
			</a>
			<a
				href={resolve(localizeHref('/app/sessions') as Path)}
				aria-current={current('/app/sessions')}
			>
				{m.nav_sessions()}
			</a>
			<a
				href={resolve(localizeHref('/app/settings') as Path)}
				aria-current={current('/app/settings')}
			>
				{m.nav_settings()}
			</a>
		</nav>
	{/if}
{/if}
