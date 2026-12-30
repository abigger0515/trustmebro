import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createMcpHandler, McpServer } from 'npm:@modelcontextprotocol/server@^2.0.0';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@^4.3.6';
import { mintCoachJwt, readBearer, sha256Hex } from './auth.ts';
import {
	createDraftSession,
	getClient,
	getClientHistory,
	getSession,
	listClients,
	searchMovements,
	updateDraftSession
} from './tools.ts';

const uuid = z
	.string()
	.regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/);

const corsHeaders = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers':
		'authorization, content-type, accept, mcp-session-id, mcp-protocol-version',
	'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
};

function unauthorized() {
	return new Response(JSON.stringify({ error: 'Unauthorized' }), {
		status: 401,
		headers: { ...corsHeaders, 'Content-Type': 'application/json' }
	});
}

function jsonError(status: number, message: string) {
	return new Response(JSON.stringify({ error: message }), {
		status,
		headers: { ...corsHeaders, 'Content-Type': 'application/json' }
	});
}

async function authenticate(request: Request) {
	const token = readBearer(request);
	if (!token) return null;

	const supabaseUrl = Deno.env.get('SUPABASE_URL');
	const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
	const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
	const jwtSecret = Deno.env.get('MCP_JWT_SECRET') ?? Deno.env.get('SUPABASE_JWT_SECRET') ??
		Deno.env.get('JWT_SECRET');
	if (!supabaseUrl || !serviceKey || !anonKey || !jwtSecret) {
		throw new Error('MCP server is missing Supabase configuration');
	}

	const admin = createClient(supabaseUrl, serviceKey, {
		auth: { persistSession: false, autoRefreshToken: false }
	});
	const tokenHash = await sha256Hex(token);
	const { data, error } = await admin.rpc('consume_mcp_access_token', { p_token_hash: tokenHash });
	if (error) throw error;
	const row = Array.isArray(data) ? data[0] : data;
	if (!row?.profile_id || !row?.token_id) return null;

	const jwt = await mintCoachJwt({
		profileId: row.profile_id,
		tokenId: row.token_id,
		secret: jwtSecret
	});
	return createClient(supabaseUrl, anonKey, {
		auth: { persistSession: false, autoRefreshToken: false },
		global: { headers: { Authorization: `Bearer ${jwt}` } }
	});
}

function toolServer(supabase: ReturnType<typeof createClient>) {
	const server = new McpServer({ name: 'trustmebro', version: '0.1.0' });

	server.registerTool(
		'list_clients',
		{
			description: 'List the signed-in coach’s clients.',
			inputSchema: z.object({ include_archived: z.boolean().optional() }),
			annotations: { readOnlyHint: true }
		},
		async ({ include_archived }) => listClients(supabase, include_archived ?? false)
	);

	server.registerTool(
		'get_client',
		{
			description:
				'Get one client profile plus contraindications and default substitute movements.',
			inputSchema: z.object({ client_id: uuid }),
			annotations: { readOnlyHint: true }
		},
		async ({ client_id }) => getClient(supabase, client_id)
	);

	server.registerTool(
		'get_client_history',
		{
			description: 'Get recent sessions and set logs for a client, optionally limited by date range.',
			inputSchema: z.object({
				client_id: uuid,
				from_date: z.string().optional(),
				to_date: z.string().optional()
			}),
			annotations: { readOnlyHint: true }
		},
		async ({ client_id, from_date, to_date }) =>
			getClientHistory(supabase, client_id, from_date, to_date)
	);

	server.registerTool(
		'search_movements',
		{
			description: 'Search the movement library by English name, Traditional Chinese name, or alias.',
			inputSchema: z.object({
				query: z.string(),
				include_inactive: z.boolean().optional()
			}),
			annotations: { readOnlyHint: true }
		},
		async ({ query, include_inactive }) => searchMovements(supabase, query, include_inactive ?? false)
	);

	server.registerTool(
		'get_session',
		{
			description: 'Get one session plan, including slots, substitutions, and planned sets.',
			inputSchema: z.object({ session_id: uuid }),
			annotations: { readOnlyHint: true }
		},
		async ({ session_id }) => getSession(supabase, session_id)
	);

	server.registerTool(
		'create_draft_session',
		{
			description:
				'Create a draft session for one or more clients. Applies contraindication substitutes or warnings. The coach must confirm the draft in the app.',
			inputSchema: z.object({
				client_ids: z.array(uuid).min(1),
				performed_on: z.string(),
				session_type: z.enum(['one_to_one', 'group', 'homework']).optional(),
				duration_minutes: z.number().int().min(15).max(240).optional(),
				notes: z.string().optional(),
				slots: z
					.array(
						z.object({
							pattern: z.string(),
							movement_id: uuid.nullable().optional(),
							set_count: z.number().int().min(1).max(20).optional(),
							participants: z
								.array(
									z.object({
										client_id: uuid,
										movement_id: uuid.nullable().optional(),
										contraindication_decision: z.enum(['none', 'substituted', 'kept']).optional(),
										sets: z
											.array(
												z.object({
													set_number: z.number().int().optional(),
													load_kg: z.number().nullable().optional(),
													band_label: z.string().nullable().optional(),
													duration_seconds: z.number().int().nullable().optional(),
													reps: z.number().int().nullable().optional()
												})
											)
											.optional()
									})
								)
								.optional()
						})
					)
					.optional()
			})
		},
		async (input) => createDraftSession(supabase, input)
	);

	server.registerTool(
		'update_draft_session',
		{
			description:
				'Update a draft session. Confirmed sessions are rejected. Agents cannot confirm, finish, or delete.',
			inputSchema: z.object({
				session_id: uuid,
				performed_on: z.string().optional(),
				session_type: z.enum(['one_to_one', 'group', 'homework']).optional(),
				duration_minutes: z.number().int().min(15).max(240).optional(),
				notes: z.string().optional(),
				client_ids: z.array(uuid).min(1).optional(),
				slots: z
					.array(
						z.object({
							pattern: z.string(),
							movement_id: uuid.nullable().optional(),
							set_count: z.number().int().min(1).max(20).optional(),
							participants: z
								.array(
									z.object({
										client_id: uuid,
										movement_id: uuid.nullable().optional(),
										contraindication_decision: z.enum(['none', 'substituted', 'kept']).optional(),
										sets: z
											.array(
												z.object({
													set_number: z.number().int().optional(),
													load_kg: z.number().nullable().optional(),
													band_label: z.string().nullable().optional(),
													duration_seconds: z.number().int().nullable().optional(),
													reps: z.number().int().nullable().optional()
												})
											)
											.optional()
									})
								)
								.optional()
						})
					)
					.optional()
			})
		},
		async (input) => updateDraftSession(supabase, input)
	);

	return server;
}

Deno.serve(async (request) => {
	if (request.method === 'OPTIONS') {
		return new Response('ok', { headers: corsHeaders });
	}

	try {
		const supabase = await authenticate(request);
		if (!supabase) return unauthorized();
		const handler = createMcpHandler(() => toolServer(supabase));
		const response = await handler.fetch(request);
		const headers = new Headers(response.headers);
		for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
		return new Response(response.body, { status: response.status, headers });
	} catch (error) {
		const message = error instanceof Error ? error.message : 'MCP request failed';
		return jsonError(500, message);
	}
});
