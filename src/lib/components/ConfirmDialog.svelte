<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';

	let {
		open = false,
		title,
		body,
		confirmLabel,
		danger = false,
		onconfirm,
		oncancel
	}: {
		open?: boolean;
		title: string;
		body: string;
		confirmLabel: string;
		danger?: boolean;
		onconfirm: () => void;
		oncancel: () => void;
	} = $props();

	function onKey(event: KeyboardEvent) {
		if (event.key === 'Escape') oncancel();
	}
</script>

<svelte:window onkeydown={open ? onKey : undefined} />

{#if open}
	<div class="dialog-backdrop">
		<div
			class="dialog"
			role="dialog"
			aria-modal="true"
			aria-labelledby="confirm-title"
			tabindex="-1"
		>
			<h2 id="confirm-title">{title}</h2>
			<p>{body}</p>
			<div class="row">
				<button type="button" class="secondary" onclick={oncancel}>{m.dialog_cancel()}</button>
				<button type="button" class={danger ? 'danger' : ''} onclick={onconfirm}>
					{confirmLabel}
				</button>
			</div>
		</div>
	</div>
{/if}
