<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import MovementSelector from '#lib/components/MovementSelector.svelte';

	let selected = $state('');
</script>

<svelte:head>
	<title>{m.movements_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack desktop-only">
	<h2>{m.movements_select_prompt()}</h2>
	<p class="muted">{m.movements_selector_help()}</p>
	<MovementSelector bind:value={selected} />
</section>
