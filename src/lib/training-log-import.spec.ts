import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	buildImportPlan,
	generateImportSql,
	matchMovement,
	parseDefaultMovementLibrary,
	parseOverridesText,
	type ImportOptions
} from './training-log-import';

function fixture(name: string): string {
	return readFileSync(`tests/fixtures/${name}`, 'utf8');
}

const library = parseDefaultMovementLibrary(fixture('default-movements-v1.csv'));

const baseOptions: ImportOptions = {
	clientName: 'Fixture Athlete',
	clientType: 'one_to_one',
	billing: 'billed',
	paymentTiming: 'prepaid',
	rate: 1000,
	from: '2026-01-01',
	to: '2026-12-31',
	coachEmail: 'coach@localhost.test',
	currency: 'TWD',
	allowExistingPackages: false
};

function plan(overridesText?: string, options: Partial<ImportOptions> = {}) {
	return buildImportPlan({
		logCsv: fixture('training-log/Log.csv'),
		paymentsCsv: fixture('training-log/Payments.csv'),
		library,
		options: { ...baseOptions, ...options },
		overrides: overridesText ? parseOverridesText(overridesText, 'overrides.yaml') : {}
	});
}

describe('training log movement mapping', () => {
	it('maps High bar and Low bar squat to Barbell Back Squat', () => {
		expect(matchMovement('High bar squat 高槓 [HB]', library)?.name_en).toBe('Barbell Back Squat');
		expect(matchMovement('Low bar squat 低槓 [LB]', library)?.name_en).toBe('Barbell Back Squat');
		expect(matchMovement('低槓', library)?.name_en).toBe('Barbell Back Squat');
	});

	it('keeps Front, Zercher, and Box squat as separate movements', () => {
		expect(matchMovement('Barbell Front Squat 槓鈴前蹲 [FS]', library)?.name_en).toBe(
			'Barbell Front Squat'
		);
		expect(matchMovement('Zercher Squat', library)?.name_en).toBe('Zercher Squat');
		expect(matchMovement('Box squat', library)?.name_en).toBe('Barbell Box Squat');
	});
});

describe('training log import plan', () => {
	it('skips no data and PLANNED rows and keeps extra-set notes', () => {
		const result = plan(fixture('training-log/overrides.yaml'));
		expect(result.skipped.some((row) => row.reason === 'planned')).toBe(true);
		expect(result.skipped.some((row) => row.reason === 'no_data')).toBe(true);
		expect(result.completedSets.some((set) => set.notes.includes('2+1'))).toBe(true);
		expect(result.completedSets.filter((set) => set.date === '2026-01-07')).toHaveLength(4);
	});

	it('carries missing load forward from the first loaded set that day', () => {
		const result = plan();
		const second = result.completedSets.find((set) => set.line === 4);
		expect(second?.loadType).toBe('kg');
		expect(second?.loadKg).toBe(60);
		expect(result.fixes.some((row) => row.reason === 'missing_load_carry_forward')).toBe(true);
	});

	it('defaults a set with reps, no load, and no note to bodyweight', () => {
		const result = plan();
		const pullup = result.completedSets.find((set) => set.line === 5);
		expect(pullup?.loadType).toBe('BW');
		expect(result.fixes.some((row) => row.reason === 'bodyweight_default')).toBe(true);
	});

	it('maps band labels to band load type', () => {
		const result = plan();
		const band = result.completedSets.find((set) => set.line === 10);
		expect(band?.loadType).toBe('band');
		expect(band?.bandLabel).toBe('Yellow');
	});

	it('reports unmatched movements until an override maps them', () => {
		const unmatched = plan();
		expect(unmatched.unmatchedMovements.map((row) => row.line)).toContain(13);
		const mapped = plan(fixture('training-log/overrides.yaml'));
		expect(mapped.unmatchedMovements).toHaveLength(0);
		expect(mapped.completedSets.find((set) => set.line === 13)?.mappedNameEn).toBe(
			'Barbell Bench Press'
		);
	});

	it('applies YAML and JSON overrides', () => {
		const yaml = parseOverridesText(fixture('training-log/overrides.yaml'), 'overrides.yaml');
		expect(yaml.payments?.[0]?.exclude).toBe(true);
		const jsonPlan = plan(fixture('training-log/overrides.json'));
		expect(jsonPlan.completedSets.find((set) => set.line === 5)?.loadType).toBe('BW');
		const yamlPlan = plan(fixture('training-log/overrides.yaml'));
		expect(yamlPlan.completedSets.find((set) => set.line === 4)?.notes).toBe(
			'carry-forward checked'
		);
	});

	it('defaults blank sessions to 8 and blank amounts to sessions times rate', () => {
		const result = plan();
		const first = result.payments.find((payment) => payment.line === 2);
		expect(first?.sessions).toBe(8);
		expect(first?.sessionsInferred).toBe(true);
		expect(first?.amountMajor).toBe(8000);
		expect(first?.amountInferred).toBe(true);
		const zero = result.payments.find((payment) => payment.line === 4);
		expect(zero?.amountMajor).toBe(0);
		expect(zero?.amountInferred).toBe(false);
		const gift = result.payments.find((payment) => payment.line === 3);
		expect(gift?.complimentary).toBe(true);
		expect(gift?.amountMajor).toBe(0);
	});

	it('counts one session per distinct completed date and derives remaining', () => {
		const result = plan(fixture('training-log/overrides.yaml'));
		expect(result.sessions.map((session) => session.date)).toEqual([
			'2026-01-06',
			'2026-01-07',
			'2026-01-13'
		]);
		expect(result.grantedSessions).toBe(28);
		expect(result.consumedSessions).toBe(3);
		expect(result.derivedRemaining).toBe(25);
	});

	it('filters rows outside the date range', () => {
		const result = plan();
		expect(result.completedSets.some((set) => set.date === '2025-12-20')).toBe(false);
		expect(result.skipped.some((row) => row.reason === 'out_of_range')).toBe(true);
		expect(result.payments.some((payment) => payment.paidOn === '2025-12-01')).toBe(false);
	});

	it('treats notes, RPE, and planned-only rows with the sheet status rule', () => {
		const result = buildImportPlan({
			logCsv: fixture('training-log/Log-status-notes.csv'),
			paymentsCsv: fixture('training-log/Payments-done-summary.csv'),
			library,
			options: { ...baseOptions, from: '2026-02-01', to: '2026-02-28' }
		});
		expect(result.completedSets.find((set) => set.line === 2)?.notes).toBe('BW');
		expect(result.completedSets.find((set) => set.line === 2)?.loadType).toBe('BW');
		expect(result.completedSets.find((set) => set.line === 5)?.rpe).toBe(7);
		expect(result.skipped.find((row) => row.line === 6)?.reason).toBe('planned');
		expect(result.skipped.find((row) => row.line === 7)?.reason).toBe('no_data');
		expect(result.completedSets).toHaveLength(7);
	});

	it('reads Y/O band notes before carry-forward and stores band colours', () => {
		const result = buildImportPlan({
			logCsv: fixture('training-log/Log-status-notes.csv'),
			paymentsCsv: fixture('training-log/Payments-done-summary.csv'),
			library,
			options: { ...baseOptions, from: '2026-02-01', to: '2026-02-28' }
		});
		const orangeNote = result.completedSets.find((set) => set.line === 3);
		expect(orangeNote?.loadType).toBe('band');
		expect(orangeNote?.bandLabel).toBe('Orange');
		const yellowNote = result.completedSets.find((set) => set.line === 4);
		expect(yellowNote?.loadType).toBe('band');
		expect(yellowNote?.bandLabel).toBe('Yellow');
		const laterBand = result.completedSets.find((set) => set.line === 10);
		expect(laterBand?.loadType).toBe('band');
		expect(laterBand?.bandLabel).toBe('Orange');
		expect(
			result.fixes.some((row) => row.line === 10 && row.reason === 'missing_load_carry_forward')
		).toBe(false);
		const ordinary = result.completedSets.find((set) => set.line === 8);
		expect(ordinary?.notes).toBe('Only later');
		expect(ordinary?.loadType).not.toBe('band');
	});

	it('reads a Payments summary labelled sessions done', () => {
		const result = buildImportPlan({
			logCsv: fixture('training-log/Log-status-notes.csv'),
			paymentsCsv: fixture('training-log/Payments-done-summary.csv'),
			library,
			options: { ...baseOptions, from: '2026-02-01', to: '2026-02-28' }
		});
		expect(result.summary.sessionsConsumed).toBe(2);
		expect(result.summary.remaining).toBe(6);
		expect(result.consumedSessions).toBe(2);
	});
});

describe('training log SQL generate', () => {
	it('writes one transaction that fails if the coach is missing', () => {
		const result = plan(fixture('training-log/overrides.yaml'));
		const sql = generateImportSql(result);
		expect(sql.startsWith('-- TrustMeBro training-log import')).toBe(true);
		expect(sql).toContain('DO $import$');
		expect(sql).toContain('$import$;');
		expect(sql).toContain("RAISE EXCEPTION 'coach not found for email %'");
		expect(sql).toContain("set_config('request.jwt.claim.sub'");
		expect(sql).toContain('public.create_package(');
		expect(sql).toContain('public.record_payment(');
		expect(sql).toContain('public.record_complimentary(');
		expect(sql).toContain('public.consume_package_session(');
		expect(sql).toContain('ON CONFLICT (id) DO NOTHING');
		expect(sql).toContain(
			'already has sessions on imported dates that were not created by this importer'
		);
		expect(sql).toContain(
			'already has packages or ledger entries that were not created by this importer'
		);
	});

	it('omits the existing-package abort when allowExistingPackages is set', () => {
		const result = plan(fixture('training-log/overrides.yaml'), { allowExistingPackages: true });
		const sql = generateImportSql(result);
		expect(sql).not.toContain(
			'already has packages or ledger entries that were not created by this importer'
		);
	});

	it('refuses to generate SQL while movements are unmatched', () => {
		expect(() => generateImportSql(plan())).toThrow(/unmatched/);
	});

	it('uses stable ids so a second generate is identical', () => {
		const result = plan(fixture('training-log/overrides.yaml'));
		expect(generateImportSql(result)).toBe(generateImportSql(result));
	});
});
