<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { reverseLedgerEntry } from '#lib/api.js';
	import IconButton from '#lib/components/IconButton.svelte';
	import {
		amountOwedMinor,
		canReverse,
		formatMoney,
		type ClientLedgerSummary,
		type LedgerEntryRecord
	} from '#lib/ledger.js';
	import { clientBadgeLabel, ledgerKindLabel, reminderLabel } from '#lib/ledger-labels.js';

	let {
		clientId,
		summary,
		entries,
		currency,
		onchanged
	}: {
		clientId: string;
		summary: ClientLedgerSummary;
		entries: LedgerEntryRecord[];
		currency: string;
		onchanged: () => Promise<void> | void;
	} = $props();

	const locale = $derived(getLocale());
	let reversingId = $state<string | null>(null);
	let reason = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	const history = $derived([...entries].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)));

	async function reverse(entryId: string) {
		if (!reason.trim()) {
			error = m.ledger_reason_required();
			return;
		}
		busy = true;
		error = null;
		try {
			await reverseLedgerEntry({
				entry_id: entryId,
				reason: reason.trim(),
				idempotency_key: crypto.randomUUID()
			});
			reversingId = null;
			reason = '';
			await onchanged();
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<section class="stack ledger-panel">
	<p class="ledger-badge">{clientBadgeLabel(summary)}</p>
	{#if summary.billing !== 'non_billed'}
		<p class="meta">
			{m.ledger_remaining({ count: summary.remaining })}
			{#if summary.reminder}
				· {reminderLabel(summary.reminder)}
			{/if}
			{#if amountOwedMinor(summary) > 0}
				· {formatMoney(amountOwedMinor(summary), currency, locale)}
			{/if}
		</p>
		<div class="row">
			<a class="button" href={resolve(localizeHref(`/app/clients/${clientId}/block`) as Path)}>
				{m.ledger_new_block()}
			</a>
			<a
				class="button secondary icon-text"
				href={resolve(localizeHref(`/app/clients/${clientId}/pay`) as Path)}
				aria-label={m.ledger_pay()}
				title={m.ledger_pay()}
			>
				{m.ledger_pay()}
			</a>
			<a
				class="button secondary"
				href={resolve(localizeHref(`/app/clients/${clientId}/gift`) as Path)}
			>
				{m.ledger_gift()}
			</a>
		</div>
		<h2>{m.ledger_history()}</h2>
		{#if history.length === 0}
			<p class="muted">{m.ledger_empty()}</p>
		{:else}
			<ul class="list">
				{#each history as entry (entry.id)}
					<li class="invalid-row">
						<span>
							<strong>{ledgerKindLabel(entry.kind)}</strong>
							<span class="muted block">
								{entry.paid_on ?? entry.created_at.slice(0, 10)}
								{#if entry.session_delta !== 0}
									· {entry.session_delta > 0 ? '+' : ''}{entry.session_delta}
								{/if}
								{#if entry.amount_minor !== 0}
									· {formatMoney(entry.amount_minor, entry.currency || currency, locale)}
								{/if}
								{#if entry.note}
									· {entry.note}
								{/if}
								{#if entry.reason}
									· {entry.reason}
								{/if}
							</span>
							{#if reversingId === entry.id}
								<form
									class="stack reverse-form"
									onsubmit={(event) => {
										event.preventDefault();
										void reverse(entry.id);
									}}
								>
									<label>
										{m.ledger_reason()}
										<input bind:value={reason} maxlength="500" />
									</label>
									{#if error}<p class="error">{error}</p>{/if}
									<div class="row">
										<button type="submit" disabled={busy}>{m.ledger_reverse()}</button>
										<button
											type="button"
											class="secondary"
											onclick={() => {
												reversingId = null;
												reason = '';
												error = null;
											}}
										>
											{m.dialog_cancel()}
										</button>
									</div>
								</form>
							{/if}
						</span>
						{#if canReverse(entry, entries)}
							<IconButton
								icon="undo-2"
								label={m.ledger_reverse()}
								disabled={busy}
								onclick={() => {
									reversingId = entry.id;
									reason = '';
									error = null;
								}}
							/>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</section>
