<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { updateCoach } from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import { COMMON_CURRENCIES, isValidCurrency } from '#lib/currency.js';

	let displayName = $state(authState.coach?.display_name ?? '');
	let currency = $state(authState.coach?.default_currency ?? 'TWD');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let saved = $state(false);

	async function save(event: Event) {
		event.preventDefault();
		if (!authState.coach) return;
		if (!isValidCurrency(currency)) {
			error = m.currency_invalid();
			return;
		}
		busy = true;
		error = null;
		saved = false;
		try {
			authState.coach = await updateCoach(authState.coach.id, {
				display_name: displayName,
				default_currency: currency
			});
			saved = true;
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{m.settings_title()} · {m.app_name()}</title>
</svelte:head>

<main class="page">
	<section class="card stack">
		<h1>{m.settings_title()}</h1>
		<form class="stack" onsubmit={save}>
			<div class="form-grid">
				<label>
					{m.settings_display_name()}
					<input bind:value={displayName} maxlength="80" />
				</label>
				<label>
					{m.settings_currency()}
					<select bind:value={currency}>
						{#each COMMON_CURRENCIES as code (code)}
							<option value={code}>{code}</option>
						{/each}
					</select>
				</label>
			</div>
			<p class="muted">{m.settings_currency_help()}</p>
			{#if error}<p class="error">{error}</p>{/if}
			{#if saved}<p class="ok">{m.settings_saved()}</p>{/if}
			<button type="submit" disabled={busy}>{m.settings_save()}</button>
		</form>
	</section>
</main>
