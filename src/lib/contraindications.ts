import type { MovementRecord } from './movements';
import type { ContraindicationDecision, ParticipantSlotDraft, SlotDraft } from './sessions';

export type ContraindicationRecord = {
	id: string;
	coach_id: string;
	client_id: string;
	movement_id: string | null;
	tag: string | null;
	description: string;
	substitute_movement_id: string | null;
	created_at: string;
	updated_at: string;
};

export type ContraindicationDraft = {
	target: 'movement' | 'tag';
	movement_id: string;
	tag: string;
	description: string;
	substitute_movement_id: string;
};

export type ContraindicationMatch = {
	rule: ContraindicationRecord;
	substitute_movement_id: string | null;
};

export function emptyContraindicationDraft(): ContraindicationDraft {
	return {
		target: 'tag',
		movement_id: '',
		tag: '',
		description: '',
		substitute_movement_id: ''
	};
}

export function normalizeTag(value: string): string {
	return value.trim().replace(/\s+/g, ' ');
}

export function isValidContraindicationDraft(draft: ContraindicationDraft): boolean {
	if (draft.description.trim().length > 500) return false;
	if (draft.target === 'movement') return Boolean(draft.movement_id);
	return normalizeTag(draft.tag).length >= 1 && normalizeTag(draft.tag).length <= 80;
}

export function matchingContraindications(
	rules: ContraindicationRecord[],
	movement: Pick<MovementRecord, 'id' | 'tags'>
): ContraindicationRecord[] {
	return rules.filter((rule) => {
		if (rule.movement_id && rule.movement_id === movement.id) return true;
		if (!rule.tag) return false;
		const tag = normalizeTag(rule.tag).toLowerCase();
		return movement.tags.some((item) => normalizeTag(item).toLowerCase() === tag);
	});
}

export function resolveContraindication(
	rules: ContraindicationRecord[],
	movement: Pick<MovementRecord, 'id' | 'tags'> | null
): ContraindicationMatch | null {
	if (!movement) return null;
	const matches = matchingContraindications(rules, movement);
	if (matches.length === 0) return null;
	const withSubstitute = matches.find((rule) => rule.substitute_movement_id);
	const rule = withSubstitute ?? matches[0];
	return {
		rule,
		substitute_movement_id: rule.substitute_movement_id
	};
}

export function applyContraindicationDecision(match: ContraindicationMatch | null): {
	movement_id: string | null;
	decision: ContraindicationDecision;
	needsDecision: boolean;
} {
	if (!match) {
		return { movement_id: null, decision: 'none', needsDecision: false };
	}
	if (match.substitute_movement_id) {
		return {
			movement_id: match.substitute_movement_id,
			decision: 'substituted',
			needsDecision: false
		};
	}
	return { movement_id: null, decision: 'none', needsDecision: true };
}

export function contraindicationLabel(rule: ContraindicationRecord): string {
	if (rule.description.trim()) return rule.description.trim();
	if (rule.tag) return rule.tag;
	return '';
}

export function participantNeedsDecision(
	slotMovementId: string | null,
	participant: ParticipantSlotDraft,
	rules: ContraindicationRecord[],
	movements: MovementRecord[]
): boolean {
	if (!slotMovementId) return false;
	if (participant.contraindication_decision === 'kept') return false;
	if (participant.contraindication_decision === 'substituted' && participant.movement_id) {
		return false;
	}
	const movement = movements.find((item) => item.id === slotMovementId) ?? null;
	const match = resolveContraindication(rules, movement);
	if (!match) return false;
	return !match.substitute_movement_id;
}

export function sessionNeedsDecision(
	slots: SlotDraft[],
	rulesByClient: Record<string, ContraindicationRecord[]>,
	movements: MovementRecord[]
): boolean {
	return slots.some((slot) =>
		slot.participants.some((participant) =>
			participantNeedsDecision(
				slot.movement_id,
				participant,
				rulesByClient[participant.client_id] ?? [],
				movements
			)
		)
	);
}
