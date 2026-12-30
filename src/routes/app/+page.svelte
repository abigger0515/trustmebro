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
	</section>
	<div class="home-grid">
		<section class="card stack">
			<h2>{m.nav_clients()}</h2>
			<a class="button" href={resolve(localizeHref('/app/clients') as Path)}>
				{m.home_clients_cta()}
			</a>
		</section>
		<section class="card stack">
			<h2>{m.nav_movements()}</h2>
			<a class="button" href={resolve(localizeHref('/app/movements') as Path)}>
				{m.home_movements_cta()}
			</a>
		</section>
		<section class="card stack">
			<h2>{m.nav_log()}</h2>
			<a class="button" href={resolve(localizeHref('/app/log') as Path)}>
				{m.home_log_cta()}
			</a>
		</section>
		<section class="card stack">
			<h2>{m.nav_sessions()}</h2>
			<a class="button secondary" href={resolve(localizeHref('/app/sessions') as Path)}>
				{m.home_sessions_cta()}
			</a>
		</section>
		<section class="card stack">
			<h2>{m.nav_settings()}</h2>
			<a class="button secondary" href={resolve(localizeHref('/app/settings') as Path)}>
				{m.home_settings_cta()}
			</a>
		</section>
	</div>
</main>
