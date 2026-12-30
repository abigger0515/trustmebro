<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import {
		createMcpAccessToken,
		listMcpAccessTokens,
		revokeMcpAccessToken,
		updateCoach
	} from '#lib/api.js';
	import { authState } from '#lib/auth.svelte.js';
	import { COMMON_CURRENCIES, isValidCurrency } from '#lib/currency.js';
	import { isValidMcpTokenName, type McpAccessTokenRecord } from '#lib/mcp-tokens.js';

	let displayName = $state(authState.coach?.display_name ?? '');
	let currency = $state(authState.coach?.default_currency ?? 'TWD');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let saved = $state(false);

	let tokens = $state<McpAccessTokenRecord[]>([]);
	let tokenName = $state('');
	let tokenBusy = $state(false);
	let tokenError = $state<string | null>(null);
	let createdToken = $state<string | null>(null);
	let tokensLoading = $state(true);

	async function loadTokens() {
		tokensLoading = true;
		try {
			tokens = await listMcpAccessTokens();
		} catch {
			tokenError = m.error_generic();
		} finally {
			tokensLoading = false;
		}
	}

	$effect(() => {
		void loadTokens();
	});

	async function save(event: Event) {
		event.preventDefault();
		if (!authState.coach) return;
		if (!isValidCurrency(currency)) {
			error = m.currency_invalid();
			return;
		}
		busy = true;
		error = null;
		saved = false;
		try {
			authState.coach = await updateCoach(authState.coach.id, {
				display_name: displayName,
				default_currency: currency
			});
			saved = true;
		} catch {
			error = m.error_generic();
		} finally {
			busy = false;
		}
	}

	async function createToken(event: Event) {
		event.preventDefault();
		if (!isValidMcpTokenName(tokenName)) {
			tokenError = m.mcp_token_name_invalid();
			return;
		}
		tokenBusy = true;
		tokenError = null;
		createdToken = null;
		try {
			const created = await createMcpAccessToken(tokenName);
			createdToken = created.token;
			tokenName = '';
			await loadTokens();
		} catch {
			tokenError = m.error_generic();
		} finally {
			tokenBusy = false;
		}
	}

	async function revokeToken(id: string) {
		tokenBusy = true;
		tokenError = null;
		try {
			await revokeMcpAccessToken(id);
			await loadTokens();
		} catch {
			tokenError = m.error_generic();
		} finally {
			tokenBusy = false;
		}
	}

	function formatWhen(value: string | null): string {
		if (!value) return m.mcp_token_never();
		return value.slice(0, 16).replace('T', ' ');
	}
</script>

<svelte:head>
	<title>{m.settings_title()} · {m.app_name()}</title>
</svelte:head>

<main class="page">
	<div class="settings-grid">
		<section class="card stack">
			<h1>{m.settings_title()}</h1>
			<form class="stack" onsubmit={save}>
				<div class="form-grid">
					<label>
						{m.settings_display_name()}
						<input bind:value={displayName} maxlength="80" />
					</label>
					<label>
						{m.settings_currency()}
						<select bind:value={currency}>
							{#each COMMON_CURRENCIES as code (code)}
								<option value={code}>{code}</option>
							{/each}
						</select>
					</label>
				</div>
				<p class="muted">{m.settings_currency_help()}</p>
				{#if error}<p class="error">{error}</p>{/if}
				{#if saved}<p class="ok">{m.settings_saved()}</p>{/if}
				<button type="submit" disabled={busy}>{m.settings_save()}</button>
			</form>
		</section>

		<section class="card stack">
			<h2>{m.mcp_tokens_title()}</h2>
			<p class="muted">{m.mcp_tokens_help()}</p>
			<form class="stack" onsubmit={createToken}>
				<label>
					{m.mcp_token_name()}
					<input
						bind:value={tokenName}
						maxlength="80"
						placeholder={m.mcp_token_name_placeholder()}
					/>
				</label>
				<button type="submit" disabled={tokenBusy}>{m.mcp_token_create()}</button>
			</form>
			{#if createdToken}
				<p class="ok">{m.mcp_token_created()}</p>
				<code class="token-once">{createdToken}</code>
			{/if}
			{#if tokenError}<p class="error">{tokenError}</p>{/if}
			{#if tokensLoading}
				<p>{m.loading()}</p>
			{:else if tokens.length === 0}
				<p class="muted">{m.mcp_tokens_empty()}</p>
			{:else}
				<ul class="list phone-list">
					{#each tokens as token (token.id)}
						<li class="token-row">
							<div>
								<strong>{token.name}</strong>
								<span class="muted block">{token.token_prefix}…</span>
								<span class="muted block">
									{token.revoked_at ? m.mcp_token_revoked() : m.mcp_token_active()}
									· {m.mcp_token_last_used()}: {formatWhen(token.last_used_at)}
								</span>
							</div>
							{#if !token.revoked_at}
								<button
									type="button"
									class="danger"
									disabled={tokenBusy}
									onclick={() => revokeToken(token.id)}
								>
									{m.mcp_token_revoke()}
								</button>
							{/if}
						</li>
					{/each}
				</ul>
				<div class="table-wrap desktop-table">
					<table>
						<thead>
							<tr>
								<th>{m.mcp_token_name()}</th>
								<th>{m.mcp_token_prefix()}</th>
								<th>{m.mcp_token_status()}</th>
								<th>{m.mcp_token_last_used()}</th>
								<th></th>
							</tr>
						</thead>
						<tbody>
							{#each tokens as token (token.id)}
								<tr>
									<td>{token.name}</td>
									<td>{token.token_prefix}…</td>
									<td>{token.revoked_at ? m.mcp_token_revoked() : m.mcp_token_active()}</td>
									<td>{formatWhen(token.last_used_at)}</td>
									<td>
										{#if !token.revoked_at}
											<button
												type="button"
												class="danger"
												disabled={tokenBusy}
												onclick={() => revokeToken(token.id)}
											>
												{m.mcp_token_revoke()}
											</button>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>
	</div>
</main>
