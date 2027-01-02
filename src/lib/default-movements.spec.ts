import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadTypeFromEquipment, parsePattern } from './movements';

function parseCsv(text: string): Record<string, string>[] {
	const lines = text.trim().split(/\r?\n/);
	const headers = lines[0]?.split(',') ?? [];
	return lines.slice(1).map((line) => {
		const cells: string[] = [];
		let current = '';
		let quoted = false;
		for (let i = 0; i < line.length; i += 1) {
			const char = line[i];
			if (char === '"') {
				quoted = !quoted;
				continue;
			}
			if (char === ',' && !quoted) {
				cells.push(current);
				current = '';
				continue;
			}
			current += char;
		}
		cells.push(current);
		return Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? '']));
	});
}

describe('default movement library v1', () => {
	const rows = parseCsv(readFileSync('tests/fixtures/default-movements-v1.csv', 'utf8'));
	const seed = readFileSync(
		'supabase/migrations/20270102010100_seed_default_movements.sql',
		'utf8'
	);

	it('contains exactly 171 unique bilingual rows', () => {
		expect(rows).toHaveLength(171);
		expect(new Set(rows.map((row) => row.name_en)).size).toBe(171);
		expect(rows.every((row) => row.name_zh_tw.trim().length > 0)).toBe(true);
		expect(rows.every((row) => parsePattern(row.pattern) === row.pattern)).toBe(true);
	});

	it('derives BW and band load types from equipment', () => {
		const pushup = rows.find((row) => row.name_en === 'Push-up');
		const band = rows.find((row) => row.name_en === 'Band Row');
		const squat = rows.find((row) => row.name_en === 'Barbell Back Squat');
		expect(loadTypeFromEquipment(pushup?.equipment ?? '')).toBe('BW');
		expect(loadTypeFromEquipment(band?.equipment ?? '')).toBe('band');
		expect(loadTypeFromEquipment(squat?.equipment ?? '')).toBe('kg');
	});

	it('seeds every CSV row, including alias search keys', () => {
		for (const row of rows) {
			expect(seed).toContain(`'${row.name_en.replaceAll("'", "''")}'`);
			expect(seed).toContain(`'${row.name_zh_tw}'`);
		}
		expect(seed).toContain("'低槓'");
		expect(seed).toContain("'Hex Bar Deadlift'");
		expect(seed.match(/def_/g)?.length).toBe(171);
	});
});
