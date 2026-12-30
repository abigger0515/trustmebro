import {
	applyContraindicationDecision,
	resolveContraindication,
	type ContraindicationRecord
} from './contraindications';
import type { MovementPattern, MovementRecord } from './movements';
import { latestResultForClient, plannedSetsFromResult, type SetLogRecord } from './set-logs';
import {
	DEFAULT_SET_COUNT,
	defaultSlotPatterns,
	isMovementPattern,
	suggestedSetCount,
	type ContraindicationDecision
} from './sessions';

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
	contraindication_decision?: ContraindicationDecision;
	sets?: AgentSetInput[];
};

export type AgentSlotInput = {
	pattern: string;
	movement_id?: string | null;
	set_count?: number;
	participants?: AgentParticipantInput[];
};

export type PlannedAgentSet = {
	set_number: number;
	load_kg: number | null;
	band_label: string | null;
	duration_seconds: number | null;
	reps: number | null;
};

export type PlannedAgentParticipant = {
	client_id: string;
	movement_id: string | null;
	contraindication_decision: ContraindicationDecision;
	sets: PlannedAgentSet[];
	warnings: string[];
};

export type PlannedAgentSlot = {
	position: number;
	pattern: MovementPattern;
	movement_id: string | null;
	set_count: number;
	participants: PlannedAgentParticipant[];
};

export type AgentPlanResult = {
	slots: PlannedAgentSlot[];
	warnings: string[];
	needs_decision: boolean;
};

function asNumber(value: number | null | undefined): number | null {
	return value === null || value === undefined || !Number.isFinite(value) ? null : value;
}

function setsFromInput(
	input: AgentSetInput[] | undefined,
	fallback: PlannedAgentSet[],
	count: number
): PlannedAgentSet[] {
	if (!input || input.length === 0) {
		return fallback.slice(0, count).map((set, index) => ({ ...set, set_number: index + 1 }));
	}
	return Array.from({ length: count }, (_, index) => {
		const source = input[index] ?? input[input.length - 1];
		return {
			set_number: index + 1,
			load_kg: asNumber(source?.load_kg),
			band_label: source?.band_label?.trim() || null,
			duration_seconds: asNumber(source?.duration_seconds),
			reps: asNumber(source?.reps)
		};
	});
}

function plannedFromResult(result: SetLogRecord | null, count: number): PlannedAgentSet[] {
	return plannedSetsFromResult(result, count).map((set) => ({
		set_number: set.set_number,
		load_kg: set.load_kg.trim() ? Number(set.load_kg) : null,
		band_label: set.band_label.trim() || null,
		duration_seconds: set.duration_seconds.trim() ? Number(set.duration_seconds) : null,
		reps: set.reps.trim() ? Number(set.reps) : null
	}));
}

export function planAgentSlots(options: {
	clientIds: string[];
	slots?: AgentSlotInput[];
	previousFourth?: string | null;
	movements: MovementRecord[];
	rulesByClient: Record<string, ContraindicationRecord[]>;
	logs: SetLogRecord[];
}): AgentPlanResult {
	const { clientIds, movements, rulesByClient, logs } = options;
	const sourceSlots: AgentSlotInput[] =
		options.slots && options.slots.length > 0
			? options.slots
			: defaultSlotPatterns(options.previousFourth).map((pattern) => ({
					pattern,
					movement_id: null,
					set_count: DEFAULT_SET_COUNT
				}));

	const warnings: string[] = [];
	let needsDecision = false;

	const slots = sourceSlots.map((slot, index) => {
		if (!isMovementPattern(slot.pattern)) {
			throw new Error('invalid_pattern');
		}
		const movement = slot.movement_id
			? (movements.find((item) => item.id === slot.movement_id) ?? null)
			: null;
		if (slot.movement_id && !movement) {
			throw new Error('unknown_movement');
		}
		const setCount = suggestedSetCount(movement, slot.set_count ?? DEFAULT_SET_COUNT);
		const participants = clientIds.map((clientId) => {
			const requested = slot.participants?.find((item) => item.client_id === clientId);
			return planParticipant({
				clientId,
				slotMovement: movement,
				requested,
				rules: rulesByClient[clientId] ?? [],
				movements,
				logs,
				setCount
			});
		});
		for (const participant of participants) {
			warnings.push(...participant.warnings);
			if (
				participant.warnings.some((warning) =>
					warning.includes('needs an explicit keep or substitute')
				)
			) {
				needsDecision = true;
			}
		}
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

function planParticipant(options: {
	clientId: string;
	slotMovement: MovementRecord | null;
	requested?: AgentParticipantInput;
	rules: ContraindicationRecord[];
	movements: MovementRecord[];
	logs: SetLogRecord[];
	setCount: number;
}): PlannedAgentParticipant {
	const { clientId, slotMovement, requested, rules, logs, setCount } = options;
	const warnings: string[] = [];

	if (!slotMovement) {
		return {
			client_id: clientId,
			movement_id: requested?.movement_id ?? null,
			contraindication_decision: 'none',
			sets: setsFromInput(requested?.sets, plannedFromResult(null, setCount), setCount),
			warnings
		};
	}

	if (requested?.contraindication_decision === 'kept') {
		const result = latestResultForClient(logs, clientId, slotMovement.id);
		warnings.push(
			`Kept ${slotMovement.name_en} for client ${clientId} despite a contraindication.`
		);
		return {
			client_id: clientId,
			movement_id: null,
			contraindication_decision: 'kept',
			sets: setsFromInput(requested.sets, plannedFromResult(result, setCount), setCount),
			warnings
		};
	}

	if (requested?.movement_id && requested.movement_id !== slotMovement.id) {
		const override = options.movements.find((item) => item.id === requested.movement_id);
		if (!override) throw new Error('unknown_movement');
		const result = latestResultForClient(logs, clientId, override.id);
		return {
			client_id: clientId,
			movement_id: override.id,
			contraindication_decision: 'substituted',
			sets: setsFromInput(requested.sets, plannedFromResult(result, setCount), setCount),
			warnings
		};
	}

	const match = resolveContraindication(rules, slotMovement);
	const applied = applyContraindicationDecision(match);
	if (applied.needsDecision) {
		warnings.push(
			`${slotMovement.name_en} conflicts with a contraindication for client ${clientId} and needs an explicit keep or substitute decision.`
		);
		return {
			client_id: clientId,
			movement_id: null,
			contraindication_decision: 'none',
			sets: setsFromInput(
				requested?.sets,
				plannedFromResult(latestResultForClient(logs, clientId, slotMovement.id), setCount),
				setCount
			),
			warnings
		};
	}

	if (applied.decision === 'substituted' && applied.movement_id) {
		const substitute = options.movements.find((item) => item.id === applied.movement_id);
		warnings.push(
			`Substituted ${slotMovement.name_en} with ${substitute?.name_en ?? applied.movement_id} for client ${clientId}.`
		);
		const result = latestResultForClient(logs, clientId, applied.movement_id);
		return {
			client_id: clientId,
			movement_id: applied.movement_id,
			contraindication_decision: 'substituted',
			sets: setsFromInput(requested?.sets, plannedFromResult(result, setCount), setCount),
			warnings
		};
	}

	const result = latestResultForClient(logs, clientId, slotMovement.id);
	return {
		client_id: clientId,
		movement_id: null,
		contraindication_decision: 'none',
		sets: setsFromInput(requested?.sets, plannedFromResult(result, setCount), setCount),
		warnings
	};
}
