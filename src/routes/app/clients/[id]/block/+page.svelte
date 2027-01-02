<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import { createPackage, getClient, listPackages } from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { ClientRecord } from '#lib/clients.js';
	import { majorToMinor, minorToMajor, nextBlockDefaults, parseMoneyInput } from '#lib/ledger.js';
	import type { PaymentTiming } from '#lib/ledger.js';

	let client = $state<ClientRecord | null>(null);
	let capacityChoice = $state<'4' | '8' | 'custom'>('8');
	let customCapacity = $state('8');
	let timing = $state<PaymentTiming>('prepaid');
	let price = $state('');
	let rate = $state('');
	let loading = $state(true);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let idempotencyKey = $state(crypto.randomUUID());

	const capacity = $derived(
		capacityChoice === 'custom' ? Number(customCapacity) : Number(capacityChoice)
	);
	const currency = $derived(authState.coach?.default_currency ?? 'TWD');

	async function load() {
		loading = true;
		error = null;
		try {
			const id = page.params.id ?? '';
			client = await getClient(id);
			if (!client) return;
			const packages = await listPackages(client.id);
			const defaults = nextBlockDefaults(packages);
			capacityChoice = defaults.capacity === 4 ? '4' : defaults.capacity === 8 ? '8' : 'custom';
			customCapacity = String(defaults.capacity);
			timing = defaults.payment_timing;
			const currency = authState.coach?.default_currency ?? 'TWD';
			price =
				defaults.agreed_price_minor === null
					? ''
					: String(minorToMajor(defaults.agreed_price_minor, currency));
			rate =
				defaults.per_session_rate_minor === null
					? ''
					: String(minorToMajor(defaults.per_session_rate_minor, currency));
		} catch {
			error = m.error_generic();
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void page.params.id;
		void load();
	});

	function fillPriceFromRate() {
		const parsedRate = parseMoneyInput(rate);
		if (parsedRate === null || !Number.isInteger(capacity) || capacity < 1) return;
		if (!price.trim()) price = String(parsedRate * capacity);
	}

	async function submit(event: Event) {
		event.preventDefault();
		if (!client || client.billing === 'non_billed') return;
		fillPriceFromRate();
		const currency = authState.coach?.default_currency ?? 'TWD';
		const parsedPrice = parseMoneyInput(price);
		const parsedRate = parseMoneyInput(rate);
		if (!Number.isInteger(capacity) || capacity < 1 || capacity > 99) {
			error = m.error_generic();
			return;
		}
		if (parsedPrice === null && parsedRate === null) {
			error = m.ledger_price_required();
			return;
		}
		busy = true;
		error = null;
		try {
			await createPackage({
				client_id: client.id,
				capacity,
				payment_timing: timing,
				idempotency_key: idempotencyKey,
				agreed_price_minor: parsedPrice === null ? null : majorToMinor(parsedPrice, currency),
				per_session_rate_minor: parsedRate === null ? null : majorToMinor(parsedRate, currency),
				currency
			});
			await goto(resolve(localizeHref(`/app/clients/${client.id}`) as Path));
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{m.ledger_block_title()} · {m.app_name()}</title>
</svelte:head>

<section class="card stack">
	<a
		class="back-link icon-btn"
		href={resolve(localizeHref(`/app/clients/${page.params.id}`) as Path)}
		aria-label={m.clients_back()}
		title={m.clients_back()}
	>
		<Icon name="chevron-left" />
	</a>
	<h2>{m.ledger_block_title()}</h2>
	{#if loading}
		<p>{m.loading()}</p>
	{:else if !client}
		<p>{m.client_not_found()}</p>
	{:else if client.billing === 'non_billed'}
		<p class="muted">{m.ledger_non_billed()}</p>
	{:else}
		<form class="stack" onsubmit={submit}>
			<div>
				<p class="meta">{m.ledger_size()}</p>
				<div class="segmented" role="group" aria-label={m.ledger_size()}>
					<button
						type="button"
						class={{ selected: capacityChoice === '4' }}
						onclick={() => (capacityChoice = '4')}
					>
						4
					</button>
					<button
						type="button"
						class={{ selected: capacityChoice === '8' }}
						onclick={() => (capacityChoice = '8')}
					>
						8
					</button>
					<button
						type="button"
						class={{ selected: capacityChoice === 'custom' }}
						onclick={() => (capacityChoice = 'custom')}
					>
						{m.ledger_size_custom()}
					</button>
				</div>
			</div>
			{#if capacityChoice === 'custom'}
				<label>
					{m.ledger_size_custom()}
					<input type="number" min="1" max="99" bind:value={customCapacity} />
				</label>
			{/if}
			<div>
				<div class="segmented" role="group" aria-label={m.ledger_prepaid()}>
					<button
						type="button"
						class={{ selected: timing === 'prepaid' }}
						onclick={() => (timing = 'prepaid')}
					>
						{m.ledger_prepaid()}
					</button>
					<button
						type="button"
						class={{ selected: timing === 'postpaid' }}
						onclick={() => (timing = 'postpaid')}
					>
						{m.ledger_postpaid()}
					</button>
				</div>
			</div>
			<label>
				{m.ledger_amount_currency({ label: m.ledger_rate(), currency })}
				<input inputmode="decimal" bind:value={rate} onblur={fillPriceFromRate} />
			</label>
			<label>
				{m.ledger_amount_currency({ label: m.ledger_price(), currency })}
				<input inputmode="decimal" bind:value={price} />
			</label>
			{#if error}<p class="error">{error}</p>{/if}
			<button type="submit" disabled={busy}>{m.ledger_save()}</button>
		</form>
	{/if}
</section>
