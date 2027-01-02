-- Allow logging swaps and set writes to resolve shared default movements.

create or replace function public.apply_logging_operation(
  p_idempotency_key uuid,
  p_session_id uuid,
  p_operation_kind text,
  p_payload jsonb default '{}'::jsonb,
  p_base_version integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  coach uuid;
  existing jsonb;
  session_row public.sessions;
  participant_row public.session_participants;
  slot_row public.session_slots;
  resolved_movement_id uuid;
  resolved_load_type text;
  draft_row public.set_drafts;
  logging_row public.logging_slots;
  conflict_row public.set_draft_conflicts;
  current_revision uuid;
  incoming_revision uuid;
  next_version integer;
  result jsonb;
  incoming_payload jsonb;
  chosen jsonb;
  keep_side text;
  author_kind text;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  select id into coach from public.coaches where profile_id = uid;
  if coach is null then
    raise exception 'no coach workspace';
  end if;

  if p_idempotency_key is null then
    raise exception 'idempotency key is required';
  end if;

  select sync_operations.result into existing
  from public.sync_operations
  where coach_id = coach
    and idempotency_key = p_idempotency_key;
  if found then
    return existing;
  end if;

  select * into session_row
  from public.sessions
  where id = p_session_id
    and coach_id = coach;
  if not found then
    raise exception 'session not found';
  end if;
  if session_row.plan_state <> 'confirmed' then
    raise exception 'session is not confirmed';
  end if;
  if session_row.status = 'finished' then
    raise exception 'session is finished';
  end if;

  author_kind := coalesce(nullif(p_payload ->> 'author_kind', ''), 'coach');
  if author_kind not in ('coach', 'client') then
    raise exception 'invalid author';
  end if;
  -- Phase 1 is coach-only. Client authors are stored for the later coach-wins rule.
  if author_kind = 'client' then
    raise exception 'client logging is not available in Phase 1';
  end if;

  if p_operation_kind = 'start_session' then
    if session_row.status = 'planned' then
      update public.sessions
      set status = 'in_progress'
      where id = session_row.id
        and coach_id = coach;
    end if;
    result := jsonb_build_object(
      'status', 'applied',
      'session_status', 'in_progress'
    );

  elsif p_operation_kind = 'swap_movement' then
    select * into participant_row
    from public.session_participants
    where id = (p_payload ->> 'participant_id')::uuid
      and session_id = session_row.id
      and coach_id = coach;
    if not found then
      raise exception 'participant not found';
    end if;

    select * into slot_row
    from public.session_slots
    where id = (p_payload ->> 'slot_id')::uuid
      and session_id = session_row.id
      and coach_id = coach;
    if not found then
      raise exception 'slot not found';
    end if;

    select resolved.id, resolved.load_type
      into resolved_movement_id, resolved_load_type
    from public.resolve_coach_movement(coach, (p_payload ->> 'movement_id')::uuid) as resolved;
    if resolved_movement_id is null then
      raise exception 'movement not found';
    end if;

    insert into public.logging_slots (
      coach_id, session_id, participant_id, slot_id, movement_id, version
    ) values (
      coach, session_row.id, participant_row.id, slot_row.id, resolved_movement_id, 1
    )
    on conflict (participant_id, slot_id) do update
      set movement_id = excluded.movement_id,
          version = public.logging_slots.version + 1
    returning * into logging_row;

    update public.set_drafts
    set movement_id = resolved_movement_id,
        load_type = resolved_load_type
    where coach_id = coach
      and session_id = session_row.id
      and participant_id = participant_row.id
      and slot_id = slot_row.id
      and completed = false;

    result := jsonb_build_object(
      'status', 'applied',
      'logging_slot', jsonb_build_object(
        'id', logging_row.id,
        'participant_id', logging_row.participant_id,
        'slot_id', logging_row.slot_id,
        'movement_id', logging_row.movement_id,
        'version', logging_row.version
      )
    );

  elsif p_operation_kind = 'upsert_set' then
    select * into participant_row
    from public.session_participants
    where id = (p_payload ->> 'participant_id')::uuid
      and session_id = session_row.id
      and coach_id = coach;
    if not found then
      raise exception 'participant not found';
    end if;

    select * into slot_row
    from public.session_slots
    where id = (p_payload ->> 'slot_id')::uuid
      and session_id = session_row.id
      and coach_id = coach;
    if not found then
      raise exception 'slot not found';
    end if;

    select resolved.id, resolved.load_type
      into resolved_movement_id, resolved_load_type
    from public.resolve_coach_movement(coach, (p_payload ->> 'movement_id')::uuid) as resolved;
    if resolved_movement_id is null then
      raise exception 'movement not found';
    end if;

    incoming_payload := jsonb_build_object(
      'participant_id', participant_row.id,
      'client_id', participant_row.client_id,
      'slot_id', slot_row.id,
      'set_number', (p_payload ->> 'set_number')::integer,
      'movement_id', resolved_movement_id,
      'load_type', coalesce(nullif(p_payload ->> 'load_type', ''), resolved_load_type),
      'load_kg', p_payload -> 'load_kg',
      'band_label', nullif(p_payload ->> 'band_label', ''),
      'duration_seconds', p_payload -> 'duration_seconds',
      'reps', p_payload -> 'reps',
      'rpe', p_payload -> 'rpe',
      'notes', coalesce(p_payload ->> 'notes', ''),
      'completed', coalesce((p_payload ->> 'completed')::boolean, false),
      'author_kind', author_kind
    );

    select * into draft_row
    from public.set_drafts
    where participant_id = participant_row.id
      and slot_id = slot_row.id
      and set_number = (p_payload ->> 'set_number')::integer
      and coach_id = coach;

    if found and draft_row.version <> coalesce(p_base_version, 0) then
      select id into current_revision
      from public.set_draft_revisions
      where set_draft_id = draft_row.id
        and coach_id = coach
        and kind = 'applied'
      order by created_at desc
      limit 1;

      if current_revision is null then
        insert into public.set_draft_revisions (
          coach_id, set_draft_id, version, kind, payload, author_profile_id, author_kind
        ) values (
          coach, draft_row.id, draft_row.version, 'applied', public.set_draft_payload(draft_row),
          draft_row.author_profile_id, draft_row.author_kind
        )
        returning id into current_revision;
      end if;

      insert into public.set_draft_revisions (
        coach_id, set_draft_id, version, kind, payload, author_profile_id, author_kind
      ) values (
        coach, draft_row.id, draft_row.version, 'conflict', incoming_payload, uid, author_kind
      )
      returning id into incoming_revision;

      insert into public.set_draft_conflicts (
        coach_id, set_draft_id, current_revision_id, incoming_revision_id,
        current_payload, incoming_payload
      ) values (
        coach, draft_row.id, current_revision, incoming_revision,
        public.set_draft_payload(draft_row), incoming_payload
      )
      returning * into conflict_row;

      result := jsonb_build_object(
        'status', 'conflict',
        'draft', public.set_draft_payload(draft_row),
        'conflict', jsonb_build_object(
          'id', conflict_row.id,
          'set_draft_id', conflict_row.set_draft_id,
          'current_payload', conflict_row.current_payload,
          'incoming_payload', conflict_row.incoming_payload,
          'status', conflict_row.status
        )
      );
    else
      next_version := coalesce(draft_row.version, 0) + 1;
      if draft_row.id is null then
        begin
          insert into public.set_drafts (
            coach_id, session_id, participant_id, client_id, slot_id, set_number,
            movement_id, load_type, load_kg, band_label, duration_seconds, reps, rpe, notes,
            completed, version, author_profile_id, author_kind
          ) values (
            coach,
            session_row.id,
            participant_row.id,
            participant_row.client_id,
            slot_row.id,
            (p_payload ->> 'set_number')::integer,
            resolved_movement_id,
            coalesce(nullif(p_payload ->> 'load_type', ''), resolved_load_type),
            nullif(p_payload ->> 'load_kg', '')::numeric,
            nullif(p_payload ->> 'band_label', ''),
            nullif(p_payload ->> 'duration_seconds', '')::integer,
            nullif(p_payload ->> 'reps', '')::integer,
            nullif(p_payload ->> 'rpe', '')::numeric,
            coalesce(p_payload ->> 'notes', ''),
            coalesce((p_payload ->> 'completed')::boolean, false),
            next_version,
            uid,
            author_kind
          )
          returning * into draft_row;
        exception
          when unique_violation then
            select * into draft_row
            from public.set_drafts
            where participant_id = participant_row.id
              and slot_id = slot_row.id
              and set_number = (p_payload ->> 'set_number')::integer
              and coach_id = coach;
            if draft_row.version <> coalesce(p_base_version, 0) then
              select id into current_revision
              from public.set_draft_revisions
              where set_draft_id = draft_row.id
                and coach_id = coach
                and kind = 'applied'
              order by created_at desc
              limit 1;

              if current_revision is null then
                insert into public.set_draft_revisions (
                  coach_id, set_draft_id, version, kind, payload, author_profile_id, author_kind
                ) values (
                  coach, draft_row.id, draft_row.version, 'applied', public.set_draft_payload(draft_row),
                  draft_row.author_profile_id, draft_row.author_kind
                )
                returning id into current_revision;
              end if;

              insert into public.set_draft_revisions (
                coach_id, set_draft_id, version, kind, payload, author_profile_id, author_kind
              ) values (
                coach, draft_row.id, draft_row.version, 'conflict', incoming_payload, uid, author_kind
              )
              returning id into incoming_revision;

              insert into public.set_draft_conflicts (
                coach_id, set_draft_id, current_revision_id, incoming_revision_id,
                current_payload, incoming_payload
              ) values (
                coach, draft_row.id, current_revision, incoming_revision,
                public.set_draft_payload(draft_row), incoming_payload
              )
              returning * into conflict_row;

              result := jsonb_build_object(
                'status', 'conflict',
                'draft', public.set_draft_payload(draft_row),
                'conflict', jsonb_build_object(
                  'id', conflict_row.id,
                  'set_draft_id', conflict_row.set_draft_id,
                  'current_payload', conflict_row.current_payload,
                  'incoming_payload', conflict_row.incoming_payload,
                  'status', conflict_row.status
                )
              );
            end if;
        end;
      else
        update public.set_drafts
        set movement_id = resolved_movement_id,
            load_type = coalesce(nullif(p_payload ->> 'load_type', ''), resolved_load_type),
            load_kg = nullif(p_payload ->> 'load_kg', '')::numeric,
            band_label = nullif(p_payload ->> 'band_label', ''),
            duration_seconds = nullif(p_payload ->> 'duration_seconds', '')::integer,
            reps = nullif(p_payload ->> 'reps', '')::integer,
            rpe = nullif(p_payload ->> 'rpe', '')::numeric,
            notes = coalesce(p_payload ->> 'notes', ''),
            completed = coalesce((p_payload ->> 'completed')::boolean, false),
            version = next_version,
            author_profile_id = uid,
            author_kind = author_kind
        where id = draft_row.id
        returning * into draft_row;
      end if;

      if result is null then
        insert into public.set_draft_revisions (
          coach_id, set_draft_id, version, kind, payload, author_profile_id, author_kind
        ) values (
          coach, draft_row.id, draft_row.version, 'applied', public.set_draft_payload(draft_row),
          uid, author_kind
        );

        result := jsonb_build_object(
          'status', 'applied',
          'draft', public.set_draft_payload(draft_row)
        );
      end if;
    end if;

  elsif p_operation_kind = 'resolve_conflict' then
    select * into conflict_row
    from public.set_draft_conflicts
    where id = (p_payload ->> 'conflict_id')::uuid
      and coach_id = coach
      and status = 'open';
    if not found then
      raise exception 'conflict not found';
    end if;

    select * into draft_row
    from public.set_drafts
    where id = conflict_row.set_draft_id
      and coach_id = coach;
    if not found then
      raise exception 'set draft not found';
    end if;

    keep_side := coalesce(p_payload ->> 'keep', 'current');
    if keep_side not in ('current', 'incoming') then
      raise exception 'invalid conflict resolution';
    end if;
    chosen := case when keep_side = 'incoming' then conflict_row.incoming_payload else conflict_row.current_payload end;
    next_version := draft_row.version + 1;

    update public.set_drafts
    set movement_id = (chosen ->> 'movement_id')::uuid,
        load_type = chosen ->> 'load_type',
        load_kg = nullif(chosen ->> 'load_kg', '')::numeric,
        band_label = nullif(chosen ->> 'band_label', ''),
        duration_seconds = nullif(chosen ->> 'duration_seconds', '')::integer,
        reps = nullif(chosen ->> 'reps', '')::integer,
        rpe = nullif(chosen ->> 'rpe', '')::numeric,
        notes = coalesce(chosen ->> 'notes', ''),
        completed = coalesce((chosen ->> 'completed')::boolean, false),
        version = next_version,
        author_profile_id = uid,
        author_kind = 'coach'
    where id = draft_row.id
    returning * into draft_row;

    insert into public.set_draft_revisions (
      coach_id, set_draft_id, version, kind, payload, author_profile_id, author_kind
    ) values (
      coach, draft_row.id, draft_row.version, 'applied', public.set_draft_payload(draft_row),
      uid, 'coach'
    )
    returning id into current_revision;

    update public.set_draft_conflicts
    set status = 'resolved',
        resolved_revision_id = current_revision,
        resolved_at = timezone('utc', now())
    where id = conflict_row.id;

    result := jsonb_build_object(
      'status', 'applied',
      'draft', public.set_draft_payload(draft_row),
      'conflict_id', conflict_row.id
    );

  else
    raise exception 'unknown logging operation';
  end if;

  insert into public.sync_operations (
    coach_id, idempotency_key, author_profile_id, session_id, operation_kind, payload, result
  ) values (
    coach, p_idempotency_key, uid, session_row.id, p_operation_kind, coalesce(p_payload, '{}'::jsonb), result
  );

  return result;
end;
$$;

revoke all on function public.apply_logging_operation(uuid, uuid, text, jsonb, integer) from public, anon;
grant execute on function public.apply_logging_operation(uuid, uuid, text, jsonb, integer) to authenticated;
