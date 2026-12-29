import { describe, expect, it } from 'vitest';
import { isSupabaseConfigured } from './config';

describe('isSupabaseConfigured', () => {
	it('requires both the project URL and publishable key', () => {
		expect(
			isSupabaseConfigured({
				supabaseUrl: '',
				supabasePublishableKey: 'sb_publishable_example',
				authStubEnabled: false
			})
		).toBe(false);
		expect(
			isSupabaseConfigured({
				supabaseUrl: 'http://127.0.0.1:54321',
				supabasePublishableKey: '',
				authStubEnabled: false
			})
		).toBe(false);
		expect(
			isSupabaseConfigured({
				supabaseUrl: 'http://127.0.0.1:54321',
				supabasePublishableKey: 'sb_publishable_example',
				authStubEnabled: false
			})
		).toBe(true);
	});
});
