import { m } from '#lib/paraglide/messages.js';
import type { ClientLedgerSummary, LedgerKind, LedgerReminder, PaymentStatus } from './ledger';

export function paymentStatusLabel(status: PaymentStatus): string {
	if (status === 'paid') return m.ledger_paid();
	if (status === 'partial') return m.ledger_partial();
	if (status === 'due') return m.ledger_due();
	if (status === 'unpaid') return m.ledger_unpaid();
	return '';
}

export function reminderLabel(reminder: LedgerReminder): string {
	if (reminder === 'renew') return m.ledger_renew();
	if (reminder === 'collect') return m.ledger_collect();
	if (reminder === 'new_block') return m.ledger_new_block();
	return '';
}

export function ledgerKindLabel(kind: LedgerKind): string {
	if (kind === 'session_credit') return m.ledger_kind_credit();
	if (kind === 'session_consumed') return m.ledger_kind_used();
	if (kind === 'payment') return m.ledger_kind_payment();
	if (kind === 'complimentary') return m.ledger_kind_gift();
	return m.ledger_kind_reversal();
}

export function clientBadgeLabel(summary: ClientLedgerSummary): string {
	if (summary.billing === 'non_billed') return m.ledger_non_billed();
	if (!summary.current) return m.ledger_no_block();
	return m.ledger_badge({
		block: summary.current.package.block_number,
		used: summary.current.used,
		capacity: summary.current.package.capacity,
		status: paymentStatusLabel(summary.payment)
	});
}
