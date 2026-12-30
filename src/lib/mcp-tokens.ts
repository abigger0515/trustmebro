export const MCP_TOKEN_PREFIX = 'tmb_';
export const MCP_TOKEN_NAME_MAX = 80;

export type McpAccessTokenRecord = {
	id: string;
	coach_id: string;
	name: string;
	token_prefix: string;
	created_at: string;
	last_used_at: string | null;
	revoked_at: string | null;
};

export type CreatedMcpAccessToken = {
	id: string;
	name: string;
	token: string;
	token_prefix: string;
	created_at: string;
};

export function normalizeMcpTokenName(value: string): string {
	return value.trim().replace(/\s+/g, ' ');
}

export function isValidMcpTokenName(value: string): boolean {
	const name = normalizeMcpTokenName(value);
	return name.length >= 1 && name.length <= MCP_TOKEN_NAME_MAX;
}

export function isMcpAccessToken(value: string): boolean {
	return /^tmb_[0-9a-f]{64}$/.test(value.trim());
}

export function tokenIsActive(token: Pick<McpAccessTokenRecord, 'revoked_at'>): boolean {
	return token.revoked_at === null;
}
