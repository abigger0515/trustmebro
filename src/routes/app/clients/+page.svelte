<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { listClients } from '#lib/api.js';

	let hasClients = $state(false);

	$effect(() => {
		void listClients(true)
			.then((rows) => {
				hasClients = rows.length > 0;
			})
			.catch(() => {
				hasClients = false;
			});
	});
</script>

<svelte:head>
	<title>{m.clients_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack desktop-only">
	<h2>{hasClients ? m.clients_select_prompt() : m.clients_empty()}</h2>
</section>
