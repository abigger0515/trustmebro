import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function keysOf(path: string): string[] {
	const parsed = JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>;
	return Object.keys(parsed)
		.filter((key) => key !== '$schema')
		.sort();
}

describe('translation files', () => {
	it('keeps English and Traditional Chinese keys in sync', () => {
		expect(keysOf('messages/zh-tw.json')).toEqual(keysOf('messages/en.json'));
	});
});
