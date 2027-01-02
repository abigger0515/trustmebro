<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { authState } from '#lib/auth.svelte.js';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import UndoToast from '#lib/components/UndoToast.svelte';
	import { performCoachSignOut } from '#lib/sign-out.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	let confirmSignOut = $state(false);

	async function logout() {
		confirmSignOut = false;
		if (await performCoachSignOut()) {
			await goto(resolve(localizeHref('/') as Path));
		}
	}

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
		<div class="header-actions">
			{#if authState.coach}
				<nav class="nav-desktop">
					<a
						href={resolve(localizeHref('/app') as Path)}
						aria-current={current('/app')}
						aria-label={m.nav_today()}
						title={m.nav_today()}
					>
						<Icon name="calendar" filled={current('/app') === 'page'} />
					</a>
					<a
						href={resolve(localizeHref('/app/sessions') as Path)}
						aria-current={current('/app/sessions')}
						aria-label={m.nav_sessions()}
						title={m.nav_sessions()}
					>
						<Icon name="clipboard-list" filled={current('/app/sessions') === 'page'} />
					</a>
					<a
						href={resolve(localizeHref('/app/clients') as Path)}
						aria-current={current('/app/clients')}
						aria-label={m.nav_clients()}
						title={m.nav_clients()}
					>
						<Icon name="users" filled={current('/app/clients') === 'page'} />
					</a>
					<a
						href={resolve(localizeHref('/app/movements') as Path)}
						aria-current={current('/app/movements')}
						aria-label={m.nav_movements()}
						title={m.nav_movements()}
					>
						<Icon name="dumbbell" filled={current('/app/movements') === 'page'} />
					</a>
				</nav>
				<a
					class="settings-gear"
					href={resolve(localizeHref('/app/settings') as Path)}
					aria-current={current('/app/settings')}
					aria-label={m.nav_settings()}
					title={m.nav_settings()}
				>
					<Icon name="settings" filled={current('/app/settings') === 'page'} />
				</a>
			{/if}
			<button
				type="button"
				class="icon-btn ghost header-logout"
				aria-label={m.sign_out()}
				title={m.sign_out()}
				onclick={() => (confirmSignOut = true)}
			>
				<Icon name="log-out" />
			</button>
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
			<a
				href={resolve(localizeHref('/app') as Path)}
				aria-current={current('/app')}
				aria-label={m.nav_today()}
				title={m.nav_today()}
			>
				<Icon name="calendar" filled={current('/app') === 'page'} />
			</a>
			<a
				href={resolve(localizeHref('/app/sessions') as Path)}
				aria-current={current('/app/sessions')}
				aria-label={m.nav_sessions()}
				title={m.nav_sessions()}
			>
				<Icon name="clipboard-list" filled={current('/app/sessions') === 'page'} />
			</a>
			<a
				href={resolve(localizeHref('/app/clients') as Path)}
				aria-current={current('/app/clients')}
				aria-label={m.nav_clients()}
				title={m.nav_clients()}
			>
				<Icon name="users" filled={current('/app/clients') === 'page'} />
			</a>
			<a
				href={resolve(localizeHref('/app/movements') as Path)}
				aria-current={current('/app/movements')}
				aria-label={m.nav_movements()}
				title={m.nav_movements()}
			>
				<Icon name="dumbbell" filled={current('/app/movements') === 'page'} />
			</a>
		</nav>
		<UndoToast />
	{/if}
	<ConfirmDialog
		open={confirmSignOut}
		title={m.sign_out_confirm()}
		body={m.sign_out_confirm_body()}
		confirmLabel={m.sign_out()}
		onconfirm={logout}
		oncancel={() => (confirmSignOut = false)}
	/>
{/if}
