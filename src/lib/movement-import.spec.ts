import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importableDrafts, previewMovementImport } from './movement-import';
import type { MovementRecord } from './movements';

function fixture(name: string): string {
	return readFileSync(`tests/fixtures/${name}`, 'utf8');
}

function existingFromLibrary(): MovementRecord[] {
	const preview = previewMovementImport(fixture('movements-library.csv'), []);
	return preview.rows
		.filter((row) => row.draft)
		.map((row, index) => ({
			id: `00000000-0000-0000-0000-${String(index + 1).padStart(12, '0')}`,
			coach_id: 'aaaaaaaa-0000-0000-0000-000000000001',
			created_at: '2026-12-29T00:00:00Z',
			updated_at: '2026-12-29T00:00:00Z',
			...(row.draft as NonNullable<typeof row.draft>),
			pattern: row.draft!.pattern as MovementRecord['pattern'],
			load_type: row.draft!.load_type as MovementRecord['load_type']
		}));
}

describe('movement CSV import', () => {
	it('imports a synthetic library of 128 or more movements', () => {
		const preview = previewMovementImport(fixture('movements-library.csv'), []);
		expect(preview.fileError).toBeNull();
		expect(preview.counts.invalid).toBe(0);
		expect(preview.counts.create).toBeGreaterThanOrEqual(128);
		expect(preview.rows).toHaveLength(128);
	});

	it('shows invalid rows before saving', () => {
		const preview = previewMovementImport(fixture('movements-invalid.csv'), []);
		expect(preview.counts.invalid).toBeGreaterThan(0);
		expect(preview.rows.some((row) => row.errors.includes('missing_name_en'))).toBe(true);
		expect(preview.rows.some((row) => row.errors.includes('invalid_load_type'))).toBe(true);
		expect(preview.rows.some((row) => row.errors.includes('invalid_pattern'))).toBe(true);
		expect(preview.rows.some((row) => row.errors.includes('duplicate_movement_id'))).toBe(true);
		expect(importableDrafts(preview)).toHaveLength(1);
	});

	it('ignores computed display columns', () => {
		const preview = previewMovementImport(fixture('movements-computed-columns.csv'), []);
		expect(preview.fileError).toBeNull();
		expect(preview.counts.create).toBe(1);
		expect(preview.rows[0]?.draft?.name_en).toBe('Synthetic computed row');
		expect(preview.rows[0]?.draft?.pattern).toBe('carry');
	});

	it('re-imports by movement_id without duplicates and reports changes', () => {
		const existing = existingFromLibrary();
		const same = previewMovementImport(fixture('movements-library.csv'), existing);
		expect(same.counts.create).toBe(0);
		expect(same.counts.update).toBe(0);
		expect(same.counts.skip).toBe(128);

		const changed = previewMovementImport(fixture('movements-reimport.csv'), existing);
		expect(changed.counts.create).toBe(1);
		expect(changed.counts.update).toBe(1);
		expect(changed.counts.skip).toBe(1);
		expect(changed.rows.find((row) => row.draft?.movement_id === 'SYN-001')?.changes).toContain(
			'name_en'
		);
	});

	it('keeps provided movement ids and generates ids for rows without one', () => {
		const preview = previewMovementImport(fixture('movements-missing-id.csv'), []);
		expect(preview.fileError).toBeNull();
		expect(preview.counts.create).toBe(2);
		expect(preview.counts.invalid).toBe(0);
		const generated = preview.rows.find((row) => row.draft?.name_en === 'Generated id squat');
		const kept = preview.rows.find((row) => row.draft?.name_en === 'Kept identifier');
		expect(generated?.draft?.movement_id.startsWith('mov_')).toBe(true);
		expect(generated?.draft?.name_zh).toBe('');
		expect(kept?.draft?.movement_id.startsWith('mov_')).toBe(true);
		expect(kept?.draft?.movement_id).not.toBe(generated?.draft?.movement_id);

		const withId = previewMovementImport(
			'movement_id,name_en,name_zh,pattern,load_type\nSYN-KEEP,Kept identifier,保留編號,carry,kg\n',
			[]
		);
		expect(withId.rows[0]?.draft?.movement_id).toBe('SYN-KEEP');
	});
});
