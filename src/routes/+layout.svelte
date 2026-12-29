<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { initAuth } from '#lib/auth.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		void initAuth();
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
