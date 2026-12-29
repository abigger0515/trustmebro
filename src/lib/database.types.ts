export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
	public: {
		Tables: {
			clients: {
				Row: {
					id: string;
					coach_id: string;
					profile_id: string | null;
					display_name: string;
					status: 'active' | 'archived';
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					profile_id?: string | null;
					display_name: string;
					status?: 'active' | 'archived';
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					profile_id?: string | null;
					display_name?: string;
					status?: 'active' | 'archived';
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			coaches: {
				Row: {
					id: string;
					profile_id: string;
					display_name: string;
					time_zone: string;
					default_currency: string;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					profile_id: string;
					display_name: string;
					time_zone?: string;
					default_currency?: string;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					profile_id?: string;
					display_name?: string;
					time_zone?: string;
					default_currency?: string;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			movements: {
				Row: {
					id: string;
					coach_id: string;
					movement_id: string;
					name_en: string;
					name_zh: string;
					pattern:
						| 'lower_push'
						| 'upper_push'
						| 'upper_push_horizontal'
						| 'upper_push_vertical'
						| 'lower_pull'
						| 'upper_pull'
						| 'upper_pull_horizontal'
						| 'upper_pull_vertical'
						| 'power'
						| 'carry'
						| 'core'
						| 'core_mcgill'
						| 'wl';
					equipment: string;
					laterality: '' | 'bilateral' | 'unilateral' | 'alternating';
					load_type: 'kg' | 'BW' | 'band' | 'time';
					aliases: string[];
					tags: string[];
					active: boolean;
					notes: string;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					movement_id: string;
					name_en: string;
					name_zh?: string;
					pattern:
						| 'lower_push'
						| 'upper_push'
						| 'upper_push_horizontal'
						| 'upper_push_vertical'
						| 'lower_pull'
						| 'upper_pull'
						| 'upper_pull_horizontal'
						| 'upper_pull_vertical'
						| 'power'
						| 'carry'
						| 'core'
						| 'core_mcgill'
						| 'wl';
					equipment?: string;
					laterality?: '' | 'bilateral' | 'unilateral' | 'alternating';
					load_type: 'kg' | 'BW' | 'band' | 'time';
					aliases?: string[];
					tags?: string[];
					active?: boolean;
					notes?: string;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					movement_id?: string;
					name_en?: string;
					name_zh?: string;
					pattern?:
						| 'lower_push'
						| 'upper_push'
						| 'upper_push_horizontal'
						| 'upper_push_vertical'
						| 'lower_pull'
						| 'upper_pull'
						| 'upper_pull_horizontal'
						| 'upper_pull_vertical'
						| 'power'
						| 'carry'
						| 'core'
						| 'core_mcgill'
						| 'wl';
					equipment?: string;
					laterality?: '' | 'bilateral' | 'unilateral' | 'alternating';
					load_type?: 'kg' | 'BW' | 'band' | 'time';
					aliases?: string[];
					tags?: string[];
					active?: boolean;
					notes?: string;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			profiles: {
				Row: {
					id: string;
					display_name: string | null;
					locale: 'en' | 'zh-TW';
					time_zone: string;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id: string;
					display_name?: string | null;
					locale?: 'en' | 'zh-TW';
					time_zone?: string;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					display_name?: string | null;
					locale?: 'en' | 'zh-TW';
					time_zone?: string;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
		};
		Views: Record<string, never>;
		Functions: {
			current_coach_id: {
				Args: Record<string, never>;
				Returns: string;
			};
			ensure_coach_workspace: {
				Args: { p_display_name?: string | null };
				Returns: Database['public']['Tables']['coaches']['Row'];
			};
		};
		Enums: Record<string, never>;
		CompositeTypes: Record<string, never>;
	};
};
