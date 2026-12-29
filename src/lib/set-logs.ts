import type { LoadType } from './movements';
import { formatOptionalNumber, type PlannedSetDraft } from './sessions';

export type SetLogRecord = {
	id: string;
	coach_id: string;
	client_id: string;
	session_id: string | null;
	slot_id: string | null;
	movement_id: string;
	performed_on: string;
	set_number: number;
	load_type: LoadType;
	load_kg: number | null;
	band_label: string | null;
	duration_seconds: number | null;
	reps: number | null;
	rpe: number | null;
	notes: string;
	author_profile_id: string | null;
	import_source: string | null;
	created_at: string;
};

export function compareSetLogs(a: SetLogRecord, b: SetLogRecord): number {
	if (a.performed_on !== b.performed_on) return a.performed_on < b.performed_on ? 1 : -1;
	if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
	return b.set_number - a.set_number;
}

export function latestResultForClient(
	logs: SetLogRecord[],
	clientId: string,
	movementId: string
): SetLogRecord | null {
	const matches = logs
		.filter((log) => log.client_id === clientId && log.movement_id === movementId)
		.sort(compareSetLogs);
	return matches[0] ?? null;
}

export function plannedSetsFromResult(
	result: SetLogRecord | null,
	count: number
): PlannedSetDraft[] {
	return Array.from({ length: count }, (_, index) => ({
		set_number: index + 1,
		load_kg: result ? formatOptionalNumber(result.load_kg) : '',
		band_label: result?.band_label ?? '',
		duration_seconds: result ? formatOptionalNumber(result.duration_seconds) : '',
		reps: result ? formatOptionalNumber(result.reps) : ''
	}));
}

export function describeLastResult(result: SetLogRecord | null): {
	empty: boolean;
	load: string;
	reps: string;
} {
	if (!result) {
		return { empty: true, load: '', reps: '' };
	}
	if (result.load_type === 'band') {
		return { empty: false, load: result.band_label ?? '', reps: formatOptionalNumber(result.reps) };
	}
	if (result.load_type === 'time') {
		return {
			empty: false,
			load: formatOptionalNumber(result.duration_seconds),
			reps: formatOptionalNumber(result.reps)
		};
	}
	if (result.load_type === 'BW') {
		return { empty: false, load: 'BW', reps: formatOptionalNumber(result.reps) };
	}
	return {
		empty: false,
		load: formatOptionalNumber(result.load_kg),
		reps: formatOptionalNumber(result.reps)
	};
}
