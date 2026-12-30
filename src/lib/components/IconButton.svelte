<script lang="ts">
	import type { IconName } from '#lib/icons.js';
	import Icon from './Icon.svelte';

	let {
		icon,
		label,
		variant = 'secondary',
		filled = false,
		disabled = false,
		type = 'button',
		onclick
	}: {
		icon: IconName;
		label: string;
		variant?: 'secondary' | 'danger' | 'ghost';
		filled?: boolean;
		disabled?: boolean;
		type?: 'button' | 'submit';
		onclick?: (event: MouseEvent) => void;
	} = $props();
</script>

<button {type} class={['icon-btn', variant]} aria-label={label} title={label} {disabled} {onclick}>
	<Icon name={icon} {filled} />
</button>
