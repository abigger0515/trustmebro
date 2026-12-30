const encoder = new TextEncoder();

function base64Url(bytes: ArrayBuffer | Uint8Array): string {
	const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
	let binary = '';
	for (const byte of view) binary += String.fromCharCode(byte);
	return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export async function sha256Hex(value: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
	return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function mintCoachJwt(options: {
	profileId: string;
	tokenId: string;
	secret: string;
}): Promise<string> {
	const now = Math.floor(Date.now() / 1000);
	const header = base64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
	const payload = base64Url(
		encoder.encode(
			JSON.stringify({
				aud: 'authenticated',
				role: 'authenticated',
				sub: options.profileId,
				iat: now,
				exp: now + 60,
				trustmebro_mcp: 'true',
				mcp_token_id: options.tokenId
			})
		)
	);
	const key = await crypto.subtle.importKey(
		'raw',
		encoder.encode(options.secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(`${header}.${payload}`));
	return `${header}.${payload}.${base64Url(signature)}`;
}

export function readBearer(request: Request): string | null {
	const header = request.headers.get('authorization') ?? request.headers.get('Authorization');
	if (!header) return null;
	const match = header.match(/^Bearer\s+(.+)$/i);
	return match?.[1]?.trim() || null;
}
