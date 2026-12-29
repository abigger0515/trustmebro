import { headerIndex, parseCsv } from './csv';
import {
	changedFields,
	generateMovementId,
	isValidMovementId,
	isValidMovementName,
	normalizeMovementId,
	parseActive,
	parseLaterality,
	parseLoadType,
	parsePattern,
	splitList,
	type MovementDraft,
	type MovementField,
	type MovementRecord
} from './movements';

export type ImportRowError =
	| 'invalid_movement_id'
	| 'missing_name_en'
	| 'invalid_name_en'
	| 'invalid_name_zh'
	| 'missing_pattern'
	| 'invalid_pattern'
	| 'invalid_equipment'
	| 'invalid_laterality'
	| 'missing_load_type'
	| 'invalid_load_type'
	| 'invalid_active'
	| 'invalid_notes'
	| 'duplicate_movement_id';

export type ImportAction = 'create' | 'update' | 'skip' | 'invalid';

export type ImportPreviewRow = {
	line: number;
	action: ImportAction;
	draft: MovementDraft | null;
	existing: MovementRecord | null;
	changes: MovementField[];
	errors: ImportRowError[];
};

export type ImportPreview = {
	fileError: 'empty' | 'missing_headers' | 'parse_error' | null;
	missingHeaders: string[];
	rows: ImportPreviewRow[];
	counts: {
		create: number;
		update: number;
		skip: number;
		invalid: number;
	};
};

const REQUIRED_HEADERS: { key: string; aliases: string[] }[] = [
	{ key: 'name_en', aliases: ['name_en', 'english', 'english_name'] },
	{ key: 'pattern', aliases: ['pattern'] },
	{ key: 'load_type', aliases: ['load_type', 'load'] }
];

const OPTIONAL_HEADERS: { key: string; aliases: string[] }[] = [
	{ key: 'movement_id', aliases: ['movement_id', 'id'] },
	{ key: 'name_zh', aliases: ['name_zh', 'chinese', 'chinese_name', 'name_zh_tw'] },
	{ key: 'equipment', aliases: ['equipment'] },
	{ key: 'laterality', aliases: ['laterality'] },
	{ key: 'aliases', aliases: ['aliases', 'alias'] },
	{ key: 'tags', aliases: ['tags', 'tag'] },
	{ key: 'active', aliases: ['active'] },
	{ key: 'notes', aliases: ['notes', 'note'] }
];

function cell(row: string[], index: number): string {
	if (index < 0) return '';
	return row[index] ?? '';
}

function emptyCounts() {
	return { create: 0, update: 0, skip: 0, invalid: 0 };
}

export function previewMovementImport(csvText: string, existing: MovementRecord[]): ImportPreview {
	let table;
	try {
		table = parseCsv(csvText);
	} catch {
		return {
			fileError: 'parse_error',
			missingHeaders: [],
			rows: [],
			counts: emptyCounts()
		};
	}

	if (table.headers.length === 0) {
		return {
			fileError: 'empty',
			missingHeaders: [],
			rows: [],
			counts: emptyCounts()
		};
	}

	const missingHeaders = REQUIRED_HEADERS.filter(
		(header) => headerIndex(table.headers, header.aliases) < 0
	).map((header) => header.key);

	if (missingHeaders.length > 0) {
		return {
			fileError: 'missing_headers',
			missingHeaders,
			rows: [],
			counts: emptyCounts()
		};
	}

	const indexes = Object.fromEntries(
		[...REQUIRED_HEADERS, ...OPTIONAL_HEADERS].map((header) => [
			header.key,
			headerIndex(table.headers, header.aliases)
		])
	) as Record<string, number>;

	const existingByExternalId = new Map(
		existing.map((movement) => [movement.movement_id, movement])
	);
	const seen = new Set<string>();
	const rows: ImportPreviewRow[] = [];

	table.rows.forEach((raw, offset) => {
		const line = offset + 2;
		const errors: ImportRowError[] = [];
		const movementId = normalizeMovementId(cell(raw, indexes.movement_id));
		const nameEn = cell(raw, indexes.name_en).trim();
		const nameZh = cell(raw, indexes.name_zh).trim();
		const patternRaw = cell(raw, indexes.pattern);
		const equipment = cell(raw, indexes.equipment).trim();
		const lateralityRaw = cell(raw, indexes.laterality);
		const loadRaw = cell(raw, indexes.load_type);
		const aliases = splitList(cell(raw, indexes.aliases));
		const tags = splitList(cell(raw, indexes.tags));
		const activeRaw = cell(raw, indexes.active);
		const notes = cell(raw, indexes.notes).trim();

		if (movementId && !isValidMovementId(movementId)) errors.push('invalid_movement_id');

		if (!nameEn) errors.push('missing_name_en');
		else if (!isValidMovementName(nameEn)) errors.push('invalid_name_en');

		if (nameZh.length > 120) errors.push('invalid_name_zh');

		const pattern = parsePattern(patternRaw);
		if (!patternRaw.trim()) errors.push('missing_pattern');
		else if (!pattern) errors.push('invalid_pattern');

		if (equipment.length > 80) errors.push('invalid_equipment');

		const laterality = parseLaterality(lateralityRaw);
		if (laterality === null) errors.push('invalid_laterality');

		const loadType = parseLoadType(loadRaw);
		if (!loadRaw.trim()) errors.push('missing_load_type');
		else if (!loadType) errors.push('invalid_load_type');

		const active = parseActive(activeRaw);
		if (active === null) errors.push('invalid_active');

		if (notes.length > 2000) errors.push('invalid_notes');

		if (movementId && seen.has(movementId)) errors.push('duplicate_movement_id');
		if (movementId) seen.add(movementId);

		if (errors.length > 0 || !pattern || !loadType || laterality === null || active === null) {
			rows.push({
				line,
				action: 'invalid',
				draft: null,
				existing: movementId ? (existingByExternalId.get(movementId) ?? null) : null,
				changes: [],
				errors
			});
			return;
		}

		const assignedId = movementId || generateMovementId();
		if (!movementId) seen.add(assignedId);

		const draft: MovementDraft = {
			movement_id: assignedId,
			name_en: nameEn,
			name_zh: nameZh,
			pattern,
			equipment,
			laterality,
			load_type: loadType,
			aliases,
			tags,
			active,
			notes
		};

		const current = movementId ? (existingByExternalId.get(movementId) ?? null) : null;
		if (!current) {
			rows.push({ line, action: 'create', draft, existing: null, changes: [], errors: [] });
			return;
		}

		const changes = changedFields(current, draft);
		rows.push({
			line,
			action: changes.length === 0 ? 'skip' : 'update',
			draft,
			existing: current,
			changes,
			errors: []
		});
	});

	const counts = emptyCounts();
	for (const row of rows) {
		counts[row.action] += 1;
	}

	return { fileError: null, missingHeaders: [], rows, counts };
}

export function importableDrafts(preview: ImportPreview): MovementDraft[] {
	return preview.rows
		.filter((row) => (row.action === 'create' || row.action === 'update') && row.draft)
		.map((row) => row.draft as MovementDraft);
}
