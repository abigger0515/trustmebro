export type MovementRecord = {
	id: string;
	name_en: string;
	name_zh: string;
	pattern: string;
	aliases: string[] | null;
	tags: string[] | null;
	active: boolean;
	movement_id: string;
	load_type: string;
};

export type ContraindicationRecord = {
	id: string;
	client_id: string;
	movement_id: string | null;
	tag: string | null;
	description: string;
	substitute_movement_id: string | null;
};

export type SetLogRecord = {
	client_id: string;
	movement_id: string;
	performed_on: string;
	created_at: string;
	set_number: number;
	load_kg: number | null;
	band_label: string | null;
	duration_seconds: number | null;
	reps: number | null;
};

export type AgentSetInput = {
	set_number?: number;
	load_kg?: number | null;
	band_label?: string | null;
	duration_seconds?: number | null;
	reps?: number | null;
};

export type AgentParticipantInput = {
	client_id: string;
	movement_id?: string | null;
	contraindication_decision?: 'none' | 'substituted' | 'kept';
	sets?: AgentSetInput[];
};

export type AgentSlotInput = {
	pattern: string;
	movement_id?: string | null;
	set_count?: number;
	participants?: AgentParticipantInput[];
};

const PATTERNS = new Set([
	'lower_push',
	'upper_push',
	'upper_push_horizontal',
	'upper_push_vertical',
	'lower_pull',
	'upper_pull',
	'upper_pull_horizontal',
	'upper_pull_vertical',
	'power',
	'carry',
	'core',
	'core_mcgill',
	'wl'
]);

function normalizeTag(value: string): string {
	return value.trim().replace(/\s+/g, ' ');
}

function matchingRules(rules: ContraindicationRecord[], movement: MovementRecord) {
	return rules.filter((rule) => {
		if (rule.movement_id && rule.movement_id === movement.id) return true;
		if (!rule.tag) return false;
		const tag = normalizeTag(rule.tag).toLowerCase();
		return (movement.tags ?? []).some((item) => normalizeTag(item).toLowerCase() === tag);
	});
}

function resolveRule(rules: ContraindicationRecord[], movement: MovementRecord | null) {
	if (!movement) return null;
	const matches = matchingRules(rules, movement);
	if (matches.length === 0) return null;
	return matches.find((rule) => rule.substitute_movement_id) ?? matches[0];
}

function latestResult(logs: SetLogRecord[], clientId: string, movementId: string) {
	return (
		logs
			.filter((log) => log.client_id === clientId && log.movement_id === movementId)
			.sort((a, b) => {
				if (a.performed_on !== b.performed_on) return a.performed_on < b.performed_on ? 1 : -1;
				if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
				return b.set_number - a.set_number;
			})[0] ?? null
	);
}

function isDeadlift(movement: MovementRecord): boolean {
	const haystack = [movement.name_en, movement.name_zh, ...(movement.aliases ?? []), ...(movement.tags ?? [])]
		.join(' ')
		.toLowerCase();
	return (
		/\bdeadlifts?\b/.test(haystack) ||
		/\brdl\b/.test(haystack) ||
		haystack.includes('硬舉') ||
		haystack.includes('硬拉')
	);
}

function fourthSlot(previousFourth: string | null | undefined): 'upper_pull' | 'power' {
	if (
		previousFourth === 'upper_pull' ||
		previousFourth === 'upper_pull_horizontal' ||
		previousFourth === 'upper_pull_vertical'
	) {
		return 'power';
	}
	if (previousFourth === 'power') return 'upper_pull';
	return 'upper_pull';
}

function emptySets(count: number, result: SetLogRecord | null) {
	return Array.from({ length: count }, (_, index) => ({
		set_number: index + 1,
		load_kg: result?.load_kg ?? null,
		band_label: result?.band_label ?? null,
		duration_seconds: result?.duration_seconds ?? null,
		reps: result?.reps ?? null
	}));
}

function setsFromInput(
	input: AgentSetInput[] | undefined,
	fallback: ReturnType<typeof emptySets>,
	count: number
) {
	if (!input || input.length === 0) return fallback;
	return Array.from({ length: count }, (_, index) => {
		const source = input[index] ?? input[input.length - 1];
		return {
			set_number: index + 1,
			load_kg: source?.load_kg ?? null,
			band_label: source?.band_label?.trim() || null,
			duration_seconds: source?.duration_seconds ?? null,
			reps: source?.reps ?? null
		};
	});
}

export function planAgentSlots(options: {
	clientIds: string[];
	slots?: AgentSlotInput[];
	previousFourth?: string | null;
	movements: MovementRecord[];
	rulesByClient: Record<string, ContraindicationRecord[]>;
	logs: SetLogRecord[];
}) {
	const sourceSlots =
		options.slots && options.slots.length > 0
			? options.slots
			: ['lower_push', 'upper_push', 'lower_pull', fourthSlot(options.previousFourth), 'core'].map(
					(pattern) => ({ pattern, movement_id: null, set_count: 3 })
				);

	const warnings: string[] = [];
	let needsDecision = false;

	const slots = sourceSlots.map((slot, index) => {
		if (!PATTERNS.has(slot.pattern)) throw new Error('invalid_pattern');
		const movement = slot.movement_id
			? (options.movements.find((item) => item.id === slot.movement_id) ?? null)
			: null;
		if (slot.movement_id && !movement) throw new Error('unknown_movement');
		let setCount = slot.set_count ?? 3;
		if (movement && isDeadlift(movement) && setCount === 3) setCount = 1;

		const participants = options.clientIds.map((clientId) => {
			const requested = slot.participants?.find((item) => item.client_id === clientId);
			const rules = options.rulesByClient[clientId] ?? [];
			const participantWarnings: string[] = [];

			if (!movement) {
				return {
					client_id: clientId,
					movement_id: requested?.movement_id ?? null,
					contraindication_decision: 'none' as const,
					sets: setsFromInput(requested?.sets, emptySets(setCount, null), setCount),
					warnings: participantWarnings
				};
			}

			if (requested?.contraindication_decision === 'kept') {
				participantWarnings.push(
					`Kept ${movement.name_en} for client ${clientId} despite a contraindication.`
				);
				return {
					client_id: clientId,
					movement_id: null,
					contraindication_decision: 'kept' as const,
					sets: setsFromInput(
						requested.sets,
						emptySets(setCount, latestResult(options.logs, clientId, movement.id)),
						setCount
					),
					warnings: participantWarnings
				};
			}

			if (requested?.movement_id && requested.movement_id !== movement.id) {
				const override = options.movements.find((item) => item.id === requested.movement_id);
				if (!override) throw new Error('unknown_movement');
				return {
					client_id: clientId,
					movement_id: override.id,
					contraindication_decision: 'substituted' as const,
					sets: setsFromInput(
						requested.sets,
						emptySets(setCount, latestResult(options.logs, clientId, override.id)),
						setCount
					),
					warnings: participantWarnings
				};
			}

			const match = resolveRule(rules, movement);
			if (match?.substitute_movement_id) {
				const substitute = options.movements.find((item) => item.id === match.substitute_movement_id);
				participantWarnings.push(
					`Substituted ${movement.name_en} with ${substitute?.name_en ?? match.substitute_movement_id} for client ${clientId}.`
				);
				return {
					client_id: clientId,
					movement_id: match.substitute_movement_id,
					contraindication_decision: 'substituted' as const,
					sets: setsFromInput(
						requested?.sets,
						emptySets(
							setCount,
							latestResult(options.logs, clientId, match.substitute_movement_id)
						),
						setCount
					),
					warnings: participantWarnings
				};
			}

			if (match) {
				needsDecision = true;
				participantWarnings.push(
					`${movement.name_en} conflicts with a contraindication for client ${clientId} and needs an explicit keep or substitute decision.`
				);
				return {
					client_id: clientId,
					movement_id: null,
					contraindication_decision: 'none' as const,
					sets: setsFromInput(
						requested?.sets,
						emptySets(setCount, latestResult(options.logs, clientId, movement.id)),
						setCount
					),
					warnings: participantWarnings
				};
			}

			return {
				client_id: clientId,
				movement_id: null,
				contraindication_decision: 'none' as const,
				sets: setsFromInput(
					requested?.sets,
					emptySets(setCount, latestResult(options.logs, clientId, movement.id)),
					setCount
				),
				warnings: participantWarnings
			};
		});

		for (const participant of participants) warnings.push(...participant.warnings);
		return {
			position: index + 1,
			pattern: slot.pattern,
			movement_id: movement?.id ?? null,
			set_count: setCount,
			participants
		};
	});

	return { slots, warnings, needs_decision: needsDecision };
}

export function matchesMovementQuery(movement: MovementRecord, query: string): boolean {
	const needle = query.trim().toLowerCase();
	if (!needle) return true;
	return [movement.movement_id, movement.name_en, movement.name_zh, ...(movement.aliases ?? [])]
		.join(' ')
		.toLowerCase()
		.includes(needle);
}
