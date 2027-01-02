import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	DEFAULT_INPUT_DIR,
	buildImportPlan,
	formatDryRunReport,
	generateImportSql,
	parseDefaultMovementLibrary,
	parseOverridesText,
	type Billing,
	type ClientType,
	type ImportOptions,
	type PaymentTiming
} from '../../src/lib/training-log-import';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

type CliArgs = {
	command: 'dry-run' | 'generate' | 'help';
	log: string;
	payments: string;
	overrides: string | null;
	out: string;
	options: ImportOptions;
};

function usage(): string {
	return `Usage:
  npm run import:training-log -- dry-run [options]
  npm run import:training-log -- generate [options]

Options:
  --log <path>                 Log CSV (default: ${DEFAULT_INPUT_DIR}/Log.csv)
  --payments <path>            Payments CSV (default: ${DEFAULT_INPUT_DIR}/Payments.csv)
  --overrides <path>           Optional JSON or YAML overrides
  --out <path>                 SQL output for generate (default: ${DEFAULT_INPUT_DIR}/out/training-log-import.sql)
  --client-name <name>         Client display name
  --client-type <one-to-one>   Client type (one-to-one only)
  --billing <billed|non-billed>
  --payment-timing <prepaid|postpaid>
  --rate <number>              Per-session rate in major currency units
  --from <YYYY-MM-DD>          Inclusive start date
  --to <YYYY-MM-DD>            Inclusive end date
  --coach-email <email>        Coach auth email
  --currency <ISO>             Currency (default TWD)
  --allow-existing-packages    Allow appending onto packages/ledger rows this importer did not create
`;
}

function parseArgs(argv: string[]): CliArgs {
	const commandRaw = argv[0] ?? 'help';
	const command =
		commandRaw === 'dry-run' || commandRaw === 'generate' || commandRaw === 'help'
			? commandRaw
			: 'help';
	const flags = new Map<string, string>();
	for (let i = 1; i < argv.length; i += 1) {
		const token = argv[i];
		if (!token.startsWith('--')) continue;
		const key = token.slice(2);
		const next = argv[i + 1];
		if (!next || next.startsWith('--')) {
			flags.set(key, 'true');
		} else {
			flags.set(key, next);
			i += 1;
		}
	}

	const clientTypeRaw = (flags.get('client-type') ?? 'one-to-one').replaceAll('_', '-');
	const clientType: ClientType = clientTypeRaw === 'one-to-one' ? 'one_to_one' : 'one_to_one';
	if (clientTypeRaw !== 'one-to-one') {
		throw new Error('only --client-type one-to-one is supported');
	}

	const billingRaw = flags.get('billing') ?? 'billed';
	if (billingRaw !== 'billed' && billingRaw !== 'non-billed' && billingRaw !== 'non_billed') {
		throw new Error('--billing must be billed or non-billed');
	}
	const billing: Billing = billingRaw === 'billed' ? 'billed' : 'non_billed';

	const timingRaw = flags.get('payment-timing') ?? 'prepaid';
	if (timingRaw !== 'prepaid' && timingRaw !== 'postpaid') {
		throw new Error('--payment-timing must be prepaid or postpaid');
	}
	const paymentTiming: PaymentTiming = timingRaw;

	const rateRaw = flags.get('rate');
	const rate = rateRaw === undefined ? null : Number(rateRaw);
	if (rate !== null && (!Number.isFinite(rate) || rate < 0)) {
		throw new Error('--rate must be a non-negative number');
	}

	return {
		command,
		log: flags.get('log') ?? `${DEFAULT_INPUT_DIR}/Log.csv`,
		payments: flags.get('payments') ?? `${DEFAULT_INPUT_DIR}/Payments.csv`,
		overrides: flags.get('overrides') ?? null,
		out: flags.get('out') ?? `${DEFAULT_INPUT_DIR}/out/training-log-import.sql`,
		options: {
			clientName: flags.get('client-name') ?? '',
			clientType,
			billing,
			paymentTiming,
			rate,
			from: flags.get('from') ?? null,
			to: flags.get('to') ?? null,
			coachEmail: flags.get('coach-email') ?? '',
			currency: flags.get('currency') ?? 'TWD',
			allowExistingPackages: flags.get('allow-existing-packages') === 'true'
		}
	};
}

function readRequired(path: string): string {
	return readFileSync(resolve(path), 'utf8');
}

function main() {
	const args = parseArgs(process.argv.slice(2));
	if (args.command === 'help') {
		process.stdout.write(usage());
		return;
	}

	const library = parseDefaultMovementLibrary(
		readFileSync(resolve(ROOT, 'tests/fixtures/default-movements-v1.csv'), 'utf8')
	);
	const overrides = args.overrides
		? parseOverridesText(readRequired(args.overrides), args.overrides)
		: {};
	const plan = buildImportPlan({
		logCsv: readRequired(args.log),
		paymentsCsv: readRequired(args.payments),
		library,
		options: args.options,
		overrides
	});

	if (args.command === 'dry-run') {
		process.stdout.write(`${formatDryRunReport(plan)}\n`);
		if (plan.errors.length > 0) process.exitCode = 1;
		return;
	}

	const sql = generateImportSql(plan);
	const outPath = resolve(args.out);
	mkdirSync(dirname(outPath), { recursive: true });
	writeFileSync(outPath, sql, 'utf8');
	process.stdout.write(`Wrote ${outPath}\n`);
}

try {
	main();
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	process.stderr.write(`${message}\n`);
	process.exitCode = 1;
}
