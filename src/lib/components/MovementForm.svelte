<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import {
		joinList,
		LATERALITIES,
		LOAD_TYPES,
		MOVEMENT_PATTERNS,
		splitList,
		validateDraft,
		type MovementDraft
	} from '#lib/movements.js';
	import { patternLabel } from '#lib/pattern-labels.js';

	let {
		draft = $bindable(),
		busy = false,
		submitLabel,
		onsubmit
	}: {
		draft: MovementDraft;
		busy?: boolean;
		submitLabel: string;
		onsubmit: (event: Event) => void;
	} = $props();

	let aliasesText = $state(joinList(draft.aliases));
	let tagsText = $state(joinList(draft.tags));
	let error = $state<string | null>(null);
	let hydrated = $state(false);

	$effect(() => {
		if (hydrated) return;
		aliasesText = joinList(draft.aliases);
		tagsText = joinList(draft.tags);
		if (draft.movement_id || draft.name_en) hydrated = true;
	});

	function submit(event: Event) {
		draft.aliases = splitList(aliasesText);
		draft.tags = splitList(tagsText);
		if (validateDraft(draft).length > 0) {
			event.preventDefault();
			error = m.movement_invalid();
			return;
		}
		error = null;
		onsubmit(event);
	}
</script>

<form class="stack movement-form" onsubmit={submit}>
	<div class="form-grid">
		<label>
			{m.movement_id()}
			<input bind:value={draft.movement_id} maxlength="64" autocomplete="off" />
		</label>
		<label>
			{m.movement_name_en()}
			<input bind:value={draft.name_en} maxlength="120" />
		</label>
		<label>
			{m.movement_name_zh()}
			<input bind:value={draft.name_zh} maxlength="120" />
		</label>
		<label>
			{m.movement_pattern()}
			<select bind:value={draft.pattern}>
				<option value="">{m.movement_choose()}</option>
				{#each MOVEMENT_PATTERNS as pattern (pattern)}
					<option value={pattern}>{patternLabel(pattern)}</option>
				{/each}
			</select>
		</label>
		<label>
			{m.movement_equipment()}
			<input bind:value={draft.equipment} maxlength="80" />
		</label>
		<label>
			{m.movement_laterality()}
			<select bind:value={draft.laterality}>
				{#each LATERALITIES as laterality (laterality)}
					<option value={laterality}>
						{laterality === ''
							? m.movement_laterality_none()
							: laterality === 'bilateral'
								? m.laterality_bilateral()
								: laterality === 'unilateral'
									? m.laterality_unilateral()
									: m.laterality_alternating()}
					</option>
				{/each}
			</select>
		</label>
		<label>
			{m.movement_load_type()}
			<select bind:value={draft.load_type}>
				<option value="">{m.movement_choose()}</option>
				{#each LOAD_TYPES as loadType (loadType)}
					<option value={loadType}>{loadType}</option>
				{/each}
			</select>
		</label>
		<label>
			{m.movement_aliases()}
			<input bind:value={aliasesText} />
		</label>
		<label>
			{m.movement_tags()}
			<input bind:value={tagsText} placeholder={m.movement_tags_hint()} />
		</label>
	</div>
	<label>
		{m.movement_notes()}
		<textarea bind:value={draft.notes} rows="3" maxlength="2000"></textarea>
	</label>
	<label class="row compact">
		<input type="checkbox" bind:checked={draft.active} />
		{m.movement_active()}
	</label>
	{#if error}<p class="error">{error}</p>{/if}
	<button type="submit" disabled={busy}>{submitLabel}</button>
</form>
