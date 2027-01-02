export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
	public: {
		Tables: {
			client_contraindications: {
				Row: {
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
				Insert: {
					id?: string;
					coach_id: string;
					client_id: string;
					movement_id?: string | null;
					tag?: string | null;
					description?: string;
					substitute_movement_id?: string | null;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					client_id?: string;
					movement_id?: string | null;
					tag?: string | null;
					description?: string;
					substitute_movement_id?: string | null;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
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
			default_movements: {
				Row: {
					id: string;
					movement_id: string;
					name_en: string;
					name_zh_tw: string;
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
					load_type: 'kg' | 'BW' | 'band' | 'time';
					aliases: string[];
					source: string;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id: string;
					movement_id: string;
					name_en: string;
					name_zh_tw?: string;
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
					load_type: 'kg' | 'BW' | 'band' | 'time';
					aliases?: string[];
					source?: string;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					movement_id?: string;
					name_en?: string;
					name_zh_tw?: string;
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
					load_type?: 'kg' | 'BW' | 'band' | 'time';
					aliases?: string[];
					source?: string;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			hidden_default_movements: {
				Row: {
					coach_id: string;
					default_movement_id: string;
					created_at: string;
				};
				Insert: {
					coach_id: string;
					default_movement_id: string;
					created_at?: string;
				};
				Update: {
					coach_id?: string;
					default_movement_id?: string;
					created_at?: string;
				};
				Relationships: [];
			};
			participant_slots: {
				Row: {
					id: string;
					coach_id: string;
					session_id: string;
					participant_id: string;
					slot_id: string;
					movement_id: string | null;
					contraindication_decision: 'none' | 'substituted' | 'kept';
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					session_id: string;
					participant_id: string;
					slot_id: string;
					movement_id?: string | null;
					contraindication_decision?: 'none' | 'substituted' | 'kept';
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					session_id?: string;
					participant_id?: string;
					slot_id?: string;
					movement_id?: string | null;
					contraindication_decision?: 'none' | 'substituted' | 'kept';
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			planned_sets: {
				Row: {
					id: string;
					coach_id: string;
					session_id: string;
					participant_id: string;
					slot_id: string;
					set_number: number;
					load_kg: number | null;
					band_label: string | null;
					duration_seconds: number | null;
					reps: number | null;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					session_id: string;
					participant_id: string;
					slot_id: string;
					set_number: number;
					load_kg?: number | null;
					band_label?: string | null;
					duration_seconds?: number | null;
					reps?: number | null;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					session_id?: string;
					participant_id?: string;
					slot_id?: string;
					set_number?: number;
					load_kg?: number | null;
					band_label?: string | null;
					duration_seconds?: number | null;
					reps?: number | null;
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
			session_participants: {
				Row: {
					id: string;
					coach_id: string;
					session_id: string;
					client_id: string;
					created_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					session_id: string;
					client_id: string;
					created_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					session_id?: string;
					client_id?: string;
					created_at?: string;
				};
				Relationships: [];
			};
			session_slots: {
				Row: {
					id: string;
					coach_id: string;
					session_id: string;
					position: number;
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
					movement_id: string | null;
					set_count: number;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					session_id: string;
					position: number;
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
					movement_id?: string | null;
					set_count?: number;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					session_id?: string;
					position?: number;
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
					movement_id?: string | null;
					set_count?: number;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			sessions: {
				Row: {
					id: string;
					coach_id: string;
					performed_on: string;
					session_type: 'one_to_one' | 'group' | 'homework';
					status: 'planned' | 'in_progress' | 'finished';
					plan_state: 'draft' | 'confirmed';
					created_by_kind: 'coach' | 'agent';
					duration_minutes: number;
					notes: string;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					performed_on: string;
					session_type?: 'one_to_one' | 'group' | 'homework';
					status?: 'planned' | 'in_progress' | 'finished';
					plan_state?: 'draft' | 'confirmed';
					created_by_kind?: 'coach' | 'agent';
					duration_minutes?: number;
					notes?: string;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					performed_on?: string;
					session_type?: 'one_to_one' | 'group' | 'homework';
					status?: 'planned' | 'in_progress' | 'finished';
					plan_state?: 'draft' | 'confirmed';
					created_by_kind?: 'coach' | 'agent';
					duration_minutes?: number;
					notes?: string;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			mcp_access_tokens: {
				Row: {
					id: string;
					coach_id: string;
					name: string;
					token_prefix: string;
					token_hash: string;
					created_at: string;
					last_used_at: string | null;
					revoked_at: string | null;
				};
				Insert: {
					id?: string;
					coach_id: string;
					name: string;
					token_prefix: string;
					token_hash: string;
					created_at?: string;
					last_used_at?: string | null;
					revoked_at?: string | null;
				};
				Update: {
					id?: string;
					coach_id?: string;
					name?: string;
					token_prefix?: string;
					token_hash?: string;
					created_at?: string;
					last_used_at?: string | null;
					revoked_at?: string | null;
				};
				Relationships: [];
			};
			session_agent_events: {
				Row: {
					id: string;
					coach_id: string;
					session_id: string;
					token_id: string | null;
					action: 'created' | 'updated';
					created_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					session_id: string;
					token_id?: string | null;
					action: 'created' | 'updated';
					created_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					session_id?: string;
					token_id?: string | null;
					action?: 'created' | 'updated';
					created_at?: string;
				};
				Relationships: [];
			};
			logging_slots: {
				Row: {
					id: string;
					coach_id: string;
					session_id: string;
					participant_id: string;
					slot_id: string;
					movement_id: string | null;
					version: number;
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					session_id: string;
					participant_id: string;
					slot_id: string;
					movement_id?: string | null;
					version?: number;
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					session_id?: string;
					participant_id?: string;
					slot_id?: string;
					movement_id?: string | null;
					version?: number;
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			set_drafts: {
				Row: {
					id: string;
					coach_id: string;
					session_id: string;
					participant_id: string;
					client_id: string;
					slot_id: string;
					set_number: number;
					movement_id: string;
					load_type: 'kg' | 'BW' | 'band' | 'time';
					load_kg: number | null;
					band_label: string | null;
					duration_seconds: number | null;
					reps: number | null;
					rpe: number | null;
					notes: string;
					completed: boolean;
					version: number;
					author_profile_id: string | null;
					author_kind: 'coach' | 'client';
					created_at: string;
					updated_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					session_id: string;
					participant_id: string;
					client_id: string;
					slot_id: string;
					set_number: number;
					movement_id: string;
					load_type: 'kg' | 'BW' | 'band' | 'time';
					load_kg?: number | null;
					band_label?: string | null;
					duration_seconds?: number | null;
					reps?: number | null;
					rpe?: number | null;
					notes?: string;
					completed?: boolean;
					version?: number;
					author_profile_id?: string | null;
					author_kind?: 'coach' | 'client';
					created_at?: string;
					updated_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					session_id?: string;
					participant_id?: string;
					client_id?: string;
					slot_id?: string;
					set_number?: number;
					movement_id?: string;
					load_type?: 'kg' | 'BW' | 'band' | 'time';
					load_kg?: number | null;
					band_label?: string | null;
					duration_seconds?: number | null;
					reps?: number | null;
					rpe?: number | null;
					notes?: string;
					completed?: boolean;
					version?: number;
					author_profile_id?: string | null;
					author_kind?: 'coach' | 'client';
					created_at?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			set_draft_revisions: {
				Row: {
					id: string;
					coach_id: string;
					set_draft_id: string;
					version: number;
					kind: 'applied' | 'conflict';
					payload: Json;
					author_profile_id: string | null;
					author_kind: 'coach' | 'client';
					created_at: string;
				};
				Insert: {
					id?: string;
					coach_id: string;
					set_draft_id: string;
					version: number;
					kind?: 'applied' | 'conflict';
					payload: Json;
					author_profile_id?: string | null;
					author_kind?: 'coach' | 'client';
					created_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					set_draft_id?: string;
					version?: number;
					kind?: 'applied' | 'conflict';
					payload?: Json;
					author_profile_id?: string | null;
					author_kind?: 'coach' | 'client';
					created_at?: string;
				};
				Relationships: [];
			};
			set_draft_conflicts: {
				Row: {
					id: string;
					coach_id: string;
					set_draft_id: string;
					current_revision_id: string;
					incoming_revision_id: string;
					current_payload: Json;
					incoming_payload: Json;
					status: 'open' | 'resolved';
					resolved_revision_id: string | null;
					created_at: string;
					resolved_at: string | null;
				};
				Insert: {
					id?: string;
					coach_id: string;
					set_draft_id: string;
					current_revision_id: string;
					incoming_revision_id: string;
					current_payload: Json;
					incoming_payload: Json;
					status?: 'open' | 'resolved';
					resolved_revision_id?: string | null;
					created_at?: string;
					resolved_at?: string | null;
				};
				Update: {
					id?: string;
					coach_id?: string;
					set_draft_id?: string;
					current_revision_id?: string;
					incoming_revision_id?: string;
					current_payload?: Json;
					incoming_payload?: Json;
					status?: 'open' | 'resolved';
					resolved_revision_id?: string | null;
					created_at?: string;
					resolved_at?: string | null;
				};
				Relationships: [];
			};
			sync_operations: {
				Row: {
					coach_id: string;
					idempotency_key: string;
					author_profile_id: string | null;
					session_id: string | null;
					operation_kind: string;
					payload: Json;
					result: Json;
					created_at: string;
				};
				Insert: {
					coach_id: string;
					idempotency_key: string;
					author_profile_id?: string | null;
					session_id?: string | null;
					operation_kind: string;
					payload?: Json;
					result: Json;
					created_at?: string;
				};
				Update: {
					coach_id?: string;
					idempotency_key?: string;
					author_profile_id?: string | null;
					session_id?: string | null;
					operation_kind?: string;
					payload?: Json;
					result?: Json;
					created_at?: string;
				};
				Relationships: [];
			};
			set_logs: {
				Row: {
					id: string;
					coach_id: string;
					client_id: string;
					session_id: string | null;
					slot_id: string | null;
					movement_id: string;
					performed_on: string;
					set_number: number;
					load_type: 'kg' | 'BW' | 'band' | 'time';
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
				Insert: {
					id?: string;
					coach_id: string;
					client_id: string;
					session_id?: string | null;
					slot_id?: string | null;
					movement_id: string;
					performed_on: string;
					set_number: number;
					load_type: 'kg' | 'BW' | 'band' | 'time';
					load_kg?: number | null;
					band_label?: string | null;
					duration_seconds?: number | null;
					reps?: number | null;
					rpe?: number | null;
					notes?: string;
					author_profile_id?: string | null;
					import_source?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					coach_id?: string;
					client_id?: string;
					session_id?: string | null;
					slot_id?: string | null;
					movement_id?: string;
					performed_on?: string;
					set_number?: number;
					load_type?: 'kg' | 'BW' | 'band' | 'time';
					load_kg?: number | null;
					band_label?: string | null;
					duration_seconds?: number | null;
					reps?: number | null;
					rpe?: number | null;
					notes?: string;
					author_profile_id?: string | null;
					import_source?: string | null;
					created_at?: string;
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
			apply_logging_operation: {
				Args: {
					p_idempotency_key: string;
					p_session_id: string;
					p_operation_kind: string;
					p_payload?: Json;
					p_base_version?: number;
				};
				Returns: Json;
			};
			create_mcp_access_token: {
				Args: { p_name: string };
				Returns: {
					id: string;
					name: string;
					token: string;
					token_prefix: string;
					created_at: string;
				}[];
			};
			revoke_mcp_access_token: {
				Args: { p_id: string };
				Returns: Database['public']['Tables']['mcp_access_tokens']['Row'];
			};
			restore_mcp_access_token: {
				Args: { p_id: string };
				Returns: Database['public']['Tables']['mcp_access_tokens']['Row'];
			};
		};
		Enums: Record<string, never>;
		CompositeTypes: Record<string, never>;
	};
};
