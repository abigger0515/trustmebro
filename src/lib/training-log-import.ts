import { createHash } from 'node:crypto';
import { parse as parseYaml } from 'yaml';
import { parseCsv } from './csv';
import { currencyExponent } from './ledger';
import type { LoadType, MovementPattern } from './movements';

export const DEFAULT_INPUT_DIR = 'import-data';
export const DEFAULT_ONE_TO_ONE_SESSIONS = 8;
export const IMPORT_NAMESPACE = '7c3e1a90-4b2d-5f18-9c6a-1d8e0b4f2a71';

export type ClientType = 'one_to_one';
export type Billing = 'billed' | 'non_billed';
export type PaymentTiming = 'prepaid' | 'postpaid';

export type MovementLibraryEntry = {
	movement_id: string;
	name_en: string;
	name_zh: string;
	pattern: MovementPattern;
	load_type: LoadType;
	aliases: string[];
};

export type ImportOptions = {
	clientName: string;
	clientType: ClientType;
	billing: Billing;
	paymentTiming: PaymentTiming;
	rate: number | null;
	from: string | null;
	to: string | null;
	coachEmail: string;
	currency: string;
	allowExistingPackages: boolean;
};

export type LogOverride = {
	line: number;
	exclude?: boolean;
	kg?: string | number | null;
	reps?: string | number | null;
	rpe?: string | number | null;
	notes?: string;
	movement?: string;
	bodyweight?: boolean;
	load_type?: LoadType;
	band_label?: string | null;
	date?: string;
	set?: string | number;
};

export type PaymentOverride = {
	line: number;
	exclude?: boolean;
	date_paid?: string;
	amount_twd?: string | number | null;
	sessions_purchased?: string | number | null;
	block_no?: string | number | null;
	method?: string;
	note?: string;
};

export type ImportOverrides = {
	log?: LogOverride[];
	payments?: PaymentOverride[];
	movements?: Record<string, string>;
};

export type QuestionableRow = {
	source: 'log' | 'payments';
	line: number;
	reason: string;
	detail: string;
};

export type SkippedRow = {
	line: number;
	reason: string;
	detail: string;
};

export type PlannedSet = {
	line: number;
	date: string;
	blockSession: string;
	movementLabel: string;
	mappedNameEn: string;
	pattern: MovementPattern;
	setNumber: number;
	loadType: LoadType;
	loadKg: number | null;
	bandLabel: string | null;
	reps: number | null;
	rpe: number | null;
	notes: string;
};

export type PlannedSession = {
	date: string;
	sets: PlannedSet[];
};

export type PlannedPayment = {
	line: number;
	paidOn: string;
	blockNo: number | null;
	sessions: number;
	sessionsInferred: boolean;
	amountMajor: number;
	amountInferred: boolean;
	method: string;
	note: string;
	complimentary: boolean;
};

export type PaymentsSummary = {
	rate: number | null;
	sessionsGranted: number | null;
	sessionsConsumed: number | null;
	remaining: number | null;
	amountTotal: number | null;
};

export type ImportPlan = {
	options: ImportOptions;
	logRows: number;
	paymentRows: number;
	completedSets: PlannedSet[];
	skipped: SkippedRow[];
	sessions: PlannedSession[];
	payments: PlannedPayment[];
	unmatchedMovements: { line: number; label: string }[];
	questionable: QuestionableRow[];
	fixes: QuestionableRow[];
	summary: PaymentsSummary;
	grantedSessions: number;
	consumedSessions: number;
	derivedRemaining: number;
	amountTotal: number;
	errors: string[];
};

const BUILTIN_ALIASES: Record<string, string> = {
	'high bar squat': 'Barbell Back Squat',
	'high bar': 'Barbell Back Squat',
	'high-bar squat': 'Barbell Back Squat',
	'low bar squat': 'Barbell Back Squat',
	'low bar': 'Barbell Back Squat',
	'low-bar squat': 'Barbell Back Squat',
	'low back squat': 'Barbell Back Squat',
	高槓: 'Barbell Back Squat',
	低槓: 'Barbell Back Squat',
	槓鈴高槓深蹲: 'Barbell Back Squat',
	槓鈴低槓深蹲: 'Barbell Back Squat',
	'front squat': 'Barbell Front Squat',
	'front barbell squat': 'Barbell Front Squat',
	'zercher squat': 'Zercher Squat',
	'zercher squats': 'Zercher Squat',
	'box squat': 'Barbell Box Squat',
	'barbell box squat': 'Barbell Box Squat'
};

const BAND_LABELS = new Set(
	['y', 'o', 'r', 'g', 'b', 'yellow', 'orange', 'red', 'green', 'blue', 'black', 'band'].map((v) =>
		v.toLowerCase()
	)
);

const NO_RESULT = /^(no data|planned|n\/a|na|-|—|–)$/i;

export function uuidV5(name: string, namespace = IMPORT_NAMESPACE): string {
	const ns = Buffer.from(namespace.replace(/-/g, ''), 'hex');
	const hash = createHash('sha1').update(ns).update(name, 'utf8').digest();
	hash[6] = (hash[6] & 0x0f) | 0x50;
	hash[8] = (hash[8] & 0x3f) | 0x80;
	const hex = hash.subarray(0, 16).toString('hex');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function parseDefaultMovementLibrary(csvText: string): MovementLibraryEntry[] {
	const table = parseCsv(csvText);
	const idx = {
		name_en: headerFind(table.headers, ['name_en', 'english']),
		name_zh: headerFind(table.headers, ['name_zh_tw', 'name_zh', 'chinese']),
		pattern: headerFind(table.headers, ['pattern']),
		equipment: headerFind(table.headers, ['equipment']),
		aliases: headerFind(table.headers, ['aliases', 'alias']),
		movement_id: headerFind(table.headers, ['movement_id', 'id'])
	};
	return table.rows.map((row) => {
		const nameEn = cell(row, idx.name_en).trim();
		const equipment = cell(row, idx.equipment).trim();
		const loadType: LoadType =
			equipment === 'Bodyweight' ? 'BW' : equipment === 'Band' ? 'band' : 'kg';
		const aliases = cell(row, idx.aliases)
			.split(';')
			.map((alias) => alias.trim())
			.filter(Boolean);
		const movementId =
			cell(row, idx.movement_id).trim() ||
			`def_${nameEn
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '_')
				.replace(/^_|_$/g, '')}`;
		return {
			movement_id: movementId,
			name_en: nameEn,
			name_zh: cell(row, idx.name_zh).trim(),
			pattern: (cell(row, idx.pattern).trim() || 'core') as MovementPattern,
			load_type: loadType,
			aliases
		};
	});
}

export function parseOverridesText(text: string, filename = ''): ImportOverrides {
	const trimmed = text.trim();
	if (!trimmed) return {};
	const raw =
		filename.endsWith('.json') || trimmed.startsWith('{')
			? (JSON.parse(trimmed) as unknown)
			: (parseYaml(trimmed) as unknown);
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		throw new Error('overrides file must be a JSON or YAML object');
	}
	const record = raw as Record<string, unknown>;
	return {
		log: Array.isArray(record.log) ? (record.log as LogOverride[]) : undefined,
		payments: Array.isArray(record.payments) ? (record.payments as PaymentOverride[]) : undefined,
		movements:
			record.movements && typeof record.movements === 'object' && !Array.isArray(record.movements)
				? (record.movements as Record<string, string>)
				: undefined
	};
}

export function buildImportPlan(input: {
	logCsv: string;
	paymentsCsv: string;
	library: MovementLibraryEntry[];
	options: ImportOptions;
	overrides?: ImportOverrides;
}): ImportPlan {
	const overrides = input.overrides ?? {};
	const errors: string[] = [];
	const questionable: QuestionableRow[] = [];
	const fixes: QuestionableRow[] = [];
	const skipped: SkippedRow[] = [];
	const unmatchedMovements: { line: number; label: string }[] = [];

	if (!input.options.clientName.trim()) errors.push('client name is required');
	if (!input.options.coachEmail.trim()) errors.push('coach email is required');
	if (input.options.clientType !== 'one_to_one') {
		errors.push('only client type one-to-one is supported');
	}

	const logTable = safeParse(input.logCsv, 'Log', errors);
	const paymentsTable = safeParse(input.paymentsCsv, 'Payments', errors);
	const logOverrides = indexOverrides(overrides.log);
	const paymentOverrides = indexOverrides(overrides.payments);
	const extraAliases = normalizeAliasMap(overrides.movements);

	const logHeaders = logTable ? detectLogColumns(logTable.headers) : null;
	if (logTable && !logHeaders) errors.push('Log CSV is missing date or movement headers');

	const parsedLog: ParsedLogRow[] = [];
	if (logTable && logHeaders) {
		logTable.rows.forEach((raw, offset) => {
			const line = offset + 2;
			const override = logOverrides.get(line);
			if (override?.exclude) {
				skipped.push({ line, reason: 'excluded', detail: 'excluded by overrides file' });
				return;
			}
			const dateRaw = override?.date ?? cell(raw, logHeaders.date);
			const date = parseDate(dateRaw);
			if (!date) {
				if (rowBlank(raw)) return;
				skipped.push({ line, reason: 'invalid_date', detail: `unparsed date "${dateRaw}"` });
				questionable.push({
					source: 'log',
					line,
					reason: 'invalid_date',
					detail: `could not parse date "${dateRaw}"`
				});
				return;
			}
			if (!inRange(date, input.options.from, input.options.to)) {
				skipped.push({ line, reason: 'out_of_range', detail: date });
				return;
			}

			const movementLabel = (override?.movement ?? cell(raw, logHeaders.movement)).trim();
			const kgRaw = stringifyOverride(override?.kg, cell(raw, logHeaders.kg));
			const repsRaw = stringifyOverride(override?.reps, cell(raw, logHeaders.reps));
			const rpeRaw = stringifyOverride(override?.rpe, cell(raw, logHeaders.rpe));
			const notes = (override?.notes ?? cell(raw, logHeaders.notes)).trim();
			const setRaw = stringifyOverride(override?.set, cell(raw, logHeaders.set));
			const status = logHeaders.status >= 0 ? cell(raw, logHeaders.status).trim() : '';

			parsedLog.push({
				line,
				date,
				blockSession: cell(raw, logHeaders.block).trim(),
				movementLabel,
				plannedKgRaw: cell(raw, logHeaders.plannedKg),
				plannedRepsRaw: cell(raw, logHeaders.plannedReps),
				kgRaw,
				repsRaw,
				rpeRaw,
				notes,
				setRaw,
				status,
				override
			});
		});
	}

	const completedSets: PlannedSet[] = [];
	const byDayMovement = new Map<string, ParsedLogRow[]>();
	for (const row of parsedLog) {
		const key = `${row.date}::${normalizeKey(row.movementLabel)}`;
		const list = byDayMovement.get(key) ?? [];
		list.push(row);
		byDayMovement.set(key, list);
	}

	for (const row of parsedLog) {
		const actual = hasActualResult(row);
		if (!actual) {
			const reason = skipReason(row);
			skipped.push({
				line: row.line,
				reason,
				detail: `${row.date} ${row.movementLabel}`.trim()
			});
			continue;
		}

		const mapped = matchMovement(row.movementLabel, input.library, extraAliases);
		if (!mapped) {
			unmatchedMovements.push({ line: row.line, label: row.movementLabel });
			questionable.push({
				source: 'log',
				line: row.line,
				reason: 'unmatched_movement',
				detail: row.movementLabel
			});
			continue;
		}

		const reps = parseNumber(row.repsRaw);
		const rpe = parseNumber(row.rpeRaw);
		let load = parseLoad(row.kgRaw, row.notes, mapped.load_type, row.override);

		// Band notes such as "O (done, no load recorded)" must win before carry-forward
		// or the bodyweight default, otherwise those sets become BW or disappear.
		if (load.kind === 'missing' && notesIndicateBand(row.notes)) {
			load = {
				kind: 'band',
				loadKg: null,
				bandLabel: bandFromNotes(row.notes) ?? 'band'
			};
		} else if (load.kind === 'missing' && notesIndicateBodyweight(row.notes)) {
			load = { kind: 'BW', loadKg: 0, bandLabel: null };
		}

		if (load.kind === 'missing' && reps !== null) {
			const siblings = byDayMovement.get(`${row.date}::${normalizeKey(row.movementLabel)}`) ?? [];
			const donor = firstLoadedSet(siblings, mapped.load_type);
			if (donor) {
				load = donor;
				fixes.push({
					source: 'log',
					line: row.line,
					reason: 'missing_load_carry_forward',
					detail: `reused ${describeLoad(donor)} from the first loaded set of ${mapped.name_en} on ${row.date}`
				});
			} else if (
				!row.notes &&
				!row.override?.bodyweight &&
				row.override?.load_type !== 'band' &&
				mapped.load_type !== 'band'
			) {
				load = { kind: 'BW', loadKg: 0, bandLabel: null };
				fixes.push({
					source: 'log',
					line: row.line,
					reason: 'bodyweight_default',
					detail: `treated ${mapped.name_en} set ${row.setRaw || '?'} on ${row.date} as bodyweight`
				});
			} else if (row.override?.bodyweight) {
				load = { kind: 'BW', loadKg: 0, bandLabel: null };
			} else if (mapped.load_type === 'band') {
				load = {
					kind: 'band',
					loadKg: null,
					bandLabel: bandFromNotes(row.notes) ?? 'band'
				};
			} else {
				questionable.push({
					source: 'log',
					line: row.line,
					reason: 'missing_load',
					detail: `${mapped.name_en} on ${row.date} has reps but no load`
				});
			}
		}

		if (load.kind === 'missing' && mapped.load_type === 'BW') {
			load = { kind: 'BW', loadKg: 0, bandLabel: null };
		}

		if (load.kind === 'missing' && mapped.load_type === 'band') {
			load = {
				kind: 'band',
				loadKg: null,
				bandLabel: bandFromNotes(row.notes) ?? 'band'
			};
		}

		if (reps === null) {
			questionable.push({
				source: 'log',
				line: row.line,
				reason: 'missing_reps',
				detail: `${mapped.name_en} on ${row.date} has a load but no reps`
			});
		}

		if (extraSetsInNotes(row.notes)) {
			questionable.push({
				source: 'log',
				line: row.line,
				reason: 'extra_sets_in_notes',
				detail: `kept notes unchanged: ${row.notes}`
			});
		}

		if (load.kind === 'missing') {
			load = { kind: mapped.load_type, loadKg: null, bandLabel: null };
			questionable.push({
				source: 'log',
				line: row.line,
				reason: 'unparsed_load',
				detail: `imported ${mapped.name_en} on ${row.date} with no parsed load`
			});
		}
		if (load.kind === 'missing') continue;

		completedSets.push({
			line: row.line,
			date: row.date,
			blockSession: row.blockSession,
			movementLabel: row.movementLabel,
			mappedNameEn: mapped.name_en,
			pattern: mapped.pattern,
			setNumber: parseSetNumber(row.setRaw, completedSets, row.date, mapped.name_en),
			loadType: load.kind,
			loadKg: load.loadKg,
			bandLabel: load.bandLabel,
			reps,
			rpe,
			notes: row.notes
		});
	}

	const sessions = groupSessions(completedSets);
	const summary = paymentsTable
		? parsePaymentsSummary(paymentsTable.headers, paymentsTable.rows)
		: emptySummary();
	const rate = input.options.rate ?? summary.rate;
	const payments: PlannedPayment[] = [];
	const paymentHeaders = paymentsTable ? detectPaymentColumns(paymentsTable.headers) : null;
	if (paymentsTable && paymentsTable.rows.length > 0 && !paymentHeaders) {
		errors.push('Payments CSV is missing date_paid header');
	}

	if (paymentsTable && paymentHeaders) {
		paymentsTable.rows.forEach((raw, offset) => {
			const line = offset + 2;
			const override = paymentOverrides.get(line);
			if (override?.exclude) {
				skipped.push({
					line,
					reason: 'excluded_payment',
					detail: 'excluded by overrides file'
				});
				return;
			}
			const dateRaw = override?.date_paid ?? cell(raw, paymentHeaders.date);
			if (!dateRaw.trim() && rowBlank(raw.slice(0, 6))) return;
			const paidOn = parseDate(dateRaw);
			if (!paidOn) {
				if (!dateRaw.trim()) return;
				questionable.push({
					source: 'payments',
					line,
					reason: 'invalid_date',
					detail: `could not parse payment date "${dateRaw}"`
				});
				return;
			}
			if (!inRange(paidOn, input.options.from, input.options.to)) {
				skipped.push({ line, reason: 'out_of_range_payment', detail: paidOn });
				return;
			}

			const sessionsRaw = stringifyOverride(
				override?.sessions_purchased,
				cell(raw, paymentHeaders.sessions)
			);
			const amountRaw = stringifyOverride(override?.amount_twd, cell(raw, paymentHeaders.amount));
			const method = (override?.method ?? cell(raw, paymentHeaders.method)).trim();
			const note = (override?.note ?? cell(raw, paymentHeaders.note)).trim();
			const blockRaw = stringifyOverride(override?.block_no, cell(raw, paymentHeaders.block));
			const complimentary = /^complimentary$/i.test(method);

			let sessionsInferred = false;
			let sessionsCount: number;
			if (!sessionsRaw.trim()) {
				sessionsCount = DEFAULT_ONE_TO_ONE_SESSIONS;
				sessionsInferred = true;
			} else {
				const parsed = parseNumber(sessionsRaw);
				if (parsed === null || parsed < 1) {
					questionable.push({
						source: 'payments',
						line,
						reason: 'invalid_sessions',
						detail: `invalid sessions_purchased "${sessionsRaw}"`
					});
					return;
				}
				sessionsCount = parsed;
			}

			let amountInferred = false;
			let amountMajor: number;
			if (!amountRaw.trim()) {
				if (complimentary) {
					amountMajor = 0;
				} else if (rate === null) {
					errors.push(
						`Payments line ${line} has a blank amount and no per-session rate was provided`
					);
					return;
				} else {
					amountMajor = sessionsCount * rate;
					amountInferred = true;
				}
			} else {
				const parsed = parseNumber(amountRaw);
				if (parsed === null || parsed < 0) {
					questionable.push({
						source: 'payments',
						line,
						reason: 'invalid_amount',
						detail: `invalid amount "${amountRaw}"`
					});
					return;
				}
				amountMajor = parsed;
			}

			if (sessionsInferred || amountInferred || inferredNote(note)) {
				questionable.push({
					source: 'payments',
					line,
					reason: 'inferred_payment',
					detail: [
						sessionsInferred ? `sessions defaulted to ${sessionsCount}` : null,
						amountInferred ? `amount defaulted to ${amountMajor}` : null,
						inferredNote(note) ? note : null
					]
						.filter(Boolean)
						.join('; ')
				});
			}

			payments.push({
				line,
				paidOn,
				blockNo: parseNumber(blockRaw),
				sessions: sessionsCount,
				sessionsInferred,
				amountMajor,
				amountInferred,
				method,
				note,
				complimentary
			});
		});
	}

	payments.sort((a, b) => {
		const blockA = a.blockNo ?? Number.MAX_SAFE_INTEGER;
		const blockB = b.blockNo ?? Number.MAX_SAFE_INTEGER;
		if (blockA !== blockB) return blockA - blockB;
		if (a.paidOn !== b.paidOn) return a.paidOn < b.paidOn ? -1 : 1;
		return a.line - b.line;
	});

	if (input.options.billing === 'billed' && payments.length === 0 && sessions.length > 0) {
		questionable.push({
			source: 'payments',
			line: 0,
			reason: 'no_payments',
			detail: 'no payment rows in range; consumption can drive a negative balance'
		});
	}

	const grantedSessions = payments.reduce((sum, payment) => sum + payment.sessions, 0);
	const consumedSessions = sessions.length;
	const derivedRemaining =
		input.options.billing === 'non_billed' ? 0 : grantedSessions - consumedSessions;
	const amountTotal = payments
		.filter((payment) => !payment.complimentary)
		.reduce((sum, payment) => sum + payment.amountMajor, 0);

	if (summary.remaining !== null && summary.remaining !== derivedRemaining) {
		questionable.push({
			source: 'payments',
			line: 0,
			reason: 'balance_mismatch',
			detail: `derived remaining ${derivedRemaining} vs Payments summary ${summary.remaining}`
		});
	}

	return {
		options: input.options,
		logRows: logTable?.rows.length ?? 0,
		paymentRows: paymentsTable?.rows.filter((row) => !rowBlank(row.slice(0, 6))).length ?? 0,
		completedSets,
		skipped,
		sessions,
		payments,
		unmatchedMovements,
		questionable,
		fixes,
		summary,
		grantedSessions,
		consumedSessions,
		derivedRemaining,
		amountTotal,
		errors
	};
}

export function formatDryRunReport(plan: ImportPlan): string {
	const skippedNoData = plan.skipped.filter(
		(row) => row.reason === 'no_data' || row.reason === 'planned'
	);
	const lines = [
		'Training log import dry run',
		`Client: ${plan.options.clientName} (${plan.options.clientType}, ${plan.options.billing})`,
		`Coach: ${plan.options.coachEmail}`,
		`Date range: ${plan.options.from ?? 'start'} .. ${plan.options.to ?? 'end'}`,
		'',
		'Counts',
		`  Log rows: ${plan.logRows}`,
		`  Payment rows: ${plan.paymentRows}`,
		`  Completed sets: ${plan.completedSets.length}`,
		`  Skipped rows: ${plan.skipped.length}`,
		`  Sessions (distinct completed dates): ${plan.sessions.length}`,
		`  Payments imported: ${plan.payments.length}`,
		'',
		'Balance',
		`  Sessions granted: ${plan.grantedSessions}`,
		`  Sessions consumed: ${plan.consumedSessions}`,
		`  Derived remaining: ${plan.derivedRemaining}`,
		`  Payments amount total: ${plan.amountTotal} ${plan.options.currency}`,
		`  Sheet summary remaining: ${plan.summary.remaining ?? 'n/a'}`,
		`  Sheet summary granted: ${plan.summary.sessionsGranted ?? 'n/a'}`,
		`  Sheet summary consumed: ${plan.summary.sessionsConsumed ?? 'n/a'}`,
		`  Sheet summary rate: ${plan.summary.rate ?? 'n/a'}`,
		''
	];

	lines.push(
		'Warning: dry-run cannot query the database, so it cannot tell whether this client already exists.'
	);
	lines.push(
		'If the reused client already has packages or ledger entries from the app, generated SQL aborts unless --allow-existing-packages is passed.'
	);
	lines.push(
		'Resolve a mistaken extra credit with reverse_ledger_entry, or rerun generate with --allow-existing-packages only when appending is intended.'
	);
	lines.push('');

	lines.push(`Unmatched movements: ${plan.unmatchedMovements.length}`);
	for (const row of plan.unmatchedMovements) {
		lines.push(`  line ${row.line}: ${row.label}`);
	}
	lines.push('');
	lines.push(`Skipped no data / PLANNED: ${skippedNoData.length}`);
	for (const row of plan.skipped) {
		lines.push(`  line ${row.line}: ${row.reason} (${row.detail})`);
	}
	lines.push('');
	lines.push(`Fixes: ${plan.fixes.length}`);
	for (const row of plan.fixes) {
		lines.push(`  ${row.source} line ${row.line}: ${row.reason} — ${row.detail}`);
	}
	lines.push('');
	lines.push(`Questionable rows: ${plan.questionable.length}`);
	for (const row of plan.questionable) {
		lines.push(`  ${row.source} line ${row.line}: ${row.reason} — ${row.detail}`);
	}
	if (plan.errors.length > 0) {
		lines.push('');
		lines.push('Errors');
		for (const error of plan.errors) lines.push(`  ${error}`);
	}
	lines.push('');
	lines.push('Dry run wrote nothing.');
	return lines.join('\n');
}

export function generateImportSql(plan: ImportPlan): string {
	if (plan.errors.length > 0) {
		throw new Error(`cannot generate SQL:\n${plan.errors.join('\n')}`);
	}
	if (plan.unmatchedMovements.length > 0) {
		throw new Error('cannot generate SQL while movements are unmatched');
	}

	const email = plan.options.coachEmail.trim().toLowerCase();
	const clientName = normalizeClientName(plan.options.clientName);
	const clientKey = uuidV5(`client:${email}:${clientName}`);
	const currency = plan.options.currency.trim().toUpperCase() || 'TWD';
	const exponent = currencyExponent(currency);
	const minor = (major: number) => Math.round(major * 10 ** exponent);

	const statements: string[] = [];
	statements.push(`-- TrustMeBro training-log import`);
	statements.push(`-- Client: ${clientName}`);
	statements.push(`-- Coach email: ${email}`);
	statements.push(`-- Idempotent: deterministic UUIDs and ledger idempotency keys.`);
	statements.push(`-- Single DO statement so supabase db query can execute the file.`);
	statements.push(`-- The DO block is one transaction and rolls back if the coach is missing.`);
	statements.push(`DO $import$`);
	statements.push(`DECLARE`);
	statements.push(`  v_coach_email text := ${sqlLiteral(email)};`);
	statements.push(`  v_client_name text := ${sqlLiteral(clientName)};`);
	statements.push(`  v_coach_profile uuid;`);
	statements.push(`  v_coach_id uuid;`);
	statements.push(`  v_client_id uuid;`);
	statements.push(`  v_client_count integer;`);
	statements.push(`  v_movement_id uuid;`);
	statements.push(`  v_session_id uuid;`);
	statements.push(`  v_participant_id uuid;`);
	statements.push(`  v_slot_id uuid;`);
	statements.push(`  v_package_id uuid;`);
	statements.push(`  v_result jsonb;`);
	statements.push(`BEGIN`);
	statements.push(
		`  SELECT id INTO v_coach_profile FROM auth.users WHERE lower(email) = v_coach_email;`
	);
	statements.push(`  IF v_coach_profile IS NULL THEN`);
	statements.push(`    RAISE EXCEPTION 'coach not found for email %', v_coach_email;`);
	statements.push(`  END IF;`);
	statements.push(
		`  SELECT id INTO v_coach_id FROM public.coaches WHERE profile_id = v_coach_profile;`
	);
	statements.push(`  IF v_coach_id IS NULL THEN`);
	statements.push(`    RAISE EXCEPTION 'no coach workspace for email %', v_coach_email;`);
	statements.push(`  END IF;`);
	statements.push(``);
	statements.push(`  PERFORM set_config('request.jwt.claim.sub', v_coach_profile::text, true);`);
	statements.push(`  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);`);
	statements.push(
		`  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_coach_profile::text, 'role', 'authenticated')::text, true);`
	);
	statements.push(``);
	statements.push(`  SELECT count(*) INTO v_client_count`);
	statements.push(`  FROM public.clients`);
	statements.push(`  WHERE coach_id = v_coach_id AND display_name = v_client_name;`);
	statements.push(`  IF v_client_count > 1 THEN`);
	statements.push(`    RAISE EXCEPTION 'multiple clients named % for this coach', v_client_name;`);
	statements.push(`  END IF;`);
	statements.push(`  SELECT id INTO v_client_id`);
	statements.push(`  FROM public.clients`);
	statements.push(`  WHERE coach_id = v_coach_id AND display_name = v_client_name;`);
	statements.push(`  IF v_client_id IS NULL THEN`);
	statements.push(`    v_client_id := ${sqlLiteral(clientKey)}::uuid;`);
	statements.push(`    INSERT INTO public.clients (id, coach_id, display_name, status, billing)`);
	statements.push(
		`    VALUES (v_client_id, v_coach_id, v_client_name, 'active', ${sqlLiteral(plan.options.billing)})`
	);
	statements.push(`    ON CONFLICT (id) DO NOTHING;`);
	statements.push(
		`    SELECT id INTO v_client_id FROM public.clients WHERE id = ${sqlLiteral(clientKey)}::uuid;`
	);
	statements.push(`    IF v_client_id IS NULL THEN`);
	statements.push(`      RAISE EXCEPTION 'failed to create client %', v_client_name;`);
	statements.push(`    END IF;`);
	statements.push(`  END IF;`);

	if (!plan.options.allowExistingPackages) {
		const importerKeys = importerLedgerKeys(plan, email, clientName);
		const keyList =
			importerKeys.length > 0
				? importerKeys.map((key) => `${sqlLiteral(key)}::uuid`).join(', ')
				: null;
		statements.push(``);
		statements.push(`  IF EXISTS (`);
		statements.push(`    SELECT 1 FROM public.packages p`);
		statements.push(`    WHERE p.client_id = v_client_id AND p.coach_id = v_coach_id`);
		if (keyList) {
			statements.push(`      AND NOT EXISTS (`);
			statements.push(`        SELECT 1 FROM public.ledger_entries e`);
			statements.push(`        WHERE e.package_id = p.id`);
			statements.push(`          AND e.kind = 'session_credit'`);
			statements.push(`          AND e.idempotency_key IN (${keyList})`);
			statements.push(`      )`);
		}
		statements.push(`  ) OR EXISTS (`);
		statements.push(`    SELECT 1 FROM public.ledger_entries e`);
		statements.push(`    WHERE e.client_id = v_client_id AND e.coach_id = v_coach_id`);
		if (keyList) {
			statements.push(`      AND e.idempotency_key NOT IN (${keyList})`);
		}
		statements.push(`  ) THEN`);
		statements.push(
			`    RAISE EXCEPTION 'client % already has packages or ledger entries that were not created by this importer', v_client_name;`
		);
		statements.push(`  END IF;`);
	}

	if (plan.sessions.length > 0) {
		const importedDates = plan.sessions
			.map((session) => `${sqlLiteral(session.date)}::date`)
			.join(', ');
		const importedIds = plan.sessions
			.map(
				(session) => `${sqlLiteral(uuidV5(`session:${email}:${clientName}:${session.date}`))}::uuid`
			)
			.join(', ');
		statements.push(``);
		statements.push(`  IF EXISTS (`);
		statements.push(`    SELECT 1`);
		statements.push(`    FROM public.sessions s`);
		statements.push(`    JOIN public.session_participants p ON p.session_id = s.id`);
		statements.push(`    WHERE p.client_id = v_client_id`);
		statements.push(`      AND s.coach_id = v_coach_id`);
		statements.push(`      AND s.performed_on IN (${importedDates})`);
		statements.push(`      AND s.id NOT IN (${importedIds})`);
		statements.push(`  ) OR EXISTS (`);
		statements.push(`    SELECT 1`);
		statements.push(`    FROM public.set_logs l`);
		statements.push(`    WHERE l.client_id = v_client_id`);
		statements.push(`      AND l.coach_id = v_coach_id`);
		statements.push(`      AND l.performed_on IN (${importedDates})`);
		statements.push(
			`      AND (l.import_source IS NULL OR l.import_source NOT LIKE 'training-log:%')`
		);
		statements.push(`  ) THEN`);
		statements.push(
			`    RAISE EXCEPTION 'client % already has sessions on imported dates that were not created by this importer', v_client_name;`
		);
		statements.push(`  END IF;`);
	}

	for (const session of plan.sessions) {
		const sessionKey = uuidV5(`session:${email}:${clientName}:${session.date}`);
		const participantKey = uuidV5(`participant:${email}:${clientName}:${session.date}`);
		const notes = session.sets
			.map((set) => set.blockSession)
			.filter(Boolean)
			.filter((value, index, all) => all.indexOf(value) === index)
			.join(', ');
		statements.push(``);
		statements.push(`  v_session_id := ${sqlLiteral(sessionKey)}::uuid;`);
		statements.push(`  INSERT INTO public.sessions (`);
		statements.push(
			`    id, coach_id, performed_on, session_type, status, plan_state, created_by_kind, duration_minutes, notes`
		);
		statements.push(`  ) VALUES (`);
		statements.push(
			`    v_session_id, v_coach_id, ${sqlLiteral(session.date)}::date, 'one_to_one', 'finished', 'confirmed', 'coach', 60, ${sqlLiteral(notes.slice(0, 2000))}`
		);
		statements.push(`  ) ON CONFLICT (id) DO NOTHING;`);
		statements.push(`  v_participant_id := ${sqlLiteral(participantKey)}::uuid;`);
		statements.push(
			`  INSERT INTO public.session_participants (id, coach_id, session_id, client_id)`
		);
		statements.push(`  VALUES (v_participant_id, v_coach_id, v_session_id, v_client_id)`);
		statements.push(`  ON CONFLICT (id) DO NOTHING;`);

		const slots = groupSlots(session.sets);
		slots.forEach((slot, index) => {
			const slotKey = uuidV5(`slot:${email}:${clientName}:${session.date}:${slot.mappedNameEn}`);
			statements.push(`  SELECT id INTO v_movement_id FROM public.default_movements`);
			statements.push(`  WHERE name_en = ${sqlLiteral(slot.mappedNameEn)};`);
			statements.push(`  IF v_movement_id IS NULL THEN`);
			statements.push(`    SELECT id INTO v_movement_id FROM public.movements`);
			statements.push(
				`    WHERE coach_id = v_coach_id AND name_en = ${sqlLiteral(slot.mappedNameEn)};`
			);
			statements.push(`  END IF;`);
			statements.push(`  IF v_movement_id IS NULL THEN`);
			statements.push(
				`    RAISE EXCEPTION 'movement % is not in the default library or coach catalog', ${sqlLiteral(slot.mappedNameEn)};`
			);
			statements.push(`  END IF;`);
			statements.push(`  v_slot_id := ${sqlLiteral(slotKey)}::uuid;`);
			statements.push(`  INSERT INTO public.session_slots (`);
			statements.push(`    id, coach_id, session_id, position, pattern, movement_id, set_count`);
			statements.push(`  ) VALUES (`);
			statements.push(
				`    v_slot_id, v_coach_id, v_session_id, ${index + 1}, ${sqlLiteral(slot.pattern)}, v_movement_id, ${Math.min(20, Math.max(1, slot.sets.length))}`
			);
			statements.push(`  ) ON CONFLICT (id) DO NOTHING;`);

			for (const set of slot.sets) {
				const setKey = uuidV5(`set:${email}:${clientName}:${set.line}`);
				statements.push(`  INSERT INTO public.set_logs (`);
				statements.push(
					`    id, coach_id, client_id, session_id, slot_id, movement_id, performed_on, set_number,`
				);
				statements.push(
					`    load_type, load_kg, band_label, reps, rpe, notes, author_profile_id, import_source`
				);
				statements.push(`  ) VALUES (`);
				statements.push(
					`    ${sqlLiteral(setKey)}::uuid, v_coach_id, v_client_id, v_session_id, v_slot_id, v_movement_id, ${sqlLiteral(set.date)}::date, ${set.setNumber},`
				);
				statements.push(
					`    ${sqlLiteral(set.loadType)}, ${sqlNumber(set.loadKg)}, ${sqlNullable(set.bandLabel)}, ${sqlNumber(set.reps)}, ${sqlNumber(set.rpe)}, ${sqlLiteral(set.notes)}, v_coach_profile, ${sqlLiteral(`training-log:Log:${set.line}`)}`
				);
				statements.push(`  ) ON CONFLICT (id) DO NOTHING;`);
			}
		});
	}

	if (plan.options.billing === 'billed') {
		for (const payment of plan.payments) {
			const creditKey = uuidV5(`payment:${email}:${clientName}:${payment.line}:credit`);
			const payKey = uuidV5(`payment:${email}:${clientName}:${payment.line}:pay`);
			const giftKey = uuidV5(`payment:${email}:${clientName}:${payment.line}:gift`);
			const note = paymentNote(payment);
			if (payment.complimentary) {
				statements.push(``);
				statements.push(
					`  v_result := public.record_complimentary(v_client_id, ${payment.sessions}, ${sqlLiteral(giftKey)}::uuid, NULL, ${sqlLiteral(note)});`
				);
			} else {
				const rateMinor =
					plan.options.rate !== null
						? minor(plan.options.rate)
						: payment.sessions > 0
							? Math.round(minor(payment.amountMajor) / payment.sessions)
							: null;
				statements.push(``);
				statements.push(`  v_result := public.create_package(`);
				statements.push(`    v_client_id,`);
				statements.push(`    ${payment.sessions},`);
				statements.push(`    ${sqlLiteral(plan.options.paymentTiming)},`);
				statements.push(`    ${sqlLiteral(creditKey)}::uuid,`);
				statements.push(`    ${minor(payment.amountMajor)},`);
				statements.push(`    ${rateMinor === null ? 'NULL' : String(rateMinor)},`);
				statements.push(`    ${sqlLiteral(currency)}`);
				statements.push(`  );`);
				statements.push(`  v_package_id := (v_result ->> 'package_id')::uuid;`);
				statements.push(`  IF v_package_id IS NULL THEN`);
				statements.push(
					`    RAISE EXCEPTION 'create_package did not return a package for payment line ${payment.line}';`
				);
				statements.push(`  END IF;`);
				if (payment.amountMajor > 0) {
					statements.push(`  v_result := public.record_payment(`);
					statements.push(`    v_client_id,`);
					statements.push(`    v_package_id,`);
					statements.push(`    ${sqlLiteral(payKey)}::uuid,`);
					statements.push(`    ${sqlLiteral(payment.paidOn)}::date,`);
					statements.push(`    ${minor(payment.amountMajor)},`);
					statements.push(`    ${payment.sessions},`);
					statements.push(`    ${sqlNullable(payment.method || null)},`);
					statements.push(`    ${sqlLiteral(note)}`);
					statements.push(`  );`);
				}
			}
		}

		for (const session of plan.sessions) {
			const sessionKey = uuidV5(`session:${email}:${clientName}:${session.date}`);
			const consumeKey = uuidV5(`consume:${email}:${clientName}:${session.date}`);
			statements.push(``);
			statements.push(
				`  v_result := public.consume_package_session(v_client_id, ${sqlLiteral(sessionKey)}::uuid, ${sqlLiteral(consumeKey)}::uuid, 'attended', NULL);`
			);
		}
	}

	statements.push(`END`);
	statements.push(`$import$;`);
	statements.push(``);
	return statements.join('\n');
}

type ParsedLogRow = {
	line: number;
	date: string;
	blockSession: string;
	movementLabel: string;
	plannedKgRaw: string;
	plannedRepsRaw: string;
	kgRaw: string;
	repsRaw: string;
	rpeRaw: string;
	notes: string;
	setRaw: string;
	status: string;
	override?: LogOverride;
};

type ParsedLoad = {
	kind: LoadType | 'missing';
	loadKg: number | null;
	bandLabel: string | null;
};

function safeParse(text: string, label: string, errors: string[]) {
	try {
		return parseCsv(text);
	} catch (error) {
		errors.push(`${label} CSV parse error: ${error instanceof Error ? error.message : 'invalid'}`);
		return null;
	}
}

function detectLogColumns(headers: string[]) {
	const date = headerFind(headers, ['date']);
	const movement = headerFind(headers, ['movement', 'exercise']);
	if (date < 0 || movement < 0) return null;
	return {
		block: headerFind(headers, ['block_session', 'block']),
		date,
		movement,
		set: headerFind(headers, ['set', 'set_number']),
		plannedKg: headerFind(headers, ['planned_kg']),
		plannedReps: headerFind(headers, ['planned_reps']),
		kg: headerFind(headers, ['kg', 'load', 'load_kg']),
		reps: headerFind(headers, ['reps']),
		rpe: headerFind(headers, ['rpe']),
		notes: headerFind(headers, ['notes', 'note']),
		status: headerFind(headers, ['status'])
	};
}

function detectPaymentColumns(headers: string[]) {
	const date = headerFind(headers, ['date_paid', 'date', 'paid_on']);
	if (date < 0) return null;
	return {
		date,
		amount: headerFind(headers, ['amount_twd', 'amount', 'amount_paid']),
		sessions: headerFind(headers, ['sessions_purchased', 'sessions', 'session_count']),
		block: headerFind(headers, ['block_no', 'block', 'block_number']),
		method: headerFind(headers, ['method']),
		note: headerFind(headers, ['note', 'notes'])
	};
}

function headerFind(headers: string[], aliases: string[]): number {
	const normalized = headers.map(normalizeHeader);
	for (const alias of aliases) {
		const needle = normalizeHeader(alias);
		const exact = normalized.indexOf(needle);
		if (exact >= 0) return exact;
	}
	for (const alias of aliases) {
		const needle = normalizeHeader(alias);
		const partial = normalized.findIndex(
			(header) => header === needle || header.startsWith(`${needle}_`) || header.includes(needle)
		);
		if (partial >= 0) return partial;
	}
	return -1;
}

function normalizeHeader(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9\u4e00-\u9fff]+/g, '_')
		.replace(/^_|_$/g, '');
}

function cell(row: string[], index: number): string {
	if (index < 0) return '';
	return row[index] ?? '';
}

function rowBlank(row: string[]): boolean {
	return row.every((value) => value.trim() === '');
}

function parseDate(value: string): string | null {
	const raw = value.trim();
	if (!raw) return null;
	const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
	if (iso) return ymd(iso[1], iso[2], iso[3]);
	const slash = raw.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
	if (slash) return ymd(slash[1], slash[2], slash[3]);
	const mdy = raw.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
	if (mdy) return ymd(mdy[3], mdy[1], mdy[2]);
	return null;
}

function ymd(year: string, month: string, day: string): string | null {
	const y = Number(year);
	const m = Number(month);
	const d = Number(day);
	if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
	return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function inRange(date: string, from: string | null, to: string | null): boolean {
	if (from && date < from) return false;
	if (to && date > to) return false;
	return true;
}

function parseNumber(value: string): number | null {
	const raw = value.trim().replace(/,/g, '');
	if (!raw || NO_RESULT.test(raw)) return null;
	if (!/^-?\d+(\.\d+)?$/.test(raw)) return null;
	return Number(raw);
}

function fieldPresent(value: string): boolean {
	const raw = value.trim();
	return Boolean(raw) && !NO_RESULT.test(raw);
}

function noteStartsWithNoData(notes: string): boolean {
	return /^no data\b/i.test(notes.trim());
}

function hasPlannedValues(row: ParsedLogRow): boolean {
	return fieldPresent(row.plannedKgRaw) || fieldPresent(row.plannedRepsRaw);
}

function hasActualResult(row: ParsedLogRow): boolean {
	if (noteStartsWithNoData(row.notes)) return false;
	if (row.override?.bodyweight) return true;
	if (fieldPresent(row.kgRaw) || fieldPresent(row.repsRaw) || fieldPresent(row.rpeRaw)) return true;
	if (hasPlannedValues(row)) return false;
	return Boolean(row.notes.trim());
}

function skipReason(row: ParsedLogRow): string {
	if (noteStartsWithNoData(row.notes)) return 'no_data';
	if (hasPlannedValues(row)) return 'planned';
	const status = row.status.trim().toLowerCase();
	if (status === 'planned' || /^planned$/i.test(row.kgRaw) || /^planned$/i.test(row.repsRaw)) {
		return 'planned';
	}
	return 'no_data';
}

function parseLoad(
	kgRaw: string,
	notes: string,
	movementLoad: LoadType,
	override?: LogOverride
): ParsedLoad {
	if (override?.load_type === 'BW' || override?.bodyweight) {
		return { kind: 'BW', loadKg: 0, bandLabel: null };
	}
	if (override?.load_type === 'band' || override?.band_label) {
		return { kind: 'band', loadKg: null, bandLabel: override.band_label ?? kgRaw.trim() ?? 'band' };
	}
	const raw = kgRaw.trim();
	if (!raw || NO_RESULT.test(raw)) {
		if (notesIndicateBodyweight(notes)) return { kind: 'BW', loadKg: 0, bandLabel: null };
		if (notesIndicateBand(notes)) {
			return { kind: 'band', loadKg: null, bandLabel: bandFromNotes(notes) ?? 'band' };
		}
		return { kind: 'missing', loadKg: null, bandLabel: null };
	}
	if (/^(bw|bodyweight|body weight)$/i.test(raw) || raw === '自體' || raw === '徒手') {
		return { kind: 'BW', loadKg: 0, bandLabel: null };
	}
	if (isBandLabel(raw) || movementLoad === 'band') {
		return { kind: 'band', loadKg: null, bandLabel: bandColour(raw) };
	}
	const numeric = parseNumber(raw);
	if (numeric === null) return { kind: 'missing', loadKg: null, bandLabel: null };
	if (numeric === 0) return { kind: 'BW', loadKg: 0, bandLabel: null };
	return { kind: 'kg', loadKg: numeric, bandLabel: null };
}

function firstLoadedSet(rows: ParsedLogRow[], movementLoad: LoadType): ParsedLoad | null {
	const ordered = [...rows].sort(
		(a, b) => parseSetNumberLoose(a.setRaw) - parseSetNumberLoose(b.setRaw)
	);
	for (const row of ordered) {
		const load = parseLoad(row.kgRaw, row.notes, movementLoad, row.override);
		if (load.kind !== 'missing') return load;
	}
	return null;
}

function parseSetNumber(
	setRaw: string,
	existing: PlannedSet[],
	date: string,
	movement: string
): number {
	const parsed = parseNumber(setRaw);
	if (parsed !== null && parsed >= 1) return parsed;
	return existing.filter((set) => set.date === date && set.mappedNameEn === movement).length + 1;
}

function parseSetNumberLoose(setRaw: string): number {
	return parseNumber(setRaw) ?? 999;
}

function notesIndicateBodyweight(notes: string): boolean {
	return /\b(bw|bodyweight|body weight)\b/i.test(notes) || /自體|徒手/.test(notes);
}

function notesIndicateBand(notes: string): boolean {
	return (
		/\bband\b/i.test(notes) ||
		/彈力帶/.test(notes) ||
		bandCodeAtStart(notes) !== null ||
		/^(yellow|orange|red|green|blue|black)\b/i.test(notes.trim())
	);
}

function bandCodeAtStart(notes: string): 'Y' | 'O' | null {
	const match = notes.trim().match(/^([YO])(?:$|[^A-Za-z])/);
	if (match?.[1] === 'Y' || match?.[1] === 'O') return match[1];
	return null;
}

function bandFromNotes(notes: string): string | null {
	const code = bandCodeAtStart(notes);
	if (code) return bandColour(code);
	const match = notes.match(/\b(yellow|orange|red|green|blue|black)\b/i);
	return match ? bandColour(match[1]) : null;
}

function bandColour(value: string): string {
	const raw = value.trim();
	if (/^y$/i.test(raw) || /^yellow$/i.test(raw)) return 'Yellow';
	if (/^o$/i.test(raw) || /^orange$/i.test(raw)) return 'Orange';
	if (/^r$/i.test(raw) || /^red$/i.test(raw)) return 'Red';
	if (/^g$/i.test(raw) || /^green$/i.test(raw)) return 'Green';
	if (/^b$/i.test(raw) || /^blue$/i.test(raw)) return 'Blue';
	if (/^black$/i.test(raw)) return 'Black';
	return raw;
}

function isBandLabel(value: string): boolean {
	return BAND_LABELS.has(value.trim().toLowerCase());
}

function extraSetsInNotes(notes: string): boolean {
	return /\b\d+\s*\+\s*\d+\b/.test(notes) || /another\s+\d+/i.test(notes);
}

function describeLoad(load: ParsedLoad): string {
	if (load.kind === 'BW') return 'BW';
	if (load.kind === 'band') return load.bandLabel ?? 'band';
	if (load.kind === 'kg') return `${load.loadKg} kg`;
	return 'missing';
}

export function matchMovement(
	label: string,
	library: MovementLibraryEntry[],
	extraAliases: Record<string, string> = {}
): MovementLibraryEntry | null {
	const parsed = parseMovementLabel(label);
	const keys = [parsed.id, parsed.english, parsed.chinese, parsed.full, label]
		.map((value) => value.trim())
		.filter(Boolean);

	for (const key of keys) {
		const aliasTarget = extraAliases[normalizeKey(key)] ?? BUILTIN_ALIASES[normalizeKey(key)];
		if (aliasTarget) {
			const found = library.find(
				(entry) => normalizeKey(entry.name_en) === normalizeKey(aliasTarget)
			);
			if (found) return found;
		}
	}

	for (const key of keys) {
		const needle = normalizeKey(key);
		const found = library.find((entry) => {
			if (normalizeKey(entry.movement_id) === needle) return true;
			if (normalizeKey(entry.name_en) === needle) return true;
			if (entry.name_zh && normalizeKey(entry.name_zh) === needle) return true;
			return entry.aliases.some((alias) => normalizeKey(alias) === needle);
		});
		if (found) return found;
	}

	const haystack = normalizeKey(parsed.full.replace(/\[[^\]]+\]\s*$/, ''));
	const ranked = [...library].sort((a, b) => b.name_en.length - a.name_en.length);
	for (const entry of ranked) {
		const names = [entry.name_en, entry.name_zh, entry.movement_id, ...entry.aliases]
			.map(normalizeKey)
			.filter(Boolean)
			.sort((a, b) => b.length - a.length);
		if (names.some((name) => haystack === name || haystack.startsWith(`${name} `))) {
			return entry;
		}
	}
	return null;
}

export function parseMovementLabel(label: string): {
	full: string;
	english: string;
	chinese: string;
	id: string;
} {
	const full = label.trim();
	const idMatch = full.match(/\[([^\]]+)\]\s*$/);
	const id = idMatch?.[1]?.trim() ?? '';
	const withoutId = idMatch ? full.slice(0, idMatch.index).trim() : full;
	const cjk = withoutId.search(/[\u4e00-\u9fff]/);
	if (cjk > 0) {
		return {
			full,
			english: withoutId.slice(0, cjk).trim(),
			chinese: withoutId.slice(cjk).trim(),
			id
		};
	}
	return { full, english: withoutId, chinese: '', id };
}

function normalizeKey(value: string): string {
	return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeAliasMap(map: Record<string, string> | undefined): Record<string, string> {
	const result: Record<string, string> = {};
	if (!map) return result;
	for (const [from, to] of Object.entries(map)) {
		result[normalizeKey(from)] = to;
	}
	return result;
}

function groupSessions(sets: PlannedSet[]): PlannedSession[] {
	const byDate = new Map<string, PlannedSet[]>();
	for (const set of sets) {
		const list = byDate.get(set.date) ?? [];
		list.push(set);
		byDate.set(set.date, list);
	}
	return [...byDate.entries()]
		.sort(([a], [b]) => (a < b ? -1 : 1))
		.map(([date, sessionSets]) => ({ date, sets: sessionSets }));
}

function groupSlots(sets: PlannedSet[]) {
	const slots: { mappedNameEn: string; pattern: MovementPattern; sets: PlannedSet[] }[] = [];
	for (const set of sets) {
		const existing = slots.find((slot) => slot.mappedNameEn === set.mappedNameEn);
		if (existing) existing.sets.push(set);
		else slots.push({ mappedNameEn: set.mappedNameEn, pattern: set.pattern, sets: [set] });
	}
	return slots;
}

function parsePaymentsSummary(headers: string[], rows: string[][]): PaymentsSummary {
	const summary = emptySummary();
	const scan = (label: string, value: string) => {
		const key = normalizeHeader(label);
		const numeric = parseNumber(value);
		if (numeric === null) return;
		if (/(^|_)rate($|_)|單價|每堂/.test(key) || /rate|單價|每堂/.test(label))
			summary.rate = numeric;
		if (/remain|left|balance|剩餘/.test(key) || /remain|剩餘/.test(label))
			summary.remaining = numeric;
		if (/grant|purchas|bought|購買|堂數/.test(key)) summary.sessionsGranted = numeric;
		if (/consum|used|attend|完成|上課|done/.test(key) || /done/.test(label))
			summary.sessionsConsumed = numeric;
		if (/amount|total|金額|收入/.test(key) && !/rate/.test(key)) summary.amountTotal = numeric;
	};

	headers.forEach((header, index) => {
		if (index < 6) return;
		for (const row of rows) scan(header, cell(row, index));
		scan(header, headers[index + 1] ?? '');
	});

	for (const row of rows) {
		for (let i = 0; i < row.length - 1; i += 1) {
			scan(row[i] ?? '', row[i + 1] ?? '');
		}
	}
	return summary;
}

function emptySummary(): PaymentsSummary {
	return {
		rate: null,
		sessionsGranted: null,
		sessionsConsumed: null,
		remaining: null,
		amountTotal: null
	};
}

function inferredNote(note: string): boolean {
	return /infer|assum|not recorded|backfill|推定|假設/i.test(note);
}

function paymentNote(payment: PlannedPayment): string {
	const flags: string[] = [];
	if (payment.sessionsInferred) flags.push(`sessions inferred as ${payment.sessions}`);
	if (payment.amountInferred) flags.push(`amount inferred as ${payment.amountMajor}`);
	const prefix = flags.length > 0 ? `[import] ${flags.join('; ')}` : '';
	return [prefix, payment.note].filter(Boolean).join(' ').slice(0, 500);
}

function stringifyOverride(override: string | number | null | undefined, fallback: string): string {
	if (override === undefined) return fallback;
	if (override === null) return '';
	return String(override);
}

function indexOverrides<T extends { line: number }>(rows: T[] | undefined): Map<number, T> {
	const map = new Map<number, T>();
	for (const row of rows ?? []) map.set(row.line, row);
	return map;
}

function normalizeClientName(value: string): string {
	return value.trim().replace(/\s+/g, ' ');
}

function sqlLiteral(value: string): string {
	return `'${value.replace(/'/g, "''")}'`;
}

function sqlNullable(value: string | null): string {
	return value === null || value === '' ? 'NULL' : sqlLiteral(value);
}

function sqlNumber(value: number | null): string {
	return value === null ? 'NULL' : String(value);
}

function importerLedgerKeys(plan: ImportPlan, email: string, clientName: string): string[] {
	const keys: string[] = [];
	if (plan.options.billing === 'billed') {
		for (const payment of plan.payments) {
			keys.push(uuidV5(`payment:${email}:${clientName}:${payment.line}:credit`));
			keys.push(uuidV5(`payment:${email}:${clientName}:${payment.line}:pay`));
			keys.push(uuidV5(`payment:${email}:${clientName}:${payment.line}:gift`));
		}
		for (const session of plan.sessions) {
			keys.push(uuidV5(`consume:${email}:${clientName}:${session.date}`));
		}
	}
	return keys;
}
