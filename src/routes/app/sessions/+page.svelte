<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
</script>

<svelte:head>
	<title>{m.sessions_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack desktop-only">
	<h2>{m.sessions_select_prompt()}</h2>
	<p class="muted">{m.sessions_select_prompt()}</p>
</section>
