<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { authState, signInWithGoogle, signInWithLocalStub } from '#lib/auth.svelte.js';
	import { isSupabaseConfigured, readPublicConfig } from '#lib/config.js';
	import LocaleSwitch from '#lib/components/LocaleSwitch.svelte';

	const configured = isSupabaseConfigured();
	const stubEnabled = readPublicConfig().authStubEnabled;
	let busy = $state(false);
	let error = $state<string | null>(null);

	$effect(() => {
		if (authState.ready && authState.user) {
			void goto(resolve(localizeHref('/app') as Path));
		}
	});

	async function google() {
		busy = true;
		error = await signInWithGoogle();
		busy = false;
	}

	async function stub(kind: 'coach' | 'visitor') {
		busy = true;
		error = null;
		const message = await signInWithLocalStub(kind);
		if (message) {
			error = m.stub_failed();
		} else {
			await goto(resolve(localizeHref('/app') as Path));
		}
		busy = false;
	}
</script>

<svelte:head>
	<title>{m.sign_in_title()} · {m.app_name()}</title>
</svelte:head>

<main class="page stack">
	<div class="spread">
		<strong>{m.app_name()}</strong>
		<LocaleSwitch />
	</div>
	<div class="home-grid sign-in-grid">
		<section class="card stack">
			<p class="muted">{m.tagline()}</p>
			<h1>{m.sign_in_title()}</h1>
			<p>{m.sign_in_body()}</p>

			{#if !configured}
				<h2>{m.config_missing_title()}</h2>
				<p class="muted">{m.config_missing_body()}</p>
			{:else}
				<p class="muted">{m.google_unverified()}</p>
				<button type="button" onclick={google} disabled={busy || !authState.ready}>
					{m.sign_in_google()}
				</button>
			{/if}

			{#if error}
				<p class="error">{error}</p>
			{/if}
			<p class="muted">{m.install_hint()}</p>
		</section>

		{#if configured && stubEnabled}
			<section class="card stack stub">
				<h2>{m.stub_title()}</h2>
				<p class="muted">{m.stub_body()}</p>
				<button type="button" onclick={() => stub('coach')} disabled={busy}>
					{m.stub_coach()}
				</button>
				<button type="button" class="secondary" onclick={() => stub('visitor')} disabled={busy}>
					{m.stub_visitor()}
				</button>
			</section>
		{/if}
	</div>
</main>

<style>
	h1,
	h2,
	p {
		margin: 0;
	}

	.stub {
		align-content: start;
	}
</style>
