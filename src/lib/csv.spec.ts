import { describe, expect, it } from 'vitest';
import { headerIndex, parseCsv } from './csv';

describe('parseCsv', () => {
	it('parses quoted commas and escaped quotes', () => {
		const table = parseCsv('name,aliases\n"Squat, back","back squat,""high bar"""\n');
		expect(table.headers).toEqual(['name', 'aliases']);
		expect(table.rows).toEqual([['Squat, back', 'back squat,"high bar"']]);
	});

	it('strips a UTF-8 BOM and skips blank lines', () => {
		const table = parseCsv('\uFEFFmovement_id,name_en\n\nSYN-001,Squat\n');
		expect(table.headers).toEqual(['movement_id', 'name_en']);
		expect(table.rows).toEqual([['SYN-001', 'Squat']]);
	});

	it('finds headers by alias', () => {
		expect(headerIndex(['Movement ID', 'Name_EN'], ['movement_id'])).toBe(0);
		expect(headerIndex(['load'], ['load_type', 'load'])).toBe(0);
	});
});
