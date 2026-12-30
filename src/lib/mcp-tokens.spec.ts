import { describe, expect, it } from 'vitest';
import {
	isMcpAccessToken,
	isValidMcpTokenName,
	normalizeMcpTokenName,
	tokenIsActive
} from './mcp-tokens';

describe('mcp tokens', () => {
	it('accepts a trimmed token name', () => {
		expect(normalizeMcpTokenName('  Cursor  agent ')).toBe('Cursor agent');
		expect(isValidMcpTokenName('Cursor')).toBe(true);
		expect(isValidMcpTokenName('   ')).toBe(false);
	});

	it('recognizes the issued token format', () => {
		expect(isMcpAccessToken(`tmb_${'a'.repeat(64)}`)).toBe(true);
		expect(isMcpAccessToken('not-a-token')).toBe(false);
	});

	it('treats a revoked token as inactive', () => {
		expect(tokenIsActive({ revoked_at: null })).toBe(true);
		expect(tokenIsActive({ revoked_at: '2026-12-30T00:00:00Z' })).toBe(false);
	});
});
