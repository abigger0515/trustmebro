<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		createMcpAccessToken,
		listMcpAccessTokens,
		restoreMcpAccessToken,
		revokeMcpAccessToken,
		updateCoach
	} from '#lib/api.js';
	import { authState, signOut } from '#lib/auth.svelte.js';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import LocaleSwitch from '#lib/components/LocaleSwitch.svelte';
	import { COMMON_CURRENCIES, isValidCurrency } from '#lib/currency.js';
	import { clearLoggingCache, hasUnsyncedLogging } from '#lib/logging-sync.js';
	import { isValidMcpTokenName, type McpAccessTokenRecord } from '#lib/mcp-tokens.js';
	import {
		LOAD_STEPS,
		readLoadStep,
		readThemePref,
		writeLoadStep,
		type LoadStep,
		type ThemePref
	} from '#lib/prefs.js';
	import { setThemePref } from '#lib/theme.js';
	import { showUndoToast } from '#lib/toast.svelte.js';

	let displayName = $state(authState.coach?.display_name ?? '');
	let currency = $state(authState.coach?.default_currency ?? 'TWD');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let saved = $state(false);
	let theme = $state<ThemePref>(readThemePref());
	let loadStep = $state<LoadStep>(readLoadStep());

	let tokens = $state<McpAccessTokenRecord[]>([]);
	let tokenName = $state('');
	let tokenBusy = $state(false);
	let tokenError = $state<string | null>(null);
	let createdToken = $state<string | null>(null);
	let copied = $state(false);
	let tokensLoading = $state(true);
	let revokeId = $state<string | null>(null);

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
		copied = false;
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

	async function copyToken() {
		if (!createdToken) return;
		await navigator.clipboard.writeText(createdToken);
		copied = true;
	}

	async function revokeToken() {
		if (!revokeId) return;
		const id = revokeId;
		revokeId = null;
		tokenBusy = true;
		tokenError = null;
		try {
			await revokeMcpAccessToken(id);
			await loadTokens();
			showUndoToast({
				message: m.mcp_token_revoked_toast(),
				undoLabel: m.undo(),
				onUndo: async () => {
					await restoreMcpAccessToken(id);
					await loadTokens();
				}
			});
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

	function chooseTheme(next: ThemePref) {
		theme = next;
		setThemePref(next);
	}

	function chooseLoadStep(next: LoadStep) {
		loadStep = next;
		writeLoadStep(next);
	}

	async function logout() {
		const userId = authState.user?.id;
		if (userId && (await hasUnsyncedLogging(userId))) {
			if (!window.confirm(m.sign_out_unsynced())) return;
		}
		if (userId) await clearLoggingCache(userId);
		else await clearLoggingCache();
		await signOut();
		await goto(resolve(localizeHref('/') as Path));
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
			<h2>{m.settings_appearance()}</h2>
			<p class="muted">{m.language()}</p>
			<LocaleSwitch />
			<p class="muted">{m.settings_theme()}</p>
			<div class="segmented">
				<button
					type="button"
					class={{ selected: theme === 'system' }}
					onclick={() => chooseTheme('system')}
				>
					{m.settings_theme_system()}
				</button>
				<button
					type="button"
					class={{ selected: theme === 'light' }}
					onclick={() => chooseTheme('light')}
				>
					{m.settings_theme_light()}
				</button>
				<button
					type="button"
					class={{ selected: theme === 'dark' }}
					onclick={() => chooseTheme('dark')}
				>
					{m.settings_theme_dark()}
				</button>
			</div>
			<p class="muted">{m.settings_load_step()}</p>
			<div class="segmented">
				{#each LOAD_STEPS as step (step)}
					<button
						type="button"
						class={{ selected: loadStep === step }}
						onclick={() => chooseLoadStep(step)}
					>
						{step} kg
					</button>
				{/each}
			</div>
			<button type="button" class="secondary" onclick={logout}>{m.sign_out()}</button>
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
				<button type="button" class="secondary" onclick={copyToken}>
					{copied ? m.mcp_token_copied() : m.mcp_token_copy()}
				</button>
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
									onclick={() => (revokeId = token.id)}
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
												onclick={() => (revokeId = token.id)}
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

<ConfirmDialog
	open={Boolean(revokeId)}
	title={m.mcp_token_revoke()}
	body={m.mcp_token_revoke_confirm()}
	confirmLabel={m.mcp_token_revoke()}
	danger
	onconfirm={revokeToken}
	oncancel={() => (revokeId = null)}
/>
