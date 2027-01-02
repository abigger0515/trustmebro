<script lang="ts">
	import '@fontsource/noto-sans-tc/400.css';
	import '@fontsource/noto-sans-tc/500.css';
	import '@fontsource/noto-sans-tc/700.css';
	import '@fontsource/noto-serif-tc/600.css';
	import '@fontsource/noto-serif-tc/700.css';
	import '../app.css';
	import { onMount } from 'svelte';
	import { initAuth } from '#lib/auth.svelte.js';
	import { applyTheme, watchSystemTheme } from '#lib/theme.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		applyTheme();
		const stop = watchSystemTheme(() => {});
		void initAuth();
		return stop;
	});
</script>

<div class="app-shell">
	{@render children()}
</div>

<style>
	.app-shell {
		min-height: 100dvh;
	}
</style>
