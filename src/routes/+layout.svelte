<script lang="ts">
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
