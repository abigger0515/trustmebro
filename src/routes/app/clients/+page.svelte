<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
</script>

<svelte:head>
	<title>{m.clients_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack desktop-only">
	<h2>{m.clients_select_prompt()}</h2>
	<p class="muted">{m.clients_empty()}</p>
</section>
