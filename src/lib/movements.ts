export const MOVEMENT_PATTERNS = [
	'lower_push',
	'upper_push',
	'upper_push_horizontal',
	'upper_push_vertical',
	'lower_pull',
	'upper_pull',
	'upper_pull_horizontal',
	'upper_pull_vertical',
	'power',
	'carry',
	'core',
	'core_mcgill',
	'wl'
] as const;

export const LOAD_TYPES = ['kg', 'BW', 'band', 'time'] as const;
export const LATERALITIES = ['', 'bilateral', 'unilateral', 'alternating'] as const;

export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];
export type LoadType = (typeof LOAD_TYPES)[number];
export type Laterality = (typeof LATERALITIES)[number];

export type MovementRecord = {
	id: string;
	coach_id: string;
	movement_id: string;
	name_en: string;
	name_zh: string;
	pattern: MovementPattern;
	equipment: string;
	laterality: Laterality;
	load_type: LoadType;
	aliases: string[];
	tags: string[];
	active: boolean;
	notes: string;
	created_at: string;
	updated_at: string;
	is_default?: boolean;
	hidden?: boolean;
	source?: string;
};

export type MovementDraft = {
	movement_id: string;
	name_en: string;
	name_zh: string;
	pattern: MovementPattern | '';
	equipment: string;
	laterality: Laterality;
	load_type: LoadType | '';
	aliases: string[];
	tags: string[];
	active: boolean;
	notes: string;
};

export type MovementField =
	| 'movement_id'
	| 'name_en'
	| 'name_zh'
	| 'pattern'
	| 'equipment'
	| 'laterality'
	| 'load_type'
	| 'aliases'
	| 'tags'
	| 'active'
	| 'notes';

const PATTERN_ALIASES: Record<string, MovementPattern> = {
	lower_push: 'lower_push',
	'lower push': 'lower_push',
	lowerpush: 'lower_push',
	下肢推: 'lower_push',
	upper_push: 'upper_push',
	'upper push': 'upper_push',
	上肢推: 'upper_push',
	upper_push_horizontal: 'upper_push_horizontal',
	'upper push horizontal': 'upper_push_horizontal',
	'horizontal push': 'upper_push_horizontal',
	'horizontal upper push': 'upper_push_horizontal',
	水平推: 'upper_push_horizontal',
	'上肢推（水平）': 'upper_push_horizontal',
	'上肢推(水平)': 'upper_push_horizontal',
	upper_push_vertical: 'upper_push_vertical',
	'upper push vertical': 'upper_push_vertical',
	'vertical push': 'upper_push_vertical',
	'vertical upper push': 'upper_push_vertical',
	垂直推: 'upper_push_vertical',
	'上肢推（垂直）': 'upper_push_vertical',
	'上肢推(垂直)': 'upper_push_vertical',
	lower_pull: 'lower_pull',
	'lower pull': 'lower_pull',
	下肢拉: 'lower_pull',
	upper_pull: 'upper_pull',
	'upper pull': 'upper_pull',
	上肢拉: 'upper_pull',
	upper_pull_horizontal: 'upper_pull_horizontal',
	'upper pull horizontal': 'upper_pull_horizontal',
	'horizontal pull': 'upper_pull_horizontal',
	'horizontal upper pull': 'upper_pull_horizontal',
	水平拉: 'upper_pull_horizontal',
	'上肢拉（水平）': 'upper_pull_horizontal',
	'上肢拉(水平)': 'upper_pull_horizontal',
	upper_pull_vertical: 'upper_pull_vertical',
	'upper pull vertical': 'upper_pull_vertical',
	'vertical pull': 'upper_pull_vertical',
	'vertical upper pull': 'upper_pull_vertical',
	垂直拉: 'upper_pull_vertical',
	'上肢拉（垂直）': 'upper_pull_vertical',
	'上肢拉(垂直)': 'upper_pull_vertical',
	power: 'power',
	爆發: 'power',
	carry: 'carry',
	'farmer carry': 'carry',
	走: 'carry',
	core: 'core',
	核心: 'core',
	core_mcgill: 'core_mcgill',
	'core mcgill': 'core_mcgill',
	'core (mcgill)': 'core_mcgill',
	'mcgill core': 'core_mcgill',
	'核心（mcgill）': 'core_mcgill',
	'核心(mcgill)': 'core_mcgill',
	wl: 'wl',
	'olympic weightlifting': 'wl',
	weightlifting: 'wl',
	奧林匹克舉重: 'wl',
	舉重: 'wl'
};

const LOAD_ALIASES: Record<string, LoadType> = {
	kg: 'kg',
	kgs: 'kg',
	kilogram: 'kg',
	kilograms: 'kg',
	bw: 'BW',
	bodyweight: 'BW',
	'body weight': 'BW',
	自體: 'BW',
	band: 'band',
	bands: 'band',
	彈力帶: 'band',
	time: 'time',
	timed: 'time',
	duration: 'time',
	時間: 'time'
};

const LATERALITY_ALIASES: Record<string, Laterality> = {
	'': '',
	bilateral: 'bilateral',
	both: 'bilateral',
	雙側: 'bilateral',
	unilateral: 'unilateral',
	single: 'unilateral',
	單側: 'unilateral',
	alternating: 'alternating',
	alternate: 'alternating',
	交替: 'alternating'
};

export function normalizeKey(value: string): string {
	return value.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

export function parsePattern(value: string): MovementPattern | null {
	const raw = value.trim();
	if (!raw) return null;
	return PATTERN_ALIASES[raw] ?? PATTERN_ALIASES[normalizeKey(raw)] ?? null;
}

export function loadTypeFromEquipment(equipment: string): LoadType {
	const key = equipment.trim().toLowerCase();
	if (key === 'bodyweight') return 'BW';
	if (key === 'band') return 'band';
	return 'kg';
}

export function parseLoadType(value: string): LoadType | null {
	const raw = value.trim();
	if (!raw) return null;
	return (
		LOAD_ALIASES[raw] ?? LOAD_ALIASES[normalizeKey(raw)] ?? LOAD_ALIASES[raw.toLowerCase()] ?? null
	);
}

export function parseLaterality(value: string): Laterality | null {
	const raw = value.trim();
	if (!raw) return '';
	return LATERALITY_ALIASES[raw] ?? LATERALITY_ALIASES[normalizeKey(raw)] ?? null;
}

export function parseActive(value: string): boolean | null {
	const raw = value.trim().toLowerCase();
	if (!raw) return true;
	if (['true', 't', 'yes', 'y', '1', 'active'].includes(raw)) return true;
	if (['false', 'f', 'no', 'n', '0', 'inactive'].includes(raw)) return false;
	return null;
}

export function splitList(value: string): string[] {
	return value
		.split(/[,;|，、]/)
		.map((part) => part.trim())
		.filter(Boolean);
}

export function joinList(values: string[]): string {
	return values.join(', ');
}

export function normalizeMovementId(value: string): string {
	return value.trim();
}

export function isValidMovementId(value: string): boolean {
	const id = normalizeMovementId(value);
	return id.length >= 1 && id.length <= 64;
}

export function generateMovementId(): string {
	return `mov_${crypto.randomUUID().replaceAll('-', '')}`;
}

export function ensureMovementId(value: string): string {
	const id = normalizeMovementId(value);
	return id || generateMovementId();
}

export function isValidMovementName(value: string): boolean {
	const name = value.trim();
	return name.length >= 1 && name.length <= 120;
}

export function emptyMovementDraft(): MovementDraft {
	return {
		movement_id: '',
		name_en: '',
		name_zh: '',
		pattern: '',
		equipment: '',
		laterality: '',
		load_type: '',
		aliases: [],
		tags: [],
		active: true,
		notes: ''
	};
}

export function draftFromRecord(record: MovementRecord): MovementDraft {
	return {
		movement_id: record.movement_id,
		name_en: record.name_en,
		name_zh: record.name_zh,
		pattern: record.pattern,
		equipment: record.equipment,
		laterality: record.laterality,
		load_type: record.load_type,
		aliases: [...record.aliases],
		tags: [...record.tags],
		active: record.active,
		notes: record.notes
	};
}

export function validateDraft(draft: MovementDraft): MovementField[] {
	const errors: MovementField[] = [];
	if (draft.movement_id && !isValidMovementId(draft.movement_id)) errors.push('movement_id');
	if (!isValidMovementName(draft.name_en)) errors.push('name_en');
	if (draft.name_zh.trim().length > 120) errors.push('name_zh');
	if (!draft.pattern || !MOVEMENT_PATTERNS.includes(draft.pattern)) errors.push('pattern');
	if (draft.equipment.trim().length > 80) errors.push('equipment');
	if (!LATERALITIES.includes(draft.laterality)) errors.push('laterality');
	if (!draft.load_type || !LOAD_TYPES.includes(draft.load_type)) errors.push('load_type');
	if (draft.notes.length > 2000) errors.push('notes');
	return errors;
}

export function movementSearchText(
	movement: Pick<MovementRecord, 'name_en' | 'name_zh' | 'aliases' | 'movement_id' | 'tags'>
): string {
	return [
		movement.movement_id,
		movement.name_en,
		movement.name_zh,
		...movement.aliases,
		...movement.tags
	]
		.join(' ')
		.toLowerCase();
}

export function matchesMovementQuery(
	movement: Pick<MovementRecord, 'name_en' | 'name_zh' | 'aliases' | 'movement_id' | 'tags'>,
	query: string
): boolean {
	const needle = query.trim().toLowerCase();
	if (!needle) return true;
	return movementSearchText(movement).includes(needle);
}

export function filterMovements(
	movements: MovementRecord[],
	options: {
		query?: string;
		pattern?: string;
		loadType?: string;
		includeInactive?: boolean;
		includeHidden?: boolean;
	} = {}
): MovementRecord[] {
	return movements.filter((movement) => {
		if (!options.includeInactive && !movement.active) return false;
		if (!options.includeHidden && movement.hidden) return false;
		if (options.pattern && movement.pattern !== options.pattern) return false;
		if (options.loadType && movement.load_type !== options.loadType) return false;
		return matchesMovementQuery(movement, options.query ?? '');
	});
}

export function selectableMovements(movements: MovementRecord[]): MovementRecord[] {
	return movements.filter((movement) => movement.active && !movement.hidden);
}

export function customMovements(movements: MovementRecord[]): MovementRecord[] {
	return movements.filter((movement) => !movement.is_default);
}

export function movementLabel(
	movement: Pick<MovementRecord, 'name_en' | 'name_zh'>,
	locale: string
): string {
	if (locale.startsWith('zh') && movement.name_zh.trim()) {
		return movement.name_zh;
	}
	return movement.name_en;
}

export function sameList(a: string[], b: string[]): boolean {
	if (a.length !== b.length) return false;
	return a.every((value, index) => value === b[index]);
}

export function movementEqualsDraft(record: MovementRecord, draft: MovementDraft): boolean {
	return (
		record.movement_id === normalizeMovementId(draft.movement_id) &&
		record.name_en === draft.name_en.trim() &&
		record.name_zh === draft.name_zh.trim() &&
		record.pattern === draft.pattern &&
		record.equipment === draft.equipment.trim() &&
		record.laterality === draft.laterality &&
		record.load_type === draft.load_type &&
		sameList(record.aliases, draft.aliases) &&
		sameList(record.tags, draft.tags) &&
		record.active === draft.active &&
		record.notes === draft.notes.trim()
	);
}

export function changedFields(record: MovementRecord, draft: MovementDraft): MovementField[] {
	const fields: MovementField[] = [];
	if (record.name_en !== draft.name_en.trim()) fields.push('name_en');
	if (record.name_zh !== draft.name_zh.trim()) fields.push('name_zh');
	if (record.pattern !== draft.pattern) fields.push('pattern');
	if (record.equipment !== draft.equipment.trim()) fields.push('equipment');
	if (record.laterality !== draft.laterality) fields.push('laterality');
	if (record.load_type !== draft.load_type) fields.push('load_type');
	if (!sameList(record.aliases, draft.aliases)) fields.push('aliases');
	if (!sameList(record.tags, draft.tags)) fields.push('tags');
	if (record.active !== draft.active) fields.push('active');
	if (record.notes !== draft.notes.trim()) fields.push('notes');
	return fields;
}
