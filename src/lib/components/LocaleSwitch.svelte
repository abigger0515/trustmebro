<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale, setLocale, type Locale } from '#lib/paraglide/runtime.js';

	const current = $derived(getLocale());

	function choose(locale: Locale) {
		void setLocale(locale);
	}
</script>

<div class="switch" role="group" aria-label={m.language()}>
	<button
		type="button"
		class={{ active: current === 'en' }}
		onclick={() => choose('en')}
		aria-pressed={current === 'en'}
		title={m.language_en()}
	>
		{m.language_en()}
	</button>
	<button
		type="button"
		class={{ active: current === 'zh-tw' }}
		onclick={() => choose('zh-tw')}
		aria-pressed={current === 'zh-tw'}
		title={m.language_zh()}
	>
		{m.language_zh()}
	</button>
</div>

<style>
	.switch {
		display: flex;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 999px;
		overflow: hidden;
	}

	button {
		min-height: var(--tap);
		border-radius: 0;
		background: transparent;
		color: var(--muted);
		padding: 0.35rem 0.7rem;
		font-size: 0.85rem;
	}

	button.active {
		background: var(--accent);
		color: var(--accent-ink);
	}
</style>
