<script lang="ts">
	import { ICON_PATHS, type IconName } from '#lib/icons.js';

	let {
		name,
		filled = false,
		size = 22
	}: {
		name: IconName;
		filled?: boolean;
		size?: number;
	} = $props();
</script>

<svg
	class={['icon', { filled }]}
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<!-- Lucide paths are copied as static SVG markup. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html ICON_PATHS[name]}
</svg>
