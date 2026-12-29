export type CsvTable = {
	headers: string[];
	rows: string[][];
};

function stripBom(text: string): string {
	return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function parseCsv(text: string): CsvTable {
	const input = stripBom(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let inQuotes = false;

	for (let i = 0; i < input.length; i += 1) {
		const char = input[i];
		if (inQuotes) {
			if (char === '"') {
				if (input[i + 1] === '"') {
					field += '"';
					i += 1;
				} else {
					inQuotes = false;
				}
			} else {
				field += char;
			}
			continue;
		}

		if (char === '"') {
			inQuotes = true;
			continue;
		}
		if (char === ',') {
			row.push(field);
			field = '';
			continue;
		}
		if (char === '\n') {
			row.push(field);
			if (row.some((value) => value.trim() !== '')) {
				rows.push(row);
			}
			row = [];
			field = '';
			continue;
		}
		field += char;
	}

	if (inQuotes) {
		throw new Error('unterminated_quote');
	}

	row.push(field);
	if (row.some((value) => value.trim() !== '')) {
		rows.push(row);
	}

	if (rows.length === 0) {
		return { headers: [], rows: [] };
	}

	const headers = rows[0].map((header) => header.trim());
	return { headers, rows: rows.slice(1) };
}

export function headerIndex(headers: string[], aliases: string[]): number {
	const normalized = headers.map((header) => header.trim().toLowerCase().replace(/\s+/g, '_'));
	for (const alias of aliases) {
		const index = normalized.indexOf(alias);
		if (index >= 0) return index;
	}
	return -1;
}
