import { defineEnvVars } from '@sveltejs/kit/env';

function optionalString(value: string | undefined): string {
	return value?.trim() ?? '';
}

export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		static: true,
		schema: optionalString
	},
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		static: true,
		schema: optionalString
	},
	PUBLIC_AUTH_STUB: {
		public: true,
		static: true,
		schema: optionalString
	}
});
