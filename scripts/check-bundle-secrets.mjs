import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'build';
const FORBIDDEN = [
	/service[_-]?role/i,
	/SUPABASE_SERVICE_ROLE/,
	/sb_secret_[A-Za-z0-9_-]{8,}/,
	/SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET/
];

/**
 * @param {string} dir
 * @returns {string[]}
 */
function walk(dir) {
	/** @type {string[]} */
	const entries = [];
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) {
			entries.push(...walk(path));
		} else {
			entries.push(path);
		}
	}
	return entries;
}

/** @type {string[]} */
const hits = [];
for (const file of walk(ROOT)) {
	if (!/\.(js|css|html|webmanifest|json|txt|map)$/.test(file)) continue;
	const text = readFileSync(file, 'utf8');
	for (const pattern of FORBIDDEN) {
		if (pattern.test(text)) {
			hits.push(`${file} matches ${pattern}`);
		}
	}
}

if (hits.length > 0) {
	console.error('Secret-like values found in the browser bundle:');
	for (const hit of hits) console.error(`- ${hit}`);
	process.exit(1);
}

console.log('No secret keys found in the browser bundle.');
