import {
	applyContraindicationDecision,
	resolveContraindication,
	type ContraindicationRecord
} from './contraindications';
import type { MovementRecord } from './movements';
import { latestResultForClient, plannedSetsFromResult, type SetLogRecord } from './set-logs';
import {
	defaultMovementForPattern,
	effectiveMovementId,
	resizeSets,
	suggestedSetCount,
	type ParticipantSlotDraft,
	type SlotDraft
} from './sessions';

export function applySlotMovement(options: {
	slot: SlotDraft;
	movement: MovementRecord | null;
	movements: MovementRecord[];
	rulesByClient: Record<string, ContraindicationRecord[]>;
	logs: SetLogRecord[];
}): SlotDraft {
	const { slot, movement, rulesByClient, logs } = options;
	const setCount = suggestedSetCount(movement, slot.set_count);
	return {
		...slot,
		movement_id: movement?.id ?? null,
		set_count: setCount,
		participants: slot.participants.map((participant) =>
			applyParticipantMovement({
				participant,
				slotMovement: movement,
				rules: rulesByClient[participant.client_id] ?? [],
				logs,
				setCount
			})
		)
	};
}

export function applyParticipantMovement(options: {
	participant: ParticipantSlotDraft;
	slotMovement: MovementRecord | null;
	rules: ContraindicationRecord[];
	logs: SetLogRecord[];
	setCount: number;
	overrideMovementId?: string | null;
	decision?: ParticipantSlotDraft['contraindication_decision'];
}): ParticipantSlotDraft {
	const { participant, slotMovement, rules, logs, setCount } = options;
	if (!slotMovement) {
		return {
			...participant,
			movement_id: null,
			contraindication_decision: 'none',
			sets: resizeSets(
				participant.sets.map((set) => ({
					...set,
					load_kg: '',
					band_label: '',
					duration_seconds: '',
					reps: ''
				})),
				setCount
			)
		};
	}

	if (options.decision === 'kept') {
		const result = latestResultForClient(logs, participant.client_id, slotMovement.id);
		return {
			...participant,
			movement_id: null,
			contraindication_decision: 'kept',
			sets: plannedSetsFromResult(result, setCount)
		};
	}

	if (options.overrideMovementId) {
		const result = latestResultForClient(logs, participant.client_id, options.overrideMovementId);
		return {
			...participant,
			movement_id: options.overrideMovementId,
			contraindication_decision: 'substituted',
			sets: plannedSetsFromResult(result, setCount)
		};
	}

	const match = resolveContraindication(rules, slotMovement);
	const applied = applyContraindicationDecision(match);
	const effectiveId = applied.movement_id ?? slotMovement.id;
	const result = latestResultForClient(logs, participant.client_id, effectiveId);
	return {
		...participant,
		movement_id: applied.movement_id,
		contraindication_decision: applied.decision,
		sets: plannedSetsFromResult(result, setCount)
	};
}

export function participantLastResult(
	slot: SlotDraft,
	participant: ParticipantSlotDraft,
	logs: SetLogRecord[]
) {
	const movementId = effectiveMovementId(slot.movement_id, participant.movement_id);
	if (!movementId) return null;
	return latestResultForClient(logs, participant.client_id, movementId);
}

export function prefillDefaultSlotMovements(options: {
	slots: SlotDraft[];
	movements: MovementRecord[];
	rulesByClient: Record<string, ContraindicationRecord[]>;
	logs: SetLogRecord[];
}): SlotDraft[] {
	const { slots, movements, rulesByClient, logs } = options;
	return slots.map((slot) => {
		const movement = defaultMovementForPattern(slot.pattern, movements);
		if (!movement) return slot;
		return applySlotMovement({
			slot,
			movement,
			movements,
			rulesByClient,
			logs
		});
	});
}
