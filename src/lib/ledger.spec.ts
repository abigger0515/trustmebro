import { describe, expect, it } from 'vitest';
import {
	allocatePackageId,
	amountFromRate,
	amountOwedMinor,
	canReverse,
	clientNeedsAttention,
	collectedInMonthMinor,
	compareClientsByDue,
	currencyExponent,
	defaultPaymentAmountMinor,
	formatBadge,
	formatMoney,
	majorToMinor,
	moneyReceivedMinor,
	nextBlockDefaults,
	remainingSessions,
	shouldConsumeSession,
	summarizeClientLedger,
	type LedgerEntryRecord,
	type PackageRecord
} from './ledger';

const coach = 'coach';
const client = 'client';

function pkg(
	partial: Partial<PackageRecord> & Pick<PackageRecord, 'id' | 'block_number'>
): PackageRecord {
	return {
		coach_id: coach,
		client_id: client,
		capacity: 8,
		agreed_price_minor: 8000,
		per_session_rate_minor: 1000,
		currency: 'TWD',
		payment_timing: 'prepaid',
		created_at: '2026-12-01T00:00:00Z',
		...partial
	};
}

function entry(
	partial: Partial<LedgerEntryRecord> & Pick<LedgerEntryRecord, 'id' | 'kind'>
): LedgerEntryRecord {
	return {
		coach_id: coach,
		client_id: client,
		package_id: 'pkg-1',
		session_delta: 0,
		amount_minor: 0,
		currency: 'TWD',
		session_id: null,
		attendance_event_id: null,
		reversed_entry_id: null,
		reason: null,
		paid_on: null,
		method: null,
		note: '',
		actor_profile_id: 'actor',
		idempotency_key: partial.id,
		created_at: '2026-12-01T00:00:00Z',
		...partial
	};
}

describe('ledger money helpers', () => {
	it('treats TWD as a zero-decimal currency and USD as cents', () => {
		expect(currencyExponent('TWD')).toBe(0);
		expect(currencyExponent('usd')).toBe(2);
		expect(majorToMinor(1600, 'TWD')).toBe(1600);
		expect(majorToMinor(16.5, 'USD')).toBe(1650);
		expect(formatMoney(8000, 'TWD', 'en')).toBe('8,000 TWD');
		expect(formatMoney(8000, 'twd', 'zh-TW')).toBe('8,000 TWD');
	});

	it('defaults a blank payment amount to sessions times the block rate', () => {
		expect(amountFromRate(8, 1000, null)).toBe(8000);
		expect(amountFromRate(8, 1000, 7500)).toBe(7500);
		expect(amountFromRate(8, null, null)).toBeNull();
	});
});

describe('derived balances', () => {
	const block = pkg({ id: 'pkg-1', block_number: 3 });
	const credit = entry({ id: 'c1', kind: 'session_credit', session_delta: 8 });
	const paid = entry({
		id: 'p1',
		kind: 'payment',
		amount_minor: 8000,
		paid_on: '2026-12-01'
	});

	it('derives remaining sessions from credits minus consumption', () => {
		const consumed = Array.from({ length: 2 }, (_, index) =>
			entry({ id: `u${index}`, kind: 'session_consumed', session_delta: -1 })
		);
		expect(remainingSessions([credit, paid, ...consumed])).toBe(6);
		const summary = summarizeClientLedger('billed', [block], [credit, paid, ...consumed]);
		expect(summary.remaining).toBe(6);
		expect(summary.current?.used).toBe(2);
		expect(summary.badge).toBe('Block 3 · 2/8 · Paid');
	});

	it('shows the Product Owner prepaid badge after six of eight sessions', () => {
		const consumed = Array.from({ length: 6 }, (_, index) =>
			entry({ id: `u${index}`, kind: 'session_consumed', session_delta: -1 })
		);
		const summary = summarizeClientLedger('billed', [block], [credit, paid, ...consumed]);
		expect(formatBadge(summary)).toBe('Block 3 · 6/8 · Paid');
		expect(summary.reminder).toBeNull();
		expect(summary.remaining).toBe(2);
	});

	it('reminds to renew a prepaid block at 1 remaining', () => {
		const consumed = Array.from({ length: 7 }, (_, index) =>
			entry({ id: `u${index}`, kind: 'session_consumed', session_delta: -1 })
		);
		const summary = summarizeClientLedger('billed', [block], [credit, paid, ...consumed]);
		expect(summary.remaining).toBe(1);
		expect(summary.reminder).toBe('renew');
		expect(clientNeedsAttention(summary)).toBe(true);
	});

	it('shows postpaid used-up blocks as payment due and reminds to collect', () => {
		const postpaid = pkg({
			id: 'pkg-2',
			block_number: 2,
			capacity: 4,
			agreed_price_minor: 4000,
			payment_timing: 'postpaid'
		});
		const postCredit = entry({
			id: 'c2',
			kind: 'session_credit',
			package_id: 'pkg-2',
			session_delta: 4
		});
		const consumed = Array.from({ length: 4 }, (_, index) =>
			entry({
				id: `p2u${index}`,
				kind: 'session_consumed',
				package_id: 'pkg-2',
				session_delta: -1
			})
		);
		const summary = summarizeClientLedger('billed', [postpaid], [postCredit, ...consumed]);
		expect(summary.badge).toBe('Block 2 · 4/4 · Payment due');
		expect(summary.reminder).toBe('collect');
		expect(summary.owes).toBe(true);
		expect(summary.money_received_minor).toBe(0);
	});

	it('lets complimentary credits increase sessions without increasing money received', () => {
		const gift = entry({ id: 'g1', kind: 'complimentary', session_delta: 2 });
		const summary = summarizeClientLedger('billed', [block], [credit, gift]);
		expect(summary.remaining).toBe(10);
		expect(summary.credited).toBe(10);
		expect(moneyReceivedMinor([credit, gift])).toBe(0);
		expect(summary.payment).toBe('unpaid');
	});

	it('shows unpaid balance when sessions are taken before payment', () => {
		const consumed = [entry({ id: 'u1', kind: 'session_consumed', session_delta: -1 })];
		const summary = summarizeClientLedger('billed', [block], [credit, ...consumed]);
		expect(summary.payment).toBe('unpaid');
		expect(summary.owes).toBe(true);
		expect(summary.current?.due_minor).toBe(8000);
	});

	it('records a negative remaining balance when sessions are taken with no block left', () => {
		const consumed = Array.from({ length: 9 }, (_, index) =>
			entry({
				id: `u${index}`,
				kind: 'session_consumed',
				session_delta: -1,
				package_id: index < 8 ? 'pkg-1' : null
			})
		);
		const summary = summarizeClientLedger('billed', [block], [credit, paid, ...consumed]);
		expect(summary.remaining).toBe(-1);
		expect(summary.needs_block).toBe(true);
		expect(summary.reminder).toBe('new_block');
	});

	it('applies a reversing payment so paid status is derived again from the ledger', () => {
		const reversal = entry({
			id: 'r1',
			kind: 'reversal',
			amount_minor: -8000,
			reversed_entry_id: 'p1',
			reason: 'Wrong amount'
		});
		const summary = summarizeClientLedger('billed', [block], [credit, paid, reversal]);
		expect(summary.money_received_minor).toBe(0);
		expect(summary.payment).toBe('unpaid');
		expect(canReverse(paid, [credit, paid, reversal])).toBe(false);
		expect(canReverse(credit, [credit, paid, reversal])).toBe(true);
	});

	it('does not count a reversed consumption as a used session', () => {
		const consumed = entry({ id: 'u1', kind: 'session_consumed', session_delta: -1 });
		const reversal = entry({
			id: 'r1',
			kind: 'reversal',
			session_delta: 1,
			reversed_entry_id: 'u1',
			reason: 'No-show'
		});
		const summary = summarizeClientLedger('billed', [block], [credit, paid, consumed, reversal]);
		expect(summary.remaining).toBe(8);
		expect(summary.current?.used).toBe(0);
	});

	it('allocates consumption to the oldest package with remaining sessions', () => {
		const first = pkg({ id: 'pkg-a', block_number: 1, capacity: 4, agreed_price_minor: 4000 });
		const second = pkg({ id: 'pkg-b', block_number: 2, capacity: 4, agreed_price_minor: 4000 });
		const entries = [
			entry({ id: 'c-a', kind: 'session_credit', package_id: 'pkg-a', session_delta: 4 }),
			entry({ id: 'c-b', kind: 'session_credit', package_id: 'pkg-b', session_delta: 4 }),
			...Array.from({ length: 4 }, (_, index) =>
				entry({
					id: `a${index}`,
					kind: 'session_consumed',
					package_id: 'pkg-a',
					session_delta: -1
				})
			)
		];
		expect(allocatePackageId([first, second], entries)).toBe('pkg-b');
	});

	it('defaults the next payment to the unpaid remainder of the block', () => {
		const partial = entry({
			id: 'p-part',
			kind: 'payment',
			amount_minor: 3000,
			paid_on: '2026-12-02'
		});
		expect(defaultPaymentAmountMinor(block, [credit, partial])).toBe(5000);
		const summary = summarizeClientLedger('billed', [block], [credit, partial]);
		expect(summary.payment).toBe('partial');
	});
});

describe('non-billed clients and skip rules', () => {
	it('excludes non-billed clients from badges, who-owes, and reminders', () => {
		const summary = summarizeClientLedger('non_billed', [], []);
		expect(summary.badge).toBe('Non-billed');
		expect(summary.owes).toBe(false);
		expect(summary.reminder).toBeNull();
		expect(clientNeedsAttention(summary)).toBe(false);
	});

	it('does not consume homework, cancellations, no-shows, absences, or non-billed sessions', () => {
		expect(
			shouldConsumeSession({
				billing: 'billed',
				session_type: 'homework',
				attendance: 'attended'
			})
		).toEqual({ consume: false, reason: 'homework' });
		expect(
			shouldConsumeSession({
				billing: 'billed',
				session_type: 'one_to_one',
				attendance: 'cancelled'
			})
		).toEqual({ consume: false, reason: 'cancelled' });
		expect(
			shouldConsumeSession({
				billing: 'billed',
				session_type: 'group',
				attendance: 'no_show'
			})
		).toEqual({ consume: false, reason: 'no_show' });
		expect(
			shouldConsumeSession({
				billing: 'billed',
				session_type: 'group',
				attendance: 'absent'
			})
		).toEqual({ consume: false, reason: 'absent' });
		expect(
			shouldConsumeSession({
				billing: 'non_billed',
				session_type: 'one_to_one',
				attendance: 'attended'
			})
		).toEqual({ consume: false, reason: 'non_billed' });
		expect(
			shouldConsumeSession({
				billing: 'billed',
				session_type: 'one_to_one',
				attendance: 'attended'
			})
		).toEqual({ consume: true, reason: null });
	});
});

describe('new block defaults', () => {
	it('prefills size, timing, and price from the previous block', () => {
		const previous = pkg({
			id: 'pkg-1',
			block_number: 1,
			capacity: 4,
			payment_timing: 'postpaid',
			agreed_price_minor: 3600,
			per_session_rate_minor: 900
		});
		expect(nextBlockDefaults([previous])).toEqual({
			capacity: 4,
			payment_timing: 'postpaid',
			agreed_price_minor: 3600,
			per_session_rate_minor: 900
		});
	});

	it('uses an 8-session prepaid default when the client has no previous block', () => {
		expect(nextBlockDefaults([])).toEqual({
			capacity: 8,
			payment_timing: 'prepaid',
			agreed_price_minor: null,
			per_session_rate_minor: null
		});
	});
});

describe('who-owes totals', () => {
	it('sums unpaid block remainders and ignores non-billed clients', () => {
		const postpaid = pkg({
			id: 'pkg-2',
			block_number: 2,
			capacity: 4,
			agreed_price_minor: 4000,
			payment_timing: 'postpaid'
		});
		const credit = entry({
			id: 'c2',
			kind: 'session_credit',
			package_id: 'pkg-2',
			session_delta: 4
		});
		const summary = summarizeClientLedger('billed', [postpaid], [credit]);
		expect(amountOwedMinor(summary)).toBe(4000);
		expect(amountOwedMinor(summarizeClientLedger('non_billed', [postpaid], [credit]))).toBe(0);
	});

	it('counts payments and payment reversals in the coach month', () => {
		const paid = entry({
			id: 'p1',
			kind: 'payment',
			amount_minor: 8000,
			paid_on: '2027-01-01'
		});
		const old = entry({
			id: 'p0',
			kind: 'payment',
			amount_minor: 4000,
			paid_on: '2026-12-15'
		});
		const reversal = entry({
			id: 'r1',
			kind: 'reversal',
			amount_minor: -8000,
			reversed_entry_id: 'p1',
			reason: 'Wrong amount',
			created_at: '2027-01-02T00:00:00Z'
		});
		expect(collectedInMonthMinor([paid, old], '2027-01', 'Asia/Taipei')).toBe(8000);
		expect(collectedInMonthMinor([paid, reversal], '2027-01', 'Asia/Taipei')).toBe(0);
	});

	it('sorts clients with an amount due ahead of the rest', () => {
		const rows = [
			{ name: 'Athlete #1', owed: 0, attention: false },
			{ name: 'Athlete #3', owed: 0, attention: true },
			{ name: 'Athlete #2', owed: 4000, attention: true }
		];
		expect([...rows].sort(compareClientsByDue).map((row) => row.name)).toEqual([
			'Athlete #2',
			'Athlete #3',
			'Athlete #1'
		]);
	});
});
