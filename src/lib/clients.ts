export const CLIENT_NAME_MAX = 80;

export function normalizeClientName(value: string): string {
	return value.trim().replace(/\s+/g, ' ');
}

export function isValidClientName(value: string): boolean {
	const name = normalizeClientName(value);
	return name.length >= 1 && name.length <= CLIENT_NAME_MAX;
}

export type ClientStatus = 'active' | 'archived';
export type ClientBilling = 'billed' | 'non_billed';

export type ClientRecord = {
	id: string;
	coach_id: string;
	profile_id: string | null;
	display_name: string;
	status: ClientStatus;
	billing: ClientBilling;
	created_at: string;
	updated_at: string;
};

export type CoachRecord = {
	id: string;
	profile_id: string;
	display_name: string;
	time_zone: string;
	default_currency: string;
	created_at: string;
	updated_at: string;
};
