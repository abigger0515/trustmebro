<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { authState } from '#lib/auth.svelte.js';
</script>

<svelte:head>
	<title>{m.home_title()} · {m.app_name()}</title>
</svelte:head>

<main class="page stack">
	<section class="card stack">
		<h1>{m.home_title()}</h1>
		<p>{m.home_body()}</p>
		<p class="muted">{authState.coach?.display_name} · {authState.coach?.default_currency}</p>
		<div class="row">
			<a class="button" href={resolve(localizeHref('/app/clients') as Path)}>
				{m.home_clients_cta()}
			</a>
			<a class="button secondary" href={resolve(localizeHref('/app/settings') as Path)}>
				{m.home_settings_cta()}
			</a>
		</div>
	</section>
</main>
