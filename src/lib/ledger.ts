export type BillingStatus = 'billed' | 'non_billed';
export type PaymentTiming = 'prepaid' | 'postpaid';
export type LedgerKind =
	'session_credit' | 'session_consumed' | 'payment' | 'complimentary' | 'reversal';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid' | 'due' | 'none';
export type LedgerReminder = 'renew' | 'collect' | 'new_block' | null;

export type PackageRecord = {
	id: string;
	coach_id: string;
	client_id: string;
	block_number: number;
	capacity: number;
	agreed_price_minor: number;
	per_session_rate_minor: number | null;
	currency: string;
	payment_timing: PaymentTiming;
	created_at: string;
};

export type LedgerEntryRecord = {
	id: string;
	coach_id: string;
	client_id: string;
	package_id: string | null;
	kind: LedgerKind;
	session_delta: number;
	amount_minor: number;
	currency: string;
	session_id: string | null;
	attendance_event_id: string | null;
	reversed_entry_id: string | null;
	reason: string | null;
	paid_on: string | null;
	method: string | null;
	note: string;
	actor_profile_id: string;
	idempotency_key: string;
	created_at: string;
};

export type PackageBalance = {
	package: PackageRecord;
	voided: boolean;
	credited: number;
	used: number;
	remaining: number;
	paid_minor: number;
	due_minor: number;
	payment: PaymentStatus;
};

export type ClientLedgerSummary = {
	billing: BillingStatus;
	remaining: number;
	used: number;
	credited: number;
	money_received_minor: number;
	current: PackageBalance | null;
	packages: PackageBalance[];
	payment: PaymentStatus;
	reminder: LedgerReminder;
	owes: boolean;
	needs_block: boolean;
	badge: string;
};

const ZERO_DECIMAL = new Set(['TWD', 'JPY', 'KRW', 'VND']);

export function currencyExponent(currency: string): number {
	return ZERO_DECIMAL.has(currency.trim().toUpperCase()) ? 0 : 2;
}

export function majorToMinor(amount: number, currency: string): number {
	const factor = 10 ** currencyExponent(currency);
	return Math.round(amount * factor);
}

export function minorToMajor(amountMinor: number, currency: string): number {
	const factor = 10 ** currencyExponent(currency);
	return amountMinor / factor;
}

export function formatMoney(amountMinor: number, currency: string, locale: string): string {
	const digits = currencyExponent(currency);
	return new Intl.NumberFormat(locale === 'zh-TW' ? 'zh-TW' : 'en', {
		style: 'currency',
		currency,
		currencyDisplay: 'code',
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	}).format(minorToMajor(amountMinor, currency));
}

export function defaultBlockSize(): number {
	return 8;
}

export function parseMoneyInput(value: string): number | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	const amount = Number(trimmed);
	if (!Number.isFinite(amount) || amount < 0) return null;
	return amount;
}

export function defaultPaymentAmountMinor(
	pkg: PackageRecord,
	entries: LedgerEntryRecord[]
): number {
	const paid = packagePaidMinor(pkg.id, entries);
	return Math.max(0, pkg.agreed_price_minor - paid);
}

export function amountFromRate(
	sessions: number,
	rateMinor: number | null,
	explicitMinor: number | null
): number | null {
	if (explicitMinor !== null) return explicitMinor;
	if (rateMinor === null || sessions < 1) return null;
	return sessions * rateMinor;
}

export function reversedIds(entries: LedgerEntryRecord[]): Set<string> {
	return new Set(
		entries
			.filter((entry) => entry.kind === 'reversal' && entry.reversed_entry_id)
			.map((entry) => entry.reversed_entry_id as string)
	);
}

export function isReversed(entry: LedgerEntryRecord, reversed: Set<string>): boolean {
	return reversed.has(entry.id);
}

function packageEntries(packageId: string, entries: LedgerEntryRecord[]): LedgerEntryRecord[] {
	return entries.filter((entry) => entry.package_id === packageId);
}

export function packagePaidMinor(packageId: string, entries: LedgerEntryRecord[]): number {
	return packageEntries(packageId, entries).reduce((sum, entry) => sum + entry.amount_minor, 0);
}

export function remainingSessions(entries: LedgerEntryRecord[]): number {
	return entries.reduce((sum, entry) => sum + entry.session_delta, 0);
}

export function moneyReceivedMinor(entries: LedgerEntryRecord[]): number {
	return entries.reduce((sum, entry) => sum + entry.amount_minor, 0);
}

function activeEntries(entries: LedgerEntryRecord[]): LedgerEntryRecord[] {
	const reversed = reversedIds(entries);
	return entries.filter((entry) => entry.kind !== 'reversal' && !reversed.has(entry.id));
}

export function creditedSessions(entries: LedgerEntryRecord[]): number {
	return activeEntries(entries).reduce((sum, entry) => {
		if (entry.kind === 'session_credit' || entry.kind === 'complimentary') {
			return sum + entry.session_delta;
		}
		return sum;
	}, 0);
}

export function usedSessions(entries: LedgerEntryRecord[]): number {
	return activeEntries(entries).filter((entry) => entry.kind === 'session_consumed').length;
}

function paymentStatusFor(pkg: PackageRecord, paidMinor: number, used: number): PaymentStatus {
	if (pkg.agreed_price_minor <= 0) return 'paid';
	if (paidMinor >= pkg.agreed_price_minor) return 'paid';
	if (paidMinor > 0) return 'partial';
	if (used >= pkg.capacity) return 'due';
	return 'unpaid';
}

export function summarizePackage(pkg: PackageRecord, entries: LedgerEntryRecord[]): PackageBalance {
	const rows = packageEntries(pkg.id, entries);
	const reversed = reversedIds(entries);
	const credit = rows.find((entry) => entry.kind === 'session_credit');
	const voided = Boolean(credit && reversed.has(credit.id));
	const credited = creditedSessions(rows);
	const used = usedSessions(rows);
	const remaining = rows.reduce((sum, entry) => sum + entry.session_delta, 0);
	const paid_minor = packagePaidMinor(pkg.id, entries);
	const due_minor = Math.max(0, pkg.agreed_price_minor - paid_minor);
	return {
		package: pkg,
		voided,
		credited,
		used,
		remaining,
		paid_minor,
		due_minor,
		payment: voided ? 'none' : paymentStatusFor(pkg, paid_minor, used)
	};
}

export function currentPackage(balances: PackageBalance[]): PackageBalance | null {
	const live = balances.filter((item) => !item.voided);
	if (live.length === 0) return null;
	const open = [...live].reverse().find((item) => item.remaining > 0);
	return open ?? live[live.length - 1] ?? null;
}

export function reminderFor(
	billing: BillingStatus,
	current: PackageBalance | null,
	remaining: number
): LedgerReminder {
	if (billing === 'non_billed') return null;
	if (!current) return remaining <= 0 ? 'new_block' : null;
	if (current.package.payment_timing === 'prepaid' && remaining === 1) return 'renew';
	if (
		current.package.payment_timing === 'postpaid' &&
		current.used >= current.package.capacity &&
		current.payment !== 'paid'
	) {
		return 'collect';
	}
	if (remaining <= 0) return 'new_block';
	return null;
}

export function formatBadge(summary: {
	billing: BillingStatus;
	current: PackageBalance | null;
	payment: PaymentStatus;
}): string {
	if (summary.billing === 'non_billed') return 'Non-billed';
	if (!summary.current) return 'No block';
	const used = summary.current.used;
	const capacity = summary.current.package.capacity;
	const pay =
		summary.payment === 'paid'
			? 'Paid'
			: summary.payment === 'due'
				? 'Payment due'
				: summary.payment === 'partial'
					? 'Partial'
					: 'Unpaid';
	return `Block ${summary.current.package.block_number} · ${used}/${capacity} · ${pay}`;
}

export function summarizeClientLedger(
	billing: BillingStatus,
	packages: PackageRecord[],
	entries: LedgerEntryRecord[]
): ClientLedgerSummary {
	if (billing === 'non_billed') {
		return {
			billing,
			remaining: 0,
			used: 0,
			credited: 0,
			money_received_minor: 0,
			current: null,
			packages: [],
			payment: 'none',
			reminder: null,
			owes: false,
			needs_block: false,
			badge: 'Non-billed'
		};
	}

	const ordered = [...packages].sort((a, b) => a.block_number - b.block_number);
	const balances = ordered.map((pkg) => summarizePackage(pkg, entries));
	const current = currentPackage(balances);
	const remaining = remainingSessions(entries);
	const payment = current?.payment ?? (remaining < 0 ? 'due' : 'none');
	const reminder = reminderFor(billing, current, remaining);
	const owes =
		payment === 'unpaid' ||
		payment === 'partial' ||
		payment === 'due' ||
		remaining < 0 ||
		(current !== null && current.due_minor > 0);
	const needs_block = remaining <= 0;
	const summary: ClientLedgerSummary = {
		billing,
		remaining,
		used: usedSessions(entries),
		credited: creditedSessions(entries),
		money_received_minor: moneyReceivedMinor(entries),
		current,
		packages: balances,
		payment,
		reminder,
		owes,
		needs_block,
		badge: ''
	};
	summary.badge = formatBadge(summary);
	return summary;
}

export function clientNeedsAttention(summary: ClientLedgerSummary): boolean {
	if (summary.billing === 'non_billed') return false;
	return summary.owes || summary.needs_block || summary.reminder !== null;
}

export function nextBlockDefaults(packages: PackageRecord[]): {
	capacity: number;
	payment_timing: PaymentTiming;
	agreed_price_minor: number | null;
	per_session_rate_minor: number | null;
} {
	const previous = [...packages].sort((a, b) => a.block_number - b.block_number).at(-1);
	if (!previous) {
		return {
			capacity: defaultBlockSize(),
			payment_timing: 'prepaid',
			agreed_price_minor: null,
			per_session_rate_minor: null
		};
	}
	return {
		capacity: previous.capacity,
		payment_timing: previous.payment_timing,
		agreed_price_minor: previous.agreed_price_minor,
		per_session_rate_minor: previous.per_session_rate_minor
	};
}

export function shouldConsumeSession(input: {
	billing: BillingStatus;
	session_type: 'one_to_one' | 'group' | 'homework';
	attendance: 'attended' | 'absent' | 'cancelled' | 'no_show';
}): { consume: boolean; reason: string | null } {
	if (input.billing === 'non_billed') return { consume: false, reason: 'non_billed' };
	if (input.session_type === 'homework') return { consume: false, reason: 'homework' };
	if (input.attendance === 'cancelled') return { consume: false, reason: 'cancelled' };
	if (input.attendance === 'no_show') return { consume: false, reason: 'no_show' };
	if (input.attendance === 'absent') return { consume: false, reason: 'absent' };
	return { consume: true, reason: null };
}

export function allocatePackageId(
	packages: PackageRecord[],
	entries: LedgerEntryRecord[]
): string | null {
	if (remainingSessions(entries) <= 0) return null;
	const ordered = [...packages].sort((a, b) => a.block_number - b.block_number);
	for (const pkg of ordered) {
		const balance = summarizePackage(pkg, entries);
		if (!balance.voided && balance.remaining > 0) return pkg.id;
	}
	return null;
}

export function canReverse(entry: LedgerEntryRecord, entries: LedgerEntryRecord[]): boolean {
	if (entry.kind === 'reversal') return false;
	return !reversedIds(entries).has(entry.id);
}

export function ledgerKindLabel(kind: LedgerKind): string {
	return kind;
}
