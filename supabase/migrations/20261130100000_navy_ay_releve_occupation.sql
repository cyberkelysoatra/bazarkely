-- =====================================================================================
-- NAVY ay - "Releve d'occupation" (NAVY-CC-01), administrator only.
--
-- The administrator (public.navy_is_admin(): sign-in identity joelsoatra@gmail.com, never
-- users.role) stands by the road and records, for every bajaj passing by, how many of its
-- 3 seats are free (0 = full, 3 = empty). Time and position are taken by the phone.
--
-- 1. navy_survey_posts    : observation posts (name, position), id created on the phone.
-- 2. navy_survey_sessions : one survey at a post (start, end, the two directions, a note).
-- 3. navy_survey_counts   : one row per bajaj (free seats, direction, position, accuracy,
--                           approximate flag, voided_at = cancelled, NEVER deleted).
-- Every table: RLS enabled AND forced; all privileges revoked from public, anon,
-- authenticated, service_role; read = one SELECT policy `using (navy_is_admin())` granted
-- to authenticated. NO direct write: only navy_survey_push (security definer).
-- 4. navy_survey_push(p_posts, p_sessions, p_counts): idempotent upsert by id (a replay
--    never creates a duplicate), update limited to name / ended_at / note / voided_at,
--    tapped_at refused beyond 5 min in the future or 60 days in the past. Returns the ids
--    accepted and refused with their reason.
-- 5. navy_survey_pull(p_since): posts, sessions and counts changed since p_since
--    (server column updated_at), with the server time to use for the next call.
-- No purge: the data serve the decision of 2026-12-21.
-- Idempotent: can be replayed as is.
-- =====================================================================================

-- ------------------------------------------------------------------ 1. tables

create table if not exists public.navy_survey_posts (
  id uuid primary key,
  name text not null check (length(btrim(name)) between 1 and 60),
  -- Nosy Be frame (same bounds as the NAVY map, NavyMapVector BOUNDS).
  lat double precision not null check (lat between -13.75 and -12.95),
  lng double precision not null check (lng between 47.85 and 48.70),
  created_at timestamptz not null default now(),
  created_by uuid not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.navy_survey_sessions (
  id uuid primary key,
  post_id uuid not null references public.navy_survey_posts(id),
  started_at timestamptz not null,
  ended_at timestamptz,
  dir_a text not null check (length(btrim(dir_a)) between 1 and 40),
  dir_b text not null check (length(btrim(dir_b)) between 1 and 40),
  note text check (note is null or length(note) <= 200),
  created_by uuid not null,
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);

create table if not exists public.navy_survey_counts (
  id uuid primary key,
  session_id uuid not null references public.navy_survey_sessions(id),
  post_id uuid not null references public.navy_survey_posts(id),
  tapped_at timestamptz not null,
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  accuracy_m real check (accuracy_m is null or accuracy_m >= 0),
  free_seats smallint not null check (free_seats between 0 and 3),
  direction smallint not null check (direction in (0, 1)),
  approx boolean not null default false,
  voided_at timestamptz,
  created_by uuid not null,
  received_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);

create index if not exists navy_survey_counts_post_tapped_idx on public.navy_survey_counts (post_id, tapped_at);
create index if not exists navy_survey_counts_session_idx on public.navy_survey_counts (session_id);
create index if not exists navy_survey_counts_updated_idx on public.navy_survey_counts (updated_at);
create index if not exists navy_survey_sessions_post_idx on public.navy_survey_sessions (post_id);
create index if not exists navy_survey_sessions_updated_idx on public.navy_survey_sessions (updated_at);

-- ------------------------------------------------------------------ 2. rights

alter table public.navy_survey_posts enable row level security;
alter table public.navy_survey_posts force row level security;
alter table public.navy_survey_sessions enable row level security;
alter table public.navy_survey_sessions force row level security;
alter table public.navy_survey_counts enable row level security;
alter table public.navy_survey_counts force row level security;

revoke all on table public.navy_survey_posts from public, anon, authenticated, service_role;
revoke all on table public.navy_survey_sessions from public, anon, authenticated, service_role;
revoke all on table public.navy_survey_counts from public, anon, authenticated, service_role;
grant select on table public.navy_survey_posts to authenticated;
grant select on table public.navy_survey_sessions to authenticated;
grant select on table public.navy_survey_counts to authenticated;

drop policy if exists navy_survey_posts_admin_read on public.navy_survey_posts;
create policy navy_survey_posts_admin_read on public.navy_survey_posts
  for select to authenticated using (public.navy_is_admin());
drop policy if exists navy_survey_sessions_admin_read on public.navy_survey_sessions;
create policy navy_survey_sessions_admin_read on public.navy_survey_sessions
  for select to authenticated using (public.navy_is_admin());
drop policy if exists navy_survey_counts_admin_read on public.navy_survey_counts;
create policy navy_survey_counts_admin_read on public.navy_survey_counts
  for select to authenticated using (public.navy_is_admin());

-- ------------------------------------------------------------------ 3. push

create or replace function public.navy_survey_push(p_posts jsonb, p_sessions jsonb, p_counts jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  e jsonb;
  v_id uuid;
  v_ts timestamptz;
  v_end timestamptz;
  v_post uuid;
  v_ok_posts jsonb := '[]'::jsonb;
  v_ok_sessions jsonb := '[]'::jsonb;
  v_ok_counts jsonb := '[]'::jsonb;
  v_rejected jsonb := '[]'::jsonb;
begin
  if v_uid is null or not public.navy_is_admin() then
    raise exception 'navy_survey_push: administrator only' using errcode = '42501';
  end if;
  p_posts := coalesce(p_posts, '[]'::jsonb);
  p_sessions := coalesce(p_sessions, '[]'::jsonb);
  p_counts := coalesce(p_counts, '[]'::jsonb);
  if jsonb_typeof(p_posts) <> 'array' or jsonb_typeof(p_sessions) <> 'array' or jsonb_typeof(p_counts) <> 'array' then
    raise exception 'navy_survey_push: arrays expected' using errcode = '22023';
  end if;
  if jsonb_array_length(p_posts) > 100 or jsonb_array_length(p_sessions) > 100 or jsonb_array_length(p_counts) > 500 then
    raise exception 'navy_survey_push: batch too large' using errcode = '22023';
  end if;

  -- Posts: created once, only the name can change afterwards.
  for e in select * from jsonb_array_elements(p_posts) loop
    begin
      v_id := (e->>'id')::uuid;
      insert into public.navy_survey_posts as t (id, name, lat, lng, created_by)
      values (v_id, btrim(e->>'name'), (e->>'lat')::float8, (e->>'lng')::float8, v_uid)
      on conflict (id) do update
         set name = excluded.name, updated_at = now()
       where t.name is distinct from excluded.name;
      v_ok_posts := v_ok_posts || to_jsonb(v_id::text);
    exception when others then
      v_rejected := v_rejected || jsonb_build_object('kind', 'post', 'id', e->>'id', 'reason', sqlerrm);
    end;
  end loop;

  -- Sessions: only ended_at (end, or reopened by "Reprendre") and the note change.
  for e in select * from jsonb_array_elements(p_sessions) loop
    begin
      v_id := (e->>'id')::uuid;
      v_ts := (e->>'started_at')::timestamptz;
      v_end := nullif(e->>'ended_at', '')::timestamptz;
      if v_ts is null or v_ts > now() + interval '5 minutes' or v_ts < now() - interval '60 days' then
        raise exception 'started_at out of range';
      end if;
      if v_end is not null and v_end > now() + interval '5 minutes' then
        raise exception 'ended_at in the future';
      end if;
      insert into public.navy_survey_sessions as t (id, post_id, started_at, ended_at, dir_a, dir_b, note, created_by)
      values (v_id, (e->>'post_id')::uuid, v_ts, v_end, btrim(e->>'dir_a'), btrim(e->>'dir_b'),
              nullif(btrim(coalesce(e->>'note', '')), ''), v_uid)
      on conflict (id) do update
         set ended_at = excluded.ended_at, note = excluded.note, updated_at = now()
       where t.ended_at is distinct from excluded.ended_at or t.note is distinct from excluded.note;
      v_ok_sessions := v_ok_sessions || to_jsonb(v_id::text);
    exception when others then
      v_rejected := v_rejected || jsonb_build_object('kind', 'session', 'id', e->>'id', 'reason', sqlerrm);
    end;
  end loop;

  -- Counts: created once; only the cancellation can be added (never removed).
  for e in select * from jsonb_array_elements(p_counts) loop
    begin
      v_id := (e->>'id')::uuid;
      v_ts := (e->>'tapped_at')::timestamptz;
      if v_ts is null or v_ts > now() + interval '5 minutes' or v_ts < now() - interval '60 days' then
        raise exception 'tapped_at out of range';
      end if;
      select post_id into v_post from public.navy_survey_sessions where id = (e->>'session_id')::uuid;
      if not found then
        raise exception 'unknown session';
      end if;
      if v_post <> (e->>'post_id')::uuid then
        raise exception 'post does not match the session';
      end if;
      insert into public.navy_survey_counts as t
             (id, session_id, post_id, tapped_at, lat, lng, accuracy_m, free_seats, direction, approx, voided_at, created_by)
      values (v_id, (e->>'session_id')::uuid, v_post, v_ts,
              nullif(e->>'lat', '')::float8, nullif(e->>'lng', '')::float8,
              least(nullif(e->>'accuracy_m', '')::real, 100000),
              (e->>'free_seats')::smallint, (e->>'direction')::smallint,
              coalesce((e->>'approx')::boolean, false),
              nullif(e->>'voided_at', '')::timestamptz, v_uid)
      on conflict (id) do update
         set voided_at = coalesce(t.voided_at, excluded.voided_at), updated_at = now()
       where t.voided_at is null and excluded.voided_at is not null;
      v_ok_counts := v_ok_counts || to_jsonb(v_id::text);
    exception when others then
      v_rejected := v_rejected || jsonb_build_object('kind', 'count', 'id', e->>'id', 'reason', sqlerrm);
    end;
  end loop;

  return jsonb_build_object(
    'accepted', jsonb_build_object('posts', v_ok_posts, 'sessions', v_ok_sessions, 'counts', v_ok_counts),
    'rejected', v_rejected,
    'server_time', now());
end;
$function$;

-- ------------------------------------------------------------------ 4. pull

create or replace function public.navy_survey_pull(p_since timestamptz)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  v_since timestamptz := coalesce(p_since, '-infinity'::timestamptz);
begin
  if auth.uid() is null or not public.navy_is_admin() then
    raise exception 'navy_survey_pull: administrator only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'server_time', now(),
    'posts', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'lat', lat, 'lng', lng, 'created_at', created_at, 'updated_at', updated_at) order by updated_at)
      from public.navy_survey_posts where updated_at > v_since), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'post_id', post_id, 'started_at', started_at, 'ended_at', ended_at, 'dir_a', dir_a, 'dir_b', dir_b,
        'note', note, 'updated_at', updated_at) order by updated_at)
      from public.navy_survey_sessions where updated_at > v_since), '[]'::jsonb),
    'counts', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'session_id', session_id, 'post_id', post_id, 'tapped_at', tapped_at, 'lat', lat, 'lng', lng,
        'accuracy_m', accuracy_m, 'free_seats', free_seats, 'direction', direction, 'approx', approx,
        'voided_at', voided_at, 'updated_at', updated_at) order by updated_at)
      from public.navy_survey_counts where updated_at > v_since), '[]'::jsonb));
end;
$function$;

revoke all on function public.navy_survey_push(jsonb, jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.navy_survey_pull(timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.navy_survey_push(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.navy_survey_pull(timestamptz) to authenticated;

notify pgrst, 'reload schema';
