-- University Life, the launch pieces: real age checks, the review queue,
-- notifications (inbox + push), unblocking, deleting your account, and the
-- campus features (The Drop, Open Tables, the first eight weeks, the patch
-- jacket, Same Boat per campus, the quiet safety net).
--
-- New testing knobs in app_settings:
--   age_check_mode      'self'     the birth year typed at sign-up (old behaviour)
--                       'test'     a "verify (test)" button marks you checked
--                       'provider' a real ID + selfie check (Stripe Identity,
--                                  supabase/functions/age-check). Use this at launch.
--   push_daily_cap      at most this many pushes per student per day (3).
--   campus_min_students Open Tables switch on once a campus has this many
--                       students. 0 while testing.

-- ── settings ────────────────────────────────────────────────────────────────
alter table public.app_settings
  add column age_check_mode text not null default 'self' check (age_check_mode in ('self', 'test', 'provider')),
  add column push_daily_cap int not null default 3 check (push_daily_cap between 0 and 20),
  add column campus_min_students int not null default 0 check (campus_min_students >= 0);

alter table public.profiles
  add column age_status text not null default 'self_declared' check (age_status in ('self_declared', 'pending', 'verified', 'failed')),
  add column age_verified_at timestamptz,
  add column pen_pals_paused boolean not null default false;

create or replace function public.ul_first_name(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select first_name from profiles where id = p;
$$;

-- ── age checks ──────────────────────────────────────────────────────────────
-- One row per attempt. The provider's webhook (service role) decides it.
create table public.age_checks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  provider     text not null check (provider in ('test', 'stripe')),
  provider_ref text unique,
  status       text not null default 'pending' check (status in ('pending', 'verified', 'failed')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz
);
alter table public.age_checks enable row level security;
create policy age_checks_own on public.age_checks for select using (auth.uid() = user_id);

-- Old enough for anything cross-campus: 18+, and checked when checks are on.
create or replace function public.ul_adult_ok(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select pr.is_adult and (s.age_check_mode = 'self' or pr.age_status = 'verified')
    from profiles pr, app_settings s where pr.id = p
  ), false);
$$;

create or replace function public.ul_may_connect(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select pa.university_id = pb.university_id or (ul_adult_ok(a) and ul_adult_ok(b))
  from profiles pa, profiles pb where pa.id = a and pb.id = b;
$$;

-- A checked age can't be overwritten by retyping a birth year.
create or replace function public.ul_save_profile(
  p_first_name text, p_university text, p_year int, p_birth_year int, p_gender text default 'undisclosed'
) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  mail text;
  doms text[];
  adult boolean;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if nullif(trim(coalesce(p_first_name, '')), '') is null then raise exception 'Add your first name'; end if;
  select email_domains into doms from universities where id = p_university;
  if doms is null then raise exception 'Pick your university'; end if;
  if (select require_uni_email from app_settings limit 1) then
    select lower(email) into mail from auth.users where id = me;
    if not exists (
      select 1 from unnest(doms) d
      where split_part(mail, '@', 2) = lower(d) or split_part(mail, '@', 2) like '%.' || lower(d)
    ) then
      raise exception 'Use your university email to join';
    end if;
  end if;
  adult := p_birth_year is not null and (extract(year from now())::int - p_birth_year) >= 18;
  insert into profiles (id, first_name, university_id, year_of_study, is_adult, gender)
  values (me, left(trim(p_first_name), 40), p_university, greatest(1, least(8, coalesce(p_year, 1))), adult,
          coalesce(nullif(p_gender, ''), 'undisclosed'))
  on conflict (id) do update
    set first_name = excluded.first_name, university_id = excluded.university_id,
        year_of_study = excluded.year_of_study,
        is_adult = case when profiles.age_status = 'verified' then profiles.is_adult else excluded.is_adult end,
        gender = excluded.gender, updated_at = now();
end;
$$;

-- Test mode only: marks the check done without a provider.
create or replace function public.ul_age_test_verify() returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  if (select age_check_mode from app_settings limit 1) <> 'test' then raise exception 'Test age checks are switched off'; end if;
  insert into age_checks (user_id, provider, status, decided_at) values (me, 'test', 'verified', now());
  update profiles set age_status = 'verified', age_verified_at = now() where id = me;
end;
$$;

-- ── reviewers ───────────────────────────────────────────────────────────────
create table public.moderators (
  user_id  uuid primary key references public.profiles(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.moderators enable row level security;
create policy moderators_own on public.moderators for select using (auth.uid() = user_id);

create or replace function public.ul_is_mod() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from moderators where user_id = auth.uid());
$$;

-- ── pen pals, now with checked ages and pauses ──────────────────────────────
create or replace function public.ul_pen_pal_promise(p_why text, p_pref text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); pr profiles;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into pr from profiles where id = me;
  if not coalesce(pr.is_adult, false) then raise exception 'Pen pals are for students who are 18 or over'; end if;
  if not ul_adult_ok(me) then raise exception 'Check your age first. It takes a minute, and keeps pen pals for real students'; end if;
  if pr.pen_pals_paused then raise exception 'Pen pals are paused on your account'; end if;
  insert into pen_pal_promises (user_id, why, match_pref, looking) values (me, p_why, coalesce(p_pref, 'anyone'), true)
    on conflict (user_id) do update set why = excluded.why, match_pref = excluded.match_pref, looking = true;
end;
$$;

create or replace function public.ul_find_pen_pal() returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  mine pen_pal_promises;
  my profiles;
  them uuid;
  km int;
  new_id uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into mine from pen_pal_promises where user_id = me;
  if mine.user_id is null then raise exception 'Make the pen pal promise first'; end if;
  select * into my from profiles where id = me;
  if not ul_adult_ok(me) then raise exception 'Pen pals are for students who are 18 or over, with a checked age'; end if;
  if my.pen_pals_paused then raise exception 'Pen pals are paused on your account'; end if;
  if (select count(*) from notebooks where status = 'active' and me in (a, b)) >= 3 then
    raise exception 'You have 3 notebooks going already';
  end if;
  update pen_pal_promises set looking = true where user_id = me;

  select pp.user_id into them
  from pen_pal_promises pp
  join profiles p on p.id = pp.user_id
  where pp.looking and pp.user_id <> me
    and ul_adult_ok(p.id)
    and not p.pen_pals_paused
    and p.university_id <> my.university_id
    and not ul_is_blocked(me, pp.user_id)
    and not exists (select 1 from notebooks n where least(n.a, n.b) = least(me, pp.user_id) and greatest(n.a, n.b) = greatest(me, pp.user_id))
    and (select count(*) from notebooks n where n.status = 'active' and pp.user_id in (n.a, n.b)) < 3
    and (mine.match_pref = 'anyone' or (p.gender = my.gender and my.gender <> 'undisclosed'))
    and (pp.match_pref = 'anyone' or (p.gender = my.gender and my.gender <> 'undisclosed'))
  order by (pp.why = mine.why) desc, pp.promised_at
  limit 1
  for update of pp skip locked;

  if them is null then return null; end if;

  select ul_km(u1.lat, u1.lon, u2.lat, u2.lon) into km
  from profiles p1 join universities u1 on u1.id = p1.university_id,
       profiles p2 join universities u2 on u2.id = p2.university_id
  where p1.id = me and p2.id = them;

  insert into notebooks (a, b, why, holder, distance_km, travel_days)
  values (them, me, mine.why, them, km, greatest(1, least(7, ceil(km / 4000.0)::int)))
  returning id into new_id;
  update pen_pal_promises set looking = false where user_id in (me, them);
  return new_id;
end;
$$;

-- ── unblocking ──────────────────────────────────────────────────────────────
-- Lifts the block only. Friendship, books and notebooks stay ended; you can
-- swap codes again if you want to.
create or replace function public.ul_unblock(p_other uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from blocks where blocker = auth.uid() and blocked = p_other;
end;
$$;

-- ── deleting your account ───────────────────────────────────────────────────
-- Everything is keyed to the auth user with on delete cascade. The app removes
-- the student's photos through the Storage API first.
create or replace function public.ul_delete_account() returns void
language plpgsql volatile security definer set search_path = public, auth as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  delete from auth.users where id = me;
end;
$$;

-- ── campus: Open Tables ─────────────────────────────────────────────────────
-- A time, a public place, 2 to 6 seats, one line. Same campus only.
create table public.open_tables (
  id            uuid primary key default gen_random_uuid(),
  university_id text not null references public.universities(id),
  host          uuid not null references public.profiles(id) on delete cascade,
  kind          text not null check (kind in ('study', 'eat', 'walk', 'try')),
  title         text not null check (char_length(title) between 1 and 80),
  place         text not null check (char_length(place) between 1 and 80),
  starts_at     timestamptz not null,
  seats         int not null check (seats between 2 and 6),
  status        text not null default 'open' check (status in ('open', 'cancelled')),
  reminded      boolean not null default false,
  created_at    timestamptz not null default now()
);
create index open_tables_campus_idx on public.open_tables (university_id, starts_at);
alter table public.open_tables enable row level security;

create table public.table_seats (
  table_id   uuid not null references public.open_tables(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  clinked_at timestamptz,
  primary key (table_id, user_id)
);
create index table_seats_user_idx on public.table_seats (user_id);
alter table public.table_seats enable row level security;

create table public.hidden_tables (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  table_id uuid not null references public.open_tables(id) on delete cascade,
  primary key (user_id, table_id)
);
alter table public.hidden_tables enable row level security;

alter table public.reports
  add column table_id   uuid references public.open_tables(id) on delete set null,
  add column decided_by uuid references public.profiles(id) on delete set null,
  add column decided_at timestamptz,
  add column action     text check (action in ('dismiss', 'close', 'pause'));

create or replace function public.ul_campus_open(p_uni text) returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(*) from profiles where university_id = p_uni) >= (select campus_min_students from app_settings limit 1);
$$;

create or replace function public.ul_campus()
returns table (university_id text, name text, short_name text, timezone text, tables_open boolean, min_students int)
language sql stable security definer set search_path = public as $$
  select u.id, u.name, u.short_name, u.timezone, ul_campus_open(u.id), (select campus_min_students from app_settings limit 1)
  from profiles p join universities u on u.id = p.university_id where p.id = auth.uid();
$$;

-- Is anyone at this table blocked with me (either way)?
create or replace function public.ul_table_blocked(p_table uuid, p_me uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from table_seats s where s.table_id = p_table and ul_is_blocked(s.user_id, p_me));
$$;

create or replace function public.ul_table_open(p_kind text, p_title text, p_place text, p_starts timestamptz, p_seats int) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); uni text; new_id uuid; t text := trim(coalesce(p_title, '')); pl text := trim(coalesce(p_place, ''));
begin
  if me is null then raise exception 'Sign in first'; end if;
  select university_id into uni from profiles where id = me;
  if uni is null then raise exception 'Finish setting up your book first'; end if;
  if not ul_campus_open(uni) then raise exception 'Open Tables switch on once more students from your campus join'; end if;
  if t = '' then raise exception 'Say what the table is for'; end if;
  if pl = '' then raise exception 'Pick a public place to meet'; end if;
  if p_starts < now() + interval '1 minute' then raise exception 'Pick a time a little later'; end if;
  if p_starts > now() + interval '14 days' then raise exception 'Tables open up to two weeks ahead'; end if;
  if ul_check_text(t || ' ' || pl) <> 'ok' then
    raise exception 'Keep it to the plan: no handles, numbers, links or money talk';
  end if;
  if (select count(*) from open_tables where host = me and status = 'open' and starts_at > now()) >= 3 then
    raise exception 'You have 3 tables coming up already';
  end if;
  insert into open_tables (university_id, host, kind, title, place, starts_at, seats)
  values (uni, me, p_kind, left(t, 80), left(pl, 80), p_starts, greatest(2, least(6, coalesce(p_seats, 4))))
  returning id into new_id;
  insert into table_seats (table_id, user_id) values (new_id, me);
  return new_id;
end;
$$;

-- Tables on my campus from 3 hours ago onward. Names of who's coming only
-- show to people at the table.
create or replace function public.ul_open_tables()
returns table (id uuid, kind text, title text, place text, starts_at timestamptz, seats int, taken int, status text,
               host_name text, i_host boolean, i_seated boolean, i_clinked boolean, can_clink boolean, people text[])
language sql stable security definer set search_path = public as $$
  select t.id, t.kind, t.title, t.place, t.starts_at, t.seats,
    (select count(*)::int from table_seats s where s.table_id = t.id), t.status,
    ul_first_name(t.host), t.host = auth.uid(), mine.user_id is not null, mine.clinked_at is not null,
    mine.user_id is not null and t.status = 'open' and now() between t.starts_at - interval '15 minutes' and t.starts_at + interval '3 hours',
    case when mine.user_id is not null then
      array(select p.first_name from table_seats s join profiles p on p.id = s.user_id where s.table_id = t.id order by s.joined_at)
    end
  from open_tables t
  left join table_seats mine on mine.table_id = t.id and mine.user_id = auth.uid()
  where t.university_id = (select university_id from profiles where id = auth.uid())
    and t.starts_at > now() - interval '3 hours'
    and (t.status = 'open' or mine.user_id is not null)
    and not exists (select 1 from hidden_tables h where h.user_id = auth.uid() and h.table_id = t.id)
    and not ul_table_blocked(t.id, auth.uid())
  order by t.starts_at;
$$;

create or replace function public.ul_table_join(p_table uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); t open_tables;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into t from open_tables where id = p_table for update;
  if t.id is null or t.university_id <> (select university_id from profiles where id = me) or ul_table_blocked(t.id, me) then
    raise exception 'That table isn''t open';
  end if;
  if t.status <> 'open' then raise exception 'That table was cancelled'; end if;
  if t.starts_at <= now() then raise exception 'That table has started'; end if;
  if exists (select 1 from table_seats where table_id = t.id and user_id = me) then return; end if;
  if (select count(*) from table_seats where table_id = t.id) >= t.seats then raise exception 'This table is full'; end if;
  insert into table_seats (table_id, user_id) values (t.id, me);
end;
$$;

create or replace function public.ul_table_leave(p_table uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  delete from table_seats s using open_tables t
    where s.table_id = p_table and s.user_id = auth.uid() and t.id = s.table_id and t.host <> auth.uid();
end;
$$;

create or replace function public.ul_table_cancel(p_table uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  update open_tables set status = 'cancelled' where id = p_table and host = auth.uid() and status = 'open';
end;
$$;

-- Everyone who shows up clinks: from 15 minutes before until 3 hours after.
create or replace function public.ul_table_clink(p_table uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare t open_tables;
begin
  select * into t from open_tables where id = p_table;
  if t.id is null or not exists (select 1 from table_seats where table_id = t.id and user_id = auth.uid()) then
    raise exception 'Take a seat first';
  end if;
  if t.status <> 'open' then raise exception 'That table was cancelled'; end if;
  if now() < t.starts_at - interval '15 minutes' then raise exception 'Clinks open 15 minutes before the table starts'; end if;
  if now() > t.starts_at + interval '3 hours' then raise exception 'That table has finished'; end if;
  update table_seats set clinked_at = coalesce(clinked_at, now()) where table_id = t.id and user_id = auth.uid();
end;
$$;

create or replace function public.ul_report_table(p_table uuid, p_reason text, p_detail text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); t open_tables;
begin
  select * into t from open_tables where id = p_table;
  if t.id is null or t.host = me or t.university_id <> (select university_id from profiles where id = me) then
    raise exception 'You can only report a table on your campus';
  end if;
  insert into reports (reporter, table_id, reason, detail) values (me, t.id, p_reason, left(p_detail, 500));
  insert into hidden_tables (user_id, table_id) values (me, t.id) on conflict do nothing;
  delete from table_seats where table_id = t.id and user_id = me;
end;
$$;

-- Tables I clinked at: the patches on my jacket.
create or replace function public.ul_my_patches()
returns table (table_id uuid, kind text, title text, place text, starts_at timestamptz, clinked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.kind, t.title, t.place, t.starts_at, s.clinked_at
  from table_seats s join open_tables t on t.id = s.table_id
  where s.user_id = auth.uid() and s.clinked_at is not null
  order by s.clinked_at;
$$;

-- ── campus: The Drop ────────────────────────────────────────────────────────
-- One prompt a day per campus at a random time between 10:00 and 20:00 local.
-- It stays open until midnight. No "late" label, no rank, no feed: your
-- answer goes in your book; the campus only ever sees a count of 5 or more.
create table public.drop_prompts (
  key    text primary key check (key ~ '^[a-z0-9-]{2,40}$'),
  prompt text not null check (char_length(prompt) between 1 and 120)
);
alter table public.drop_prompts enable row level security;
create policy drop_prompts_read on public.drop_prompts for select to authenticated using (true);

insert into public.drop_prompts (key, prompt) values
  ('view-now', 'The view from exactly where you are'),
  ('lunch', 'What you''re eating today, honestly'),
  ('overheard', 'The best thing you''ve overheard today'),
  ('desk', 'Your desk right now. No tidying'),
  ('sky', 'Look up. What does the sky look like?'),
  ('shoes', 'Your shoes and the ground under them'),
  ('song', 'The song stuck in your head'),
  ('small-win', 'One small win from today'),
  ('who-laugh', 'Who made you laugh today?'),
  ('campus-corner', 'A corner of campus you walked past today'),
  ('cheap-joy', 'The best thing you spent under 5 on'),
  ('bag', 'Three things in your bag right now'),
  ('window', 'What''s outside the nearest window?'),
  ('notes', 'One line from your notes today'),
  ('drink', 'What''s in your cup?'),
  ('tiny-thing', 'Something tiny you noticed for the first time'),
  ('thank', 'Someone you''d thank for today'),
  ('rate', 'Today out of 10, and why'),
  ('next-up', 'What you''re doing straight after this'),
  ('light', 'Where the light is best right now');

create table public.drop_answers (
  id            uuid primary key default gen_random_uuid(),
  owner         uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  university_id text not null references public.universities(id),
  day           date not null,
  prompt        text not null,
  body          text check (char_length(body) <= 280),
  photo_path    text check (char_length(photo_path) <= 200),
  created_at    timestamptz not null default now(),
  unique (owner, day)
);
create index drop_answers_campus_idx on public.drop_answers (university_id, day);
alter table public.drop_answers enable row level security;
create policy drop_answers_own_read on public.drop_answers for select using (owner = auth.uid());
create policy drop_answers_own_delete on public.drop_answers for delete using (owner = auth.uid());

create table public.drops_sent (
  university_id text not null references public.universities(id) on delete cascade,
  day           date not null,
  sent_at       timestamptz not null default now(),
  primary key (university_id, day)
);
alter table public.drops_sent enable row level security;

create or replace function public.ul_drop_for(p_uni text, p_day date)
returns table (lands_at timestamptz, prompt text)
language plpgsql stable security definer set search_path = public as $$
declare tz text; h bigint; n int;
begin
  select timezone into tz from universities where id = p_uni;
  if tz is null then return; end if;
  h := hashtext(p_uni || ':' || p_day::text)::bigint & 2147483647;
  select count(*) into n from drop_prompts;
  return query select
    case when ul_seconds_per_day() < 86400
      then p_day::timestamp at time zone tz -- testing: open all day
      else (p_day::timestamp + interval '10 hours' + make_interval(mins => (h % 600)::int)) at time zone tz
    end,
    (select d.prompt from drop_prompts d order by d.key offset (h / 600) % greatest(n, 1) limit 1);
end;
$$;

create or replace function public.ul_drop_today()
returns table (day date, prompt text, lands_at timestamptz, is_open boolean, my_body text, my_photo text, campus_count int)
language plpgsql stable security definer set search_path = public as $$
declare uni text; tz text; d date; c int;
begin
  select p.university_id, u.timezone into uni, tz from profiles p join universities u on u.id = p.university_id where p.id = auth.uid();
  if uni is null then return; end if;
  d := (now() at time zone tz)::date;
  select count(distinct owner)::int into c from drop_answers where university_id = uni and drop_answers.day = d;
  return query
    select d, f.prompt, f.lands_at, now() >= f.lands_at, a.body, a.photo_path, case when c >= 5 then c end
    from ul_drop_for(uni, d) f
    left join drop_answers a on a.owner = auth.uid() and a.day = d;
end;
$$;

create or replace function public.ul_drop_answer(p_body text, p_photo text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); t record; uni text; b text := nullif(left(trim(coalesce(p_body, '')), 280), '');
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into t from ul_drop_today();
  if t.day is null then raise exception 'Finish setting up your book first'; end if;
  if not t.is_open then raise exception 'Today''s Drop hasn''t landed yet'; end if;
  if b is null and p_photo is null then raise exception 'Add a photo or a line'; end if;
  if p_photo is not null and split_part(p_photo, '/', 1) <> me::text then raise exception 'That photo isn''t yours'; end if;
  select university_id into uni from profiles where id = me;
  insert into drop_answers (owner, university_id, day, prompt, body, photo_path) values (me, uni, t.day, t.prompt, b, p_photo)
    on conflict (owner, day) do update set body = excluded.body, photo_path = coalesce(excluded.photo_path, drop_answers.photo_path);
end;
$$;

-- ── campus: the first eight weeks quest book ────────────────────────────────
create table public.quest_stamps (
  owner     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  quest_key text not null check (quest_key ~ '^[a-z0-9-]{2,40}$'),
  note      text check (char_length(note) <= 140),
  done_at   timestamptz not null default now(),
  primary key (owner, quest_key)
);
alter table public.quest_stamps enable row level security;
create policy quest_stamps_own on public.quest_stamps for all using (owner = auth.uid()) with check (owner = auth.uid());

-- ── campus: Same Boat on my campus ──────────────────────────────────────────
create or replace function public.ul_campus_same_boat()
returns table (catalog_key text, n int)
language sql stable security definer set search_path = public as $$
  select f.catalog_key, count(distinct f.owner)::int
  from firsts f join profiles p on p.id = f.owner
  where f.category = 'rough' and f.catalog_key is not null and f.created_at > now() - interval '7 days'
    and p.university_id = (select university_id from profiles where id = auth.uid())
  group by f.catalog_key
  having count(distinct f.owner) >= 5
  order by 2 desc;
$$;

-- ── the quiet safety net ────────────────────────────────────────────────────
-- Campus contacts (university_id set) are added by a reviewer once checked.
-- The worldwide ones work everywhere.
create table public.support_contacts (
  id            uuid primary key default gen_random_uuid(),
  university_id text references public.universities(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 80),
  detail        text check (char_length(detail) <= 240),
  url           text check (url ~ '^https://'),
  phone         text check (char_length(phone) <= 40),
  sort          int not null default 0
);
alter table public.support_contacts enable row level security;
create policy support_contacts_read on public.support_contacts for select to authenticated using (true);

insert into public.support_contacts (name, detail, url, sort) values
  ('Find A Helpline', 'Free, confidential helplines in over 130 countries. Pick your country to see who you can call, text or chat with right now.', 'https://findahelpline.com', 1),
  ('Befrienders Worldwide', 'Emotional support centres around the world, for anyone who''s struggling.', 'https://befrienders.org', 2);

create or replace function public.ul_support_contacts()
returns table (id uuid, name text, detail text, url text, phone text, on_campus boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.detail, c.url, c.phone, c.university_id is not null
  from support_contacts c
  where c.university_id is null or c.university_id = (select university_id from profiles where id = auth.uid())
  order by (c.university_id is null), c.sort, c.name;
$$;

-- ── notifications ───────────────────────────────────────────────────────────
-- Every notification lands in the in-app inbox. Pushes go out once a minute
-- (ul_tick): at most push_daily_cap a day, never 22:00-08:00 on your campus.
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (char_length(kind) <= 30),
  title      text not null check (char_length(title) <= 120),
  body       text check (char_length(body) <= 240),
  link       text check (char_length(link) <= 200),
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  push_state text not null default 'pending' check (push_state in ('pending', 'sent', 'skipped')),
  pushed_at  timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_pending_idx on public.notifications (created_at) where push_state = 'pending';
alter table public.notifications enable row level security;
create policy notifications_own on public.notifications for select using (auth.uid() = user_id);

create table public.push_tokens (
  token      text primary key check (token ~ '^(Expo|Exponent)PushToken\[.+\]$'),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  platform   text check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;

create or replace function public.ul_notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language sql volatile security definer set search_path = public as $$
  insert into notifications (user_id, kind, title, body, link)
  select p_user, p_kind, left(p_title, 120), left(p_body, 240), p_link
  where exists (select 1 from profiles where id = p_user);
$$;

create or replace function public.ul_notify_mods(p_kind text, p_title text, p_body text) returns void
language sql volatile security definer set search_path = public as $$
  insert into notifications (user_id, kind, title, body, link)
  select m.user_id, p_kind, p_title, p_body, '/review' from moderators m;
$$;

create or replace function public.ul_notifications_read() returns void
language sql volatile security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;

create or replace function public.ul_save_push_token(p_token text, p_platform text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into push_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

create or replace function public.ul_drop_push_token(p_token text) returns void
language sql volatile security definer set search_path = public as $$
  delete from push_tokens where token = p_token and user_id = auth.uid();
$$;

-- What happens to other people, as it happens.
create or replace function public.ul_trg_friendships() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform ul_notify(new.addressee, 'friend_request', ul_first_name(new.requester) || ' wants to be friends', 'Accept on your People tab.', '/people');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform ul_notify(new.requester, 'friend_accepted', 'You and ' || ul_first_name(new.addressee) || ' are friends', 'Start a page together.', '/friend/' || new.addressee);
  end if;
  return null;
end;
$$;
create trigger friendships_notify after insert or update on public.friendships for each row execute function public.ul_trg_friendships();

create or replace function public.ul_trg_both_sides() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform ul_notify(new.b, 'both_sides', ul_first_name(new.a) || ' started Both sides', new.title || '. Write your side; theirs stays sealed until you do.', '/both/' || new.id);
  elsif (old.a_text is null or old.b_text is null) and new.a_text is not null and new.b_text is not null then
    perform ul_notify(new.a, 'both_open', 'Both sides is open', new.title, '/both/' || new.id);
    perform ul_notify(new.b, 'both_open', 'Both sides is open', new.title, '/both/' || new.id);
  end if;
  return null;
end;
$$;
create trigger both_sides_notify after insert or update on public.both_sides for each row execute function public.ul_trg_both_sides();

create or replace function public.ul_trg_couple_books() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform ul_notify(new.b, 'us_request', ul_first_name(new.a) || ' asked to start a book together', 'It opens when you say yes too.', '/us');
  elsif old.status = 'pending' and new.status = 'active' then
    perform ul_notify(new.requested_by, 'us_active', ul_first_name(case when new.requested_by = new.a then new.b else new.a end) || ' said yes', 'Your shared book is open.', '/us');
  end if;
  return null;
end;
$$;
create trigger couple_books_notify after insert or update on public.couple_books for each row execute function public.ul_trg_couple_books();

create or replace function public.ul_trg_letters() returns trigger
language plpgsql security definer set search_path = public as $$
declare c couple_books;
begin
  select * into c from couple_books where id = new.book_id;
  perform ul_notify(case when c.a = new.author then c.b else c.a end, 'letter', ul_first_name(new.author) || ' sealed a letter for you',
                    'Open when ' || new.label, '/us');
  return null;
end;
$$;
create trigger letters_notify after insert on public.open_when_letters for each row execute function public.ul_trg_letters();

create or replace function public.ul_trg_notebooks() returns trigger
language plpgsql security definer set search_path = public as $$
declare ua text; ub text;
begin
  select u.short_name into ua from profiles p join universities u on u.id = p.university_id where p.id = new.a;
  select u.short_name into ub from profiles p join universities u on u.id = p.university_id where p.id = new.b;
  perform ul_notify(new.a, 'pen_pal', 'You have a pen pal at ' || ub, 'The notebook is with you. Write page 1.', '/notebook/' || new.id);
  perform ul_notify(new.b, 'pen_pal', 'You have a pen pal at ' || ua, 'They''re writing page 1. It''s on its way.', '/notebook/' || new.id);
  return null;
end;
$$;
create trigger notebooks_notify after insert on public.notebooks for each row execute function public.ul_trg_notebooks();

create or replace function public.ul_trg_notebook_pages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.check_status = 'held' then
    perform ul_notify_mods('review', 'A notebook page is waiting for review', 'Held for ' || coalesce(new.check_reason, 'a check'));
  end if;
  return null;
end;
$$;
create trigger notebook_pages_notify after insert on public.notebook_pages for each row execute function public.ul_trg_notebook_pages();

create or replace function public.ul_trg_reports() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform ul_notify_mods('review', 'New report', case when new.table_id is not null then 'An Open Table' else 'A notebook page' end || ' · ' || new.reason);
  return null;
end;
$$;
create trigger reports_notify after insert on public.reports for each row execute function public.ul_trg_reports();

create or replace function public.ul_trg_table_seats() returns trigger
language plpgsql security definer set search_path = public as $$
declare t open_tables;
begin
  select * into t from open_tables where id = new.table_id;
  if t.host <> new.user_id then
    perform ul_notify(t.host, 'table_seat', ul_first_name(new.user_id) || ' took a seat', t.title || ' · ' || t.place, '/campus');
  end if;
  return null;
end;
$$;
create trigger table_seats_notify after insert on public.table_seats for each row execute function public.ul_trg_table_seats();

create or replace function public.ul_trg_open_tables() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'open' and new.status = 'cancelled' then
    perform ul_notify(s.user_id, 'table_cancelled', 'A table was cancelled', new.title || ' · ' || new.place, '/campus')
    from table_seats s where s.table_id = new.id and s.user_id <> new.host;
  end if;
  return null;
end;
$$;
create trigger open_tables_notify after update on public.open_tables for each row execute function public.ul_trg_open_tables();

-- Things that happen with time: tracked so each one is only sent once.
alter table public.notebook_pages
  add column landed_notified boolean not null default false,
  add column reviewed_by uuid references public.profiles(id) on delete set null,
  add column reviewed_at timestamptz;
update public.notebook_pages set landed_notified = true where lands_at <= now();
alter table public.firsts add column comeback_notified boolean not null default false;
alter table public.capsules add column open_notified boolean not null default false;

-- Sends what's pending to Expo's push service through pg_net. Without pg_net
-- (local tests) notifications stay in the inbox only.
create or replace function public.ul_send_pushes() returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  cap int := (select push_daily_cap from app_settings limit 1);
  r record;
  m jsonb;
  msgs jsonb := '[]'::jsonb;
  hdrs constant jsonb := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
  url constant text := 'https://exp.host/--/api/v2/push/send';
begin
  if to_regnamespace('net') is null then return; end if;
  update notifications n set push_state = 'skipped'
    where n.push_state = 'pending'
      and (n.created_at < now() - interval '12 hours' or not exists (select 1 from push_tokens t where t.user_id = n.user_id));
  for r in
    select n.id, n.user_id, n.title, n.body, n.link
    from notifications n join profiles p on p.id = n.user_id join universities u on u.id = p.university_id
    where n.push_state = 'pending' and extract(hour from now() at time zone u.timezone) between 8 and 21
    order by n.created_at limit 400
  loop
    if (select count(*) from notifications x where x.user_id = r.user_id and x.push_state = 'sent' and x.pushed_at > now() - interval '24 hours') >= cap then
      update notifications set push_state = 'skipped' where id = r.id;
      continue;
    end if;
    select jsonb_agg(jsonb_build_object('to', t.token, 'title', r.title, 'body', r.body, 'sound', 'default',
                                        'data', jsonb_build_object('link', r.link)))
      into m from push_tokens t where t.user_id = r.user_id;
    msgs := msgs || coalesce(m, '[]'::jsonb);
    update notifications set push_state = 'sent', pushed_at = now() where id = r.id;
    if jsonb_array_length(msgs) >= 90 then
      execute 'select net.http_post(url := $1, body := $2, headers := $3)' using url, msgs, hdrs;
      msgs := '[]'::jsonb;
    end if;
  end loop;
  if jsonb_array_length(msgs) > 0 then
    execute 'select net.http_post(url := $1, body := $2, headers := $3)' using url, msgs, hdrs;
  end if;
end;
$$;

-- Runs every minute (pg_cron, below).
create or replace function public.ul_tick() returns void
language plpgsql volatile security definer set search_path = public as $$
declare r record; d date;
begin
  -- notebook pages that just landed
  for r in
    select x.id, x.notebook_id, x.page_no, x.author, case when n.a = x.author then n.b else n.a end as reader
    from notebook_pages x join notebooks n on n.id = x.notebook_id
    where not x.landed_notified and x.check_status = 'ok' and x.lands_at <= now() and n.status = 'active'
  loop
    update notebook_pages set landed_notified = true where id = r.id;
    perform ul_notify(r.reader, 'notebook', 'The notebook landed', ul_first_name(r.author) || ' added page ' || r.page_no || '. It''s your turn.', '/notebook/' || r.notebook_id);
  end loop;

  -- comebacks that are due
  for r in select id, owner, title from firsts where comeback_status = 'pending' and comeback_due <= now() and not comeback_notified loop
    update firsts set comeback_notified = true where id = r.id;
    perform ul_notify(r.owner, 'comeback', 'Comeback check-in', r.title || '. How did it go?', '/firsts');
  end loop;

  -- "Dear me" letters that just opened
  for r in select id, owner, title from capsules where opens_at <= now() and not open_notified loop
    update capsules set open_notified = true where id = r.id;
    perform ul_notify(r.owner, 'capsule', 'A letter from an earlier you just opened', r.title, '/capsules');
  end loop;

  -- Open Tables starting within 30 minutes
  for r in select id, title, place from open_tables where status = 'open' and not reminded and starts_at <= now() + interval '30 minutes' and starts_at > now() loop
    update open_tables set reminded = true where id = r.id;
    perform ul_notify(s.user_id, 'table_soon', r.title || ' starts soon', 'At ' || r.place || '. Clink when you get there.', '/campus')
    from table_seats s where s.table_id = r.id;
  end loop;

  -- today's Drop, once per campus
  for r in
    select u.id, u.timezone from universities u where exists (select 1 from profiles p where p.university_id = u.id)
  loop
    d := (now() at time zone r.timezone)::date;
    if not exists (select 1 from drops_sent where university_id = r.id and day = d)
       and (select lands_at from ul_drop_for(r.id, d)) <= now() then
      insert into drops_sent (university_id, day) values (r.id, d);
      insert into notifications (user_id, kind, title, body, link)
      select p.id, 'drop', 'Today''s Drop is here', (select prompt from ul_drop_for(r.id, d)), '/campus'
      from profiles p where p.university_id = r.id;
    end if;
  end loop;

  perform ul_send_pushes();
end;
$$;

-- ── the review queue ────────────────────────────────────────────────────────
create or replace function public.ul_mod_queue()
returns table (kind text, id uuid, created_at timestamptz, reason text, detail text, prompt text, body text,
               author_id uuid, author_name text, author_university text, author_reports int, author_paused boolean,
               notebook_id uuid, table_id uuid, page_id uuid, reporter_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not ul_is_mod() then raise exception 'Reviewers only'; end if;
  return query
    select 'held'::text, x.id, x.sent_at, x.check_reason, null::text, x.prompt, x.body,
           x.author, p.first_name, u.short_name,
           (select count(*)::int from reports r join notebook_pages y on y.id = r.page_id where y.author = x.author),
           p.pen_pals_paused, x.notebook_id, null::uuid, x.id, null::text
    from notebook_pages x join profiles p on p.id = x.author join universities u on u.id = p.university_id
    where x.check_status = 'held'
    union all
    select 'report'::text, r.id, r.created_at, r.reason, r.detail,
           coalesce(x.prompt, t.place), coalesce(x.body, t.title),
           coalesce(x.author, t.host), p.first_name, u.short_name,
           (select count(*)::int from reports r2 left join notebook_pages y on y.id = r2.page_id left join open_tables t2 on t2.id = r2.table_id
             where coalesce(y.author, t2.host) = coalesce(x.author, t.host)),
           p.pen_pals_paused, r.notebook_id, r.table_id, r.page_id, ul_first_name(r.reporter)
    from reports r
    left join notebook_pages x on x.id = r.page_id
    left join open_tables t on t.id = r.table_id
    left join profiles p on p.id = coalesce(x.author, t.host)
    left join universities u on u.id = p.university_id
    where r.status = 'open'
    order by 3;
end;
$$;

-- Release a held page (it lands as normal) or remove it (the notebook goes
-- back to the writer, who's told it didn't send).
create or replace function public.ul_mod_page(p_page uuid, p_release boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
declare x notebook_pages;
begin
  if not ul_is_mod() then raise exception 'Reviewers only'; end if;
  select * into x from notebook_pages where id = p_page and check_status = 'held' for update;
  if x.id is null then return; end if;
  if p_release then
    update notebook_pages set check_status = 'ok', reviewed_by = auth.uid(), reviewed_at = now() where id = x.id;
  else
    update notebook_pages set check_status = 'removed', reviewed_by = auth.uid(), reviewed_at = now() where id = x.id;
    update notebooks set holder = x.author where id = x.notebook_id and status = 'active';
    perform ul_notify(x.author, 'page_removed', 'A page didn''t send',
                      'It broke the notebook rules, so it was taken out. The notebook is back with you.', '/notebook/' || x.notebook_id);
  end if;
end;
$$;

-- A removed page no longer counts: not for turns, not for the page-4 vote.
create or replace function public.ul_notebooks()
returns table (id uuid, status text, why text, other_name text, other_university text, other_country text,
               distance_km int, travel_days int, page_count int, holder_is_me boolean, can_write boolean,
               next_lands_at timestamptz, needs_vote boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.status, n.why, p.first_name, u.short_name, u.country, n.distance_km, n.travel_days,
    (select count(*)::int from notebook_pages x where x.notebook_id = n.id and x.check_status <> 'removed'),
    n.holder = auth.uid(),
    n.status = 'active' and n.holder = auth.uid()
      and coalesce((select x.lands_at <= now() and x.check_status = 'ok' from notebook_pages x
                    where x.notebook_id = n.id and x.check_status <> 'removed' order by x.page_no desc limit 1), true)
      and ((select count(*) from notebook_pages x where x.notebook_id = n.id and x.check_status <> 'removed') < 4
           or (n.a_continue and n.b_continue)),
    (select x.lands_at from notebook_pages x where x.notebook_id = n.id and x.lands_at > now() and x.check_status <> 'removed'
     order by x.page_no desc limit 1),
    n.status = 'active'
      and (select count(*) from notebook_pages x where x.notebook_id = n.id and x.lands_at <= now() and x.check_status = 'ok') >= 4
      and (case when n.a = auth.uid() then n.a_continue else n.b_continue end) is null,
    n.created_at
  from notebooks n
  cross join lateral (select case when n.a = auth.uid() then n.b else n.a end as other) o
  join profiles p on p.id = o.other
  join universities u on u.id = p.university_id
  where auth.uid() in (n.a, n.b)
  order by n.status, n.created_at desc;
$$;

create or replace function public.ul_notebook_send(p_notebook uuid, p_prompt text, p_body text, p_photo text default null)
returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n notebooks;
  last notebook_pages;
  nxt int;
  kept int;
  verdict text;
  other uuid;
  tz text;
  spd int := ul_seconds_per_day();
  lands timestamptz;
  local_ts timestamp;
  target timestamp;
  txt text := trim(coalesce(p_body, ''));
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into n from notebooks where id = p_notebook and me in (a, b) for update;
  if n.id is null then raise exception 'That notebook isn''t yours'; end if;
  if n.status <> 'active' then raise exception 'This notebook is closed'; end if;
  if n.holder <> me then raise exception 'The notebook is with your pen pal right now'; end if;
  select * into last from notebook_pages where notebook_id = n.id and check_status <> 'removed' order by page_no desc limit 1;
  if last.id is not null and last.lands_at > now() then raise exception 'The notebook hasn''t landed yet'; end if;
  nxt := coalesce((select max(page_no) from notebook_pages where notebook_id = n.id), 0) + 1;
  kept := (select count(*) from notebook_pages where notebook_id = n.id and check_status <> 'removed') + 1;
  if kept >= 5 and not (coalesce(n.a_continue, false) and coalesce(n.b_continue, false)) then
    raise exception 'You both need to say "keep writing" first';
  end if;
  if kept <= 4 and p_photo is not null then raise exception 'Photos open up from page 5'; end if;
  if txt = '' then raise exception 'Write something first'; end if;
  if p_photo is not null and split_part(p_photo, '/', 1) <> me::text then raise exception 'That photo isn''t yours'; end if;

  verdict := ul_check_text(txt);
  if verdict like 'blocked:%' then
    raise exception 'Your page has %. Handles, numbers and links stay out of the notebook, so it stays safe for both of you.', split_part(verdict, ':', 2);
  end if;
  other := case when n.a = me then n.b else n.a end;
  select u.timezone into tz from profiles p join universities u on u.id = p.university_id where p.id = other;
  if spd = 86400 then
    local_ts := (now() + make_interval(days => n.travel_days)) at time zone tz;
    target := date_trunc('day', local_ts) + interval '7 hours 30 minutes';
    if target < local_ts then target := target + interval '1 day'; end if;
    lands := target at time zone tz;
  else
    lands := now() + make_interval(secs => n.travel_days * spd);
  end if;

  insert into notebook_pages (notebook_id, page_no, author, prompt, body, photo_path, lands_at, check_status, check_reason)
  values (n.id, nxt, me, left(nullif(trim(coalesce(p_prompt, '')), ''), 120), left(txt, 1200), p_photo, lands,
          case when verdict like 'held:%' then 'held' else 'ok' end,
          case when verdict like 'held:%' then split_part(verdict, ':', 2) end);
  update notebooks set holder = other where id = n.id;
  return lands;
end;
$$;

-- dismiss: nothing wrong. close: close that notebook or cancel that table.
-- pause: pause the writer's pen pals, close their notebooks, cancel their tables.
create or replace function public.ul_mod_report(p_report uuid, p_action text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare r reports; who uuid;
begin
  if not ul_is_mod() then raise exception 'Reviewers only'; end if;
  if p_action not in ('dismiss', 'close', 'pause') then raise exception 'Unknown action'; end if;
  select * into r from reports where id = p_report and status = 'open' for update;
  if r.id is null then return; end if;
  select coalesce((select author from notebook_pages where id = r.page_id), (select host from open_tables where id = r.table_id)) into who;
  if p_action in ('close', 'pause') then
    if r.notebook_id is not null then
      update notebooks set status = 'closed', closed_at = now(), closed_by = auth.uid() where id = r.notebook_id and status = 'active';
    end if;
    if r.table_id is not null then update open_tables set status = 'cancelled' where id = r.table_id and status = 'open'; end if;
  end if;
  if p_action = 'pause' and who is not null then
    update profiles set pen_pals_paused = true where id = who;
    update pen_pal_promises set looking = false where user_id = who;
    update notebooks set status = 'closed', closed_at = now(), closed_by = auth.uid() where status = 'active' and who in (a, b);
    update open_tables set status = 'cancelled' where host = who and status = 'open' and starts_at > now();
  end if;
  update reports set status = case when p_action = 'dismiss' then 'dismissed' else 'actioned' end,
                     action = p_action, decided_by = auth.uid(), decided_at = now()
    where id = r.id;
end;
$$;

create or replace function public.ul_mod_unpause(p_user uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not ul_is_mod() then raise exception 'Reviewers only'; end if;
  update profiles set pen_pals_paused = false where id = p_user;
end;
$$;

-- Everything the app needs to know about me in one call.
create or replace function public.ul_me()
returns table (age_mode text, age_status text, is_adult boolean, adult_ok boolean, is_mod boolean, pen_pals_paused boolean, unread int)
language sql stable security definer set search_path = public as $$
  select s.age_check_mode, p.age_status, p.is_adult, ul_adult_ok(p.id), ul_is_mod(), p.pen_pals_paused,
         (select count(*)::int from notifications n where n.user_id = p.id and n.read_at is null)
  from profiles p, app_settings s where p.id = auth.uid();
$$;

-- ── the minute tick ─────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('ul-tick', '* * * * *', 'select public.ul_tick()');
  end if;
end $$;

-- ── function grants ─────────────────────────────────────────────────────────
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.proname like 'ul\_%'
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    -- Internal: only the database itself calls these.
    if f.proname in ('ul_notify', 'ul_notify_mods', 'ul_tick', 'ul_send_pushes', 'ul_first_name', 'ul_table_blocked')
       or f.proname like 'ul\_trg\_%' then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
