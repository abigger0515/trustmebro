<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { applyMovementImport, listMovements } from '#lib/api.js';
	import { customMovements, movementLabel } from '#lib/movements.js';
	import { authState } from '#lib/auth.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { refreshMovements } from '#lib/movement-library.svelte.js';
	import {
		importableDrafts,
		previewMovementImport,
		type ImportPreview,
		type ImportRowError
	} from '#lib/movement-import.js';

	let preview = $state<ImportPreview | null>(null);
	let fileName = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let applied = $state<string | null>(null);

	function errorLabel(code: ImportRowError): string {
		switch (code) {
			case 'invalid_movement_id':
				return m.import_error_invalid_movement_id();
			case 'missing_name_en':
				return m.import_error_missing_name_en();
			case 'invalid_name_en':
				return m.import_error_invalid_name_en();
			case 'invalid_name_zh':
				return m.import_error_invalid_name_zh();
			case 'missing_pattern':
				return m.import_error_missing_pattern();
			case 'invalid_pattern':
				return m.import_error_invalid_pattern();
			case 'invalid_equipment':
				return m.import_error_invalid_equipment();
			case 'invalid_laterality':
				return m.import_error_invalid_laterality();
			case 'missing_load_type':
				return m.import_error_missing_load_type();
			case 'invalid_load_type':
				return m.import_error_invalid_load_type();
			case 'invalid_active':
				return m.import_error_invalid_active();
			case 'invalid_notes':
				return m.import_error_invalid_notes();
			case 'duplicate_movement_id':
				return m.import_error_duplicate_movement_id();
		}
	}

	async function onFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		preview = null;
		applied = null;
		error = null;
		if (!file) return;
		fileName = file.name;
		try {
			const text = await file.text();
			const existing = customMovements(await listMovements());
			preview = previewMovementImport(text, existing);
		} catch {
			error = m.error_generic();
		}
	}

	async function apply() {
		if (!preview || !authState.coach) return;
		busy = true;
		error = null;
		try {
			const drafts = importableDrafts(preview);
			await applyMovementImport(authState.coach.id, drafts);
			await refreshMovements();
			applied = m.import_applied({
				created: String(preview.counts.create),
				updated: String(preview.counts.update),
				skipped: String(preview.counts.skip)
			});
			preview = previewMovementImport(
				// Recompute against the saved library so a second apply shows skips.
				rebuildCsv(preview),
				customMovements(await listMovements())
			);
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}

	function rebuildCsv(current: ImportPreview): string {
		const header =
			'movement_id,name_en,name_zh,pattern,equipment,laterality,load_type,aliases,tags,active,notes';
		const lines = current.rows
			.filter((row) => row.draft)
			.map((row) => {
				const draft = row.draft!;
				return [
					draft.movement_id,
					draft.name_en,
					draft.name_zh,
					draft.pattern,
					draft.equipment,
					draft.laterality,
					draft.load_type,
					draft.aliases.join(';'),
					draft.tags.join(';'),
					draft.active ? 'TRUE' : 'FALSE',
					draft.notes
				]
					.map((value) => `"${String(value).replaceAll('"', '""')}"`)
					.join(',');
			});
		return [header, ...lines].join('\n');
	}
</script>

<svelte:head>
	<title>{m.import_title()} · {m.app_name()}</title>
</svelte:head>

<main class="page stack">
	<a
		class="back-link icon-btn"
		href={resolve(localizeHref('/app/movements') as Path)}
		aria-label={m.movements_back()}
		title={m.movements_back()}
	>
		<Icon name="chevron-left" />
	</a>
	<section class="card stack">
		<h1>{m.import_title()}</h1>
		<p class="muted">{m.import_help()}</p>
		<label>
			{m.import_file()}
			<input type="file" accept=".csv,text/csv" onchange={onFile} />
		</label>
		{#if fileName}<p class="muted">{fileName}</p>{/if}
		{#if error}<p class="error">{error}</p>{/if}
		{#if applied}<p class="ok">{applied}</p>{/if}
	</section>

	{#if preview}
		<section class="card stack">
			{#if preview.fileError === 'empty'}
				<p class="error">{m.import_empty()}</p>
			{:else if preview.fileError === 'parse_error'}
				<p class="error">{m.import_parse_error()}</p>
			{:else if preview.fileError === 'missing_headers'}
				<p class="error">
					{m.import_missing_headers({ headers: preview.missingHeaders.join(', ') })}
				</p>
			{:else}
				<p>
					{m.import_counts({
						create: String(preview.counts.create),
						update: String(preview.counts.update),
						skip: String(preview.counts.skip),
						invalid: String(preview.counts.invalid)
					})}
				</p>

				<div class="import-preview">
					{#if preview.counts.invalid > 0}
						<div class="stack">
							<h2>{m.import_invalid_title()}</h2>
							<ul class="list">
								{#each preview.rows.filter((row) => row.action === 'invalid') as row (row.line)}
									<li class="invalid-row">
										<strong>{m.import_line({ line: String(row.line) })}</strong>
										<span class="error">{row.errors.map(errorLabel).join(' · ')}</span>
									</li>
								{/each}
							</ul>
						</div>
					{/if}

					<div class="table-wrap wide">
						<table>
							<thead>
								<tr>
									<th>{m.import_line_short()}</th>
									<th>{m.import_action()}</th>
									<th>{m.movement_id()}</th>
									<th>{m.movement_name()}</th>
									<th>{m.import_changes()}</th>
								</tr>
							</thead>
							<tbody>
								{#each preview.rows as row (row.line)}
									<tr class={{ invalid: row.action === 'invalid' }}>
										<td>{row.line}</td>
										<td>
											{row.action === 'create'
												? m.import_action_create()
												: row.action === 'update'
													? m.import_action_update()
													: row.action === 'skip'
														? m.import_action_skip()
														: m.import_action_invalid()}
										</td>
										<td>{row.draft?.movement_id ?? row.existing?.movement_id ?? '—'}</td>
										<td>
											{row.draft
												? movementLabel(row.draft, getLocale())
												: row.existing
													? movementLabel(row.existing, getLocale())
													: '—'}
										</td>
										<td>
											{#if row.action === 'invalid'}
												{row.errors.map(errorLabel).join(' · ')}
											{:else if row.changes.length > 0}
												{row.changes.join(', ')}
											{:else}
												—
											{/if}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>

				<button
					type="button"
					disabled={busy || preview.counts.create + preview.counts.update === 0}
					onclick={apply}
				>
					{m.import_apply()}
				</button>
			{/if}
		</section>
	{/if}
</main>
