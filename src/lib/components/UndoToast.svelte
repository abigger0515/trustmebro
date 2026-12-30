<script lang="ts">
	import { clearToast, toastState } from '#lib/toast.svelte.js';

	async function undo() {
		const current = toastState.current;
		if (!current) return;
		clearToast();
		await current.onUndo();
	}
</script>

{#if toastState.current}
	<div class="undo-toast" role="status">
		<span>{toastState.current.message}</span>
		<button type="button" onclick={undo}>{toastState.current.undoLabel}</button>
	</div>
{/if}
