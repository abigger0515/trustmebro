<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { authState } from '#lib/auth.svelte.js';
	import UndoToast from '#lib/components/UndoToast.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	$effect(() => {
		if (authState.ready && !authState.user) {
			void goto(resolve(localizeHref('/') as Path));
		}
	});

	function current(path: string): 'page' | undefined {
		const pathname = page.url.pathname.replace(/\/zh-tw(?=\/|$)/, '') || '/';
		if (path === '/app') {
			if (pathname.includes('/log')) return 'page';
			return pathname === '/app' || pathname === '/app/' ? 'page' : undefined;
		}
		if (path === '/app/sessions') {
			if (pathname.includes('/log')) return undefined;
			return pathname === path || pathname.startsWith(`${path}/`) ? 'page' : undefined;
		}
		return pathname === path || pathname.startsWith(`${path}/`) ? 'page' : undefined;
	}
</script>

<svelte:head>
	<title
		>{authState.coach ? m.nav_today() : authState.user ? m.no_coach_title() : m.app_name()} · {m.app_name()}</title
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
					{m.nav_today()}
				</a>
				<a
					href={resolve(localizeHref('/app/sessions') as Path)}
					aria-current={current('/app/sessions')}
				>
					{m.nav_sessions()}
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
				<a
					href={resolve(localizeHref('/app/settings') as Path)}
					aria-current={current('/app/settings')}
				>
					{m.nav_settings()}
				</a>
			</nav>
		{/if}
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
				{m.nav_today()}
			</a>
			<a
				href={resolve(localizeHref('/app/sessions') as Path)}
				aria-current={current('/app/sessions')}
			>
				{m.nav_sessions()}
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
			<a
				href={resolve(localizeHref('/app/settings') as Path)}
				aria-current={current('/app/settings')}
			>
				{m.nav_settings()}
			</a>
		</nav>
		<UndoToast />
	{/if}
{/if}
