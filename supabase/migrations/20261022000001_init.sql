-- University Life: the whole schema, from scratch.
--
-- SAFETY IS THE SHAPE:
--   * Every table has RLS on. Anything that touches another student (friends,
--     Both sides, Us, pen pal notebooks) goes through a security-definer
--     function that does the checks; those tables have no write policies.
--   * Nobody can be searched for. Friends join by private code only.
--   * Contact across campuses is 18+ only.
--   * Notebook pages are checked on the server: contact details are refused,
--     scam and sexual wording is held for a person to review.
--
-- Testing knobs live in app_settings (one row):
--   seconds_per_day   86400 in production. Set it to 60 and a notebook "day"
--                     of travel (and a comeback's two weeks) passes in minutes.
--   require_uni_email false while testing. True makes sign-up check the email
--                     domain against the chosen university.

-- ── settings ────────────────────────────────────────────────────────────────
create table public.app_settings (
  id                boolean primary key default true check (id),
  seconds_per_day   int not null default 86400 check (seconds_per_day between 1 and 86400),
  require_uni_email boolean not null default false,
  comeback_days     int not null default 14 check (comeback_days between 1 and 90)
);
insert into public.app_settings default values;
alter table public.app_settings enable row level security;
create policy app_settings_read on public.app_settings for select to authenticated using (true);

create or replace function public.ul_seconds_per_day() returns int
language sql stable security definer set search_path = public as $$
  select seconds_per_day from app_settings limit 1;
$$;

-- ── universities ────────────────────────────────────────────────────────────
create table public.universities (
  id            text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name          text not null,
  short_name    text not null,
  city          text not null,
  country       text not null,
  country_code  char(2) not null,
  lat           double precision not null,
  lon           double precision not null,
  timezone      text not null,
  email_domains text[] not null default '{}'
);
alter table public.universities enable row level security;
create policy universities_read on public.universities for select to anon, authenticated using (true);

-- Great-circle distance in km.
create or replace function public.ul_km(lat1 float8, lon1 float8, lat2 float8, lon2 float8) returns int
language sql immutable as $$
  select round(2 * 6371 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)
  )))::int;
$$;

-- ── profiles ────────────────────────────────────────────────────────────────
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  first_name    text not null check (char_length(first_name) between 1 and 40),
  university_id text not null references public.universities(id),
  year_of_study int not null default 1 check (year_of_study between 1 and 8),
  -- Self-declared at sign-up for now. Production needs a real age check
  -- (face estimate + ID fallback) before anything cross-campus.
  is_adult      boolean not null default false,
  gender        text not null default 'undisclosed' check (gender in ('woman', 'man', 'nonbinary', 'undisclosed')),
  cover_color   text not null default '#4A0F1A' check (cover_color ~ '^#[0-9A-Fa-f]{6}$'),
  book_title    text check (book_title is null or char_length(book_title) <= 40),
  off_card      text check (off_card in ('stayer', 'wanderer', 'apprentice', 'scholar', 'novice')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy profiles_own_read on public.profiles for select using (auth.uid() = id);
-- Cosmetic fields only; name, university and age go through ul_save_profile.
create policy profiles_own_update on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
revoke update on public.profiles from authenticated;
grant update (cover_color, book_title, off_card, updated_at) on public.profiles to authenticated;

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
        year_of_study = excluded.year_of_study, is_adult = excluded.is_adult,
        gender = excluded.gender, updated_at = now();
end;
$$;

-- ── friends by code (the 0070 design, carried over) ─────────────────────────
create table public.friend_codes (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  code       text not null unique check (code ~ '^[A-Z2-9]{8}$'),
  created_at timestamptz not null default now()
);
alter table public.friend_codes enable row level security;
create policy friend_codes_own on public.friend_codes for select using (auth.uid() = user_id);

create table public.friendships (
  id           uuid primary key default gen_random_uuid(),
  requester    uuid not null references public.profiles(id) on delete cascade,
  addressee    uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (requester <> addressee)
);
create unique index friendships_pair_idx on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee_idx on public.friendships (addressee, status);
alter table public.friendships enable row level security;
create policy friendships_mine on public.friendships for select using (auth.uid() in (requester, addressee));

create table public.blocks (
  blocker    uuid not null references public.profiles(id) on delete cascade,
  blocked    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked_idx on public.blocks (blocked);
alter table public.blocks enable row level security;
create policy blocks_mine on public.blocks for select using (auth.uid() = blocker);

create or replace function public.ul_is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function public.ul_are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted' and least(requester, addressee) = least(a, b) and greatest(requester, addressee) = greatest(a, b)
  ) and not ul_is_blocked(a, b);
$$;

-- Students on different campuses may only connect when both are adults.
create or replace function public.ul_may_connect(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select pa.university_id = pb.university_id or (pa.is_adult and pb.is_adult)
  from profiles pa, profiles pb where pa.id = a and pb.id = b;
$$;

create or replace function public.ul_new_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I
  bytes bytea;
  c text;
begin
  loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := '';
    for i in 0..7 loop
      c := c || substr(alphabet, 1 + (get_byte(bytes, i) % 32), 1);
    end loop;
    exit when not exists (select 1 from friend_codes where code = c);
  end loop;
  return c;
end;
$$;

create or replace function public.ul_my_friend_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); c text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from profiles where id = me) then raise exception 'Finish setting up your book first'; end if;
  select code into c from friend_codes where user_id = me;
  if c is null then
    insert into friend_codes (user_id, code) values (me, ul_new_code()) on conflict (user_id) do nothing;
    select code into c from friend_codes where user_id = me;
  end if;
  return c;
end;
$$;

create or replace function public.ul_reset_friend_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); c text := ul_new_code();
begin
  if me is null then raise exception 'Sign in first'; end if;
  insert into friend_codes (user_id, code) values (me, c)
    on conflict (user_id) do update set code = excluded.code, created_at = now();
  return c;
end;
$$;

create or replace function public.ul_clean_code(p text) returns text
language sql immutable as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')); $$;

-- Who a code belongs to: first name and university only.
create or replace function public.ul_lookup_code(p_code text)
returns table (name text, university text, already text)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; f friendships;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select user_id into them from friend_codes where code = ul_clean_code(p_code);
  if them is null or them = me or ul_is_blocked(me, them) then return; end if;
  select * into f from friendships
    where least(requester, addressee) = least(me, them) and greatest(requester, addressee) = greatest(me, them);
  return query select p.first_name, u.short_name,
    case
      when f.id is null then null
      when f.status = 'accepted' then 'friends'
      when f.requester = me then 'sent'
      when f.status = 'pending' then 'incoming'
      else null
    end
  from profiles p join universities u on u.id = p.university_id where p.id = them;
end;
$$;

-- 'friends' (they had already asked you) or 'sent'. A recent no also says
-- 'sent': a no is never announced.
create or replace function public.ul_request_friend(p_code text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; f friendships;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select user_id into them from friend_codes where code = ul_clean_code(p_code);
  if them is null or ul_is_blocked(me, them) then raise exception 'No one has that code'; end if;
  if them = me then raise exception 'That''s your own code'; end if;
  if not ul_may_connect(me, them) then raise exception 'Friends on other campuses are 18+ only'; end if;

  select * into f from friendships
    where least(requester, addressee) = least(me, them) and greatest(requester, addressee) = greatest(me, them)
    for update;
  if f.id is not null then
    if f.status = 'accepted' then return 'friends'; end if;
    if f.status = 'pending' and f.addressee = me then
      update friendships set status = 'accepted', responded_at = now() where id = f.id;
      return 'friends';
    end if;
    if f.status = 'pending' then return 'sent'; end if;
    if f.responded_at > now() - interval '30 days' then return 'sent'; end if;
    delete from friendships where id = f.id;
  end if;

  if (select count(*) from friendships where requester = me and status = 'pending') >= 20 then
    raise exception 'You have 20 requests waiting already. Give them time';
  end if;
  if (select count(*) from friendships where requester = me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'That''s a lot of requests for one day. Try again tomorrow';
  end if;
  insert into friendships (requester, addressee) values (me, them);
  return 'sent';
end;
$$;

create or replace function public.ul_respond_friend(p_id uuid, p_accept boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update friendships
    set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now()
    where id = p_id and addressee = auth.uid() and status = 'pending';
end;
$$;

create or replace function public.ul_remove_friend(p_other uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  delete from friendships
    where least(requester, addressee) = least(me, p_other) and greatest(requester, addressee) = greatest(me, p_other)
      and (status <> 'declined' or requester = me);
end;
$$;

create or replace function public.ul_block(p_other uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_other = me then return; end if;
  insert into blocks (blocker, blocked) values (me, p_other) on conflict do nothing;
  delete from friendships
    where least(requester, addressee) = least(me, p_other) and greatest(requester, addressee) = greatest(me, p_other);
  update couple_books set status = 'archived', archived_at = now()
    where status in ('pending', 'active') and least(a, b) = least(me, p_other) and greatest(a, b) = greatest(me, p_other);
  update notebooks set status = 'closed', closed_at = now(), closed_by = me
    where status = 'active' and least(a, b) = least(me, p_other) and greatest(a, b) = greatest(me, p_other);
end;
$$;

-- Everyone on my list: friends, requests both ways, and people I've blocked.
create or replace function public.ul_friends()
returns table (friendship_id uuid, other_id uuid, name text, university text, year_of_study int, state text, since timestamptz)
language sql stable security definer set search_path = public as $$
  select f.id, o.other, p.first_name, u.short_name, p.year_of_study,
    case
      when f.status = 'accepted' then 'friend'
      when f.requester = auth.uid() then 'sent'
      else 'incoming'
    end,
    coalesce(f.responded_at, f.created_at)
  from friendships f
  cross join lateral (select case when f.requester = auth.uid() then f.addressee else f.requester end as other) o
  join profiles p on p.id = o.other
  join universities u on u.id = p.university_id
  where auth.uid() in (f.requester, f.addressee)
    and not (f.status = 'declined' and f.addressee = auth.uid())
    and not ul_is_blocked(f.requester, f.addressee)
  union all
  select null, b.blocked, p.first_name, u.short_name, p.year_of_study, 'blocked', b.created_at
  from blocks b join profiles p on p.id = b.blocked join universities u on u.id = p.university_id
  where b.blocker = auth.uid();
$$;

-- What I keep about a friend: how we met, inside jokes. Mine alone.
create table public.friend_notes (
  owner        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  friend       uuid not null references public.profiles(id) on delete cascade,
  how_we_met   text check (char_length(how_we_met) <= 280),
  met_at       text check (char_length(met_at) <= 80),
  inside_jokes text[] not null default '{}',
  updated_at   timestamptz not null default now(),
  primary key (owner, friend)
);
alter table public.friend_notes enable row level security;
create policy friend_notes_own on public.friend_notes for all using (auth.uid() = owner) with check (auth.uid() = owner);

-- ── the journal ─────────────────────────────────────────────────────────────
create table public.journal_pages (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day         date not null,
  mood        text check (mood in ('buzzing', 'happy', 'chill', 'tired', 'meh', 'rough')),
  prompt      text check (char_length(prompt) <= 120),
  body        text not null default '' check (char_length(body) <= 4000),
  song_title  text check (char_length(song_title) <= 120),
  song_artist text check (char_length(song_artist) <= 120),
  photo_path  text check (char_length(photo_path) <= 200),
  high        text check (char_length(high) <= 140),
  low         text check (char_length(low) <= 140),
  funny       text check (char_length(funny) <= 140),
  is_private  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner, day)
);
create index journal_pages_owner_day_idx on public.journal_pages (owner, day desc);
alter table public.journal_pages enable row level security;

create table public.page_people (
  page_id uuid not null references public.journal_pages(id) on delete cascade,
  person  uuid not null references public.profiles(id) on delete cascade,
  primary key (page_id, person)
);
alter table public.page_people enable row level security;

create or replace function public.ul_owns_page(p_page uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from journal_pages where id = p_page and owner = auth.uid());
$$;

create or replace function public.ul_tagged_on(p_page uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from page_people where page_id = p_page and person = auth.uid());
$$;

-- Private until shared, and then only with friends who are in the page.
create policy journal_pages_read on public.journal_pages for select using (
  owner = auth.uid() or (not is_private and ul_tagged_on(id) and ul_are_friends(owner, auth.uid()))
);
create policy journal_pages_insert on public.journal_pages for insert with check (owner = auth.uid());
create policy journal_pages_update on public.journal_pages for update using (owner = auth.uid()) with check (owner = auth.uid());
create policy journal_pages_delete on public.journal_pages for delete using (owner = auth.uid());

create policy page_people_read on public.page_people for select using (ul_owns_page(page_id) or person = auth.uid());
create policy page_people_insert on public.page_people for insert with check (ul_owns_page(page_id) and ul_are_friends(auth.uid(), person));
create policy page_people_delete on public.page_people for delete using (ul_owns_page(page_id));

-- Sealed letters to a later you ("Dear me, I just arrived").
create table public.capsules (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title      text not null default 'Dear me' check (char_length(title) <= 80),
  body       text not null check (char_length(body) between 1 and 4000),
  opens_at   timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.capsules enable row level security;
create policy capsules_insert on public.capsules for insert with check (owner = auth.uid());
create policy capsules_delete on public.capsules for delete using (owner = auth.uid());

-- The seal holds on the server: the body only comes back once it opens.
create or replace function public.ul_capsules()
returns table (id uuid, title text, body text, opens_at timestamptz, created_at timestamptz, is_open boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, case when c.opens_at <= now() then c.body end, c.opens_at, c.created_at, c.opens_at <= now()
  from capsules c where c.owner = auth.uid() order by c.opens_at;
$$;

-- ── firsts (stamps) ─────────────────────────────────────────────────────────
create table public.firsts (
  id              uuid primary key default gen_random_uuid(),
  owner           uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  catalog_key     text check (char_length(catalog_key) <= 60),
  title           text not null check (char_length(title) between 1 and 80),
  note            text check (char_length(note) <= 280),
  category        text not null default 'uni' check (category in ('uni', 'people', 'brave', 'career', 'rough', 'home', 'custom')),
  ink             text not null default 'blue' check (ink in ('blue', 'pink', 'yellow', 'mint', 'tangerine', 'grape', 'grey', 'gold')),
  happened_on     date not null default current_date,
  locked          boolean not null default false,
  friend_id       uuid references public.profiles(id) on delete set null,
  next_step       text check (char_length(next_step) <= 140),
  comeback_due    timestamptz,
  comeback_status text check (comeback_status in ('pending', 'turned', 'still')),
  comeback_note   text check (char_length(comeback_note) <= 280),
  comeback_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index firsts_owner_idx on public.firsts (owner, happened_on desc);
create index firsts_catalog_idx on public.firsts (catalog_key, created_at) where category = 'rough';
alter table public.firsts enable row level security;
create policy firsts_own on public.firsts for all using (owner = auth.uid()) with check (owner = auth.uid());

-- A grey stamp comes back after comeback_days (scaled by seconds_per_day).
create or replace function public.ul_firsts_comeback() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ink = 'grey' and tg_op = 'INSERT' then
    new.comeback_due := now() + make_interval(secs => (select comeback_days * seconds_per_day from app_settings limit 1));
    new.comeback_status := 'pending';
  end if;
  return new;
end;
$$;
create trigger firsts_comeback before insert on public.firsts for each row execute function public.ul_firsts_comeback();

-- Same Boat: how many students stamped this rough day in the last 7 days.
-- Null below 5, so no number ever describes a handful of people.
create or replace function public.ul_same_boat(p_key text) returns int
language sql stable security definer set search_path = public as $$
  select case when n >= 5 then n end from (
    select count(distinct owner)::int n from firsts
    where catalog_key = p_key and category = 'rough' and created_at > now() - interval '7 days'
  ) t;
$$;

-- The Break List.
create table public.break_items (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 100),
  done_at    timestamptz,
  created_at timestamptz not null default now()
);
alter table public.break_items enable row level security;
create policy break_items_own on public.break_items for all using (owner = auth.uid()) with check (owner = auth.uid());

-- ── Both sides ──────────────────────────────────────────────────────────────
-- Two friends write the same night. Neither sees the other's side until both
-- have written. RPC-only: the table has no policies.
create table public.both_sides (
  id          uuid primary key default gen_random_uuid(),
  a           uuid not null references public.profiles(id) on delete cascade,
  b           uuid not null references public.profiles(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),
  happened_on date not null default current_date,
  a_text      text check (char_length(a_text) <= 1500),
  b_text      text check (char_length(b_text) <= 1500),
  a_at        timestamptz,
  b_at        timestamptz,
  created_at  timestamptz not null default now(),
  check (a <> b)
);
alter table public.both_sides enable row level security;

create or replace function public.ul_both_sides_create(p_friend uuid, p_title text, p_day date) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); new_id uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not ul_are_friends(me, p_friend) then raise exception 'Both sides is for friends'; end if;
  if nullif(trim(coalesce(p_title, '')), '') is null then raise exception 'Name the night first'; end if;
  insert into both_sides (a, b, title, happened_on) values (me, p_friend, left(trim(p_title), 80), coalesce(p_day, current_date))
    returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.ul_both_sides_write(p_id uuid, p_text text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := left(trim(coalesce(p_text, '')), 1500);
begin
  if me is null then raise exception 'Sign in first'; end if;
  if t = '' then raise exception 'Write your side first'; end if;
  update both_sides set a_text = t, a_at = now() where id = p_id and a = me;
  update both_sides set b_text = t, b_at = now() where id = p_id and b = me;
end;
$$;

create or replace function public.ul_both_sides()
returns table (id uuid, other_id uuid, other_name text, title text, happened_on date,
               my_text text, their_text text, i_wrote boolean, they_wrote boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, o.other, p.first_name, s.title, s.happened_on,
    case when s.a = auth.uid() then s.a_text else s.b_text end,
    case when s.a_text is not null and s.b_text is not null
         then case when s.a = auth.uid() then s.b_text else s.a_text end end,
    case when s.a = auth.uid() then s.a_text is not null else s.b_text is not null end,
    case when s.a = auth.uid() then s.b_text is not null else s.a_text is not null end,
    s.created_at
  from both_sides s
  cross join lateral (select case when s.a = auth.uid() then s.b else s.a end as other) o
  join profiles p on p.id = o.other
  where auth.uid() in (s.a, s.b) and not ul_is_blocked(s.a, s.b)
  order by s.happened_on desc, s.created_at desc;
$$;

-- ── Us ──────────────────────────────────────────────────────────────────────
-- A shared book for two friends who are dating. Two yeses to open it.
-- Archiving puts it away for both; nothing is sent or announced.
create table public.couple_books (
  id           uuid primary key default gen_random_uuid(),
  a            uuid not null references public.profiles(id) on delete cascade,
  b            uuid not null references public.profiles(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'active', 'declined', 'archived')),
  started_on   date not null default current_date,
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  archived_at  timestamptz,
  check (a <> b)
);
create unique index couple_books_one_open_a on public.couple_books (a) where status in ('pending', 'active');
create unique index couple_books_one_open_b on public.couple_books (b) where status in ('pending', 'active');
alter table public.couple_books enable row level security;
create policy couple_books_mine on public.couple_books for select using (auth.uid() in (a, b));

create or replace function public.ul_in_book(p_book uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from couple_books where id = p_book and status = 'active' and auth.uid() in (a, b));
$$;

create table public.couple_firsts (
  id          uuid primary key default gen_random_uuid(),
  book_id     uuid not null references public.couple_books(id) on delete cascade,
  added_by    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  note        text check (char_length(note) <= 280),
  happened_on date not null default current_date,
  created_at  timestamptz not null default now()
);
alter table public.couple_firsts enable row level security;
create policy couple_firsts_read on public.couple_firsts for select using (ul_in_book(book_id));
create policy couple_firsts_insert on public.couple_firsts for insert with check (ul_in_book(book_id) and added_by = auth.uid());
create policy couple_firsts_delete on public.couple_firsts for delete using (ul_in_book(book_id) and added_by = auth.uid());

-- "Open when…" letters. RPC-only so the body stays sealed until opened.
create table public.open_when_letters (
  id         uuid primary key default gen_random_uuid(),
  book_id    uuid not null references public.couple_books(id) on delete cascade,
  author     uuid not null references public.profiles(id) on delete cascade,
  label      text not null check (char_length(label) between 1 and 60),
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  opened_at  timestamptz
);
alter table public.open_when_letters enable row level security;

create or replace function public.ul_us_request(p_friend uuid) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); new_id uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not ul_are_friends(me, p_friend) then raise exception 'You can only start a book with a friend'; end if;
  if exists (select 1 from couple_books where status in ('pending', 'active') and (me in (a, b) or p_friend in (a, b))) then
    raise exception 'One of you already has a shared book open';
  end if;
  insert into couple_books (a, b, requested_by) values (me, p_friend, me) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.ul_us_respond(p_id uuid, p_accept boolean, p_started_on date default null) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update couple_books
    set status = case when p_accept then 'active' else 'declined' end,
        started_on = coalesce(p_started_on, started_on), responded_at = now()
    where id = p_id and status = 'pending' and b = auth.uid();
end;
$$;

create or replace function public.ul_us_set_start(p_id uuid, p_started_on date) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  update couple_books set started_on = p_started_on where id = p_id and status = 'active' and auth.uid() in (a, b);
end;
$$;

create or replace function public.ul_us_archive(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  update couple_books set status = 'archived', archived_at = now()
    where id = p_id and status in ('pending', 'active') and auth.uid() in (a, b);
end;
$$;

create or replace function public.ul_us()
returns table (id uuid, status text, partner_id uuid, partner_name text, i_requested boolean, started_on date, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.status, o.other, p.first_name, c.requested_by = auth.uid(), c.started_on, c.created_at
  from couple_books c
  cross join lateral (select case when c.a = auth.uid() then c.b else c.a end as other) o
  join profiles p on p.id = o.other
  where auth.uid() in (c.a, c.b) and c.status in ('pending', 'active')
  limit 1;
$$;

create or replace function public.ul_us_write_letter(p_book uuid, p_label text, p_body text) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare new_id uuid;
begin
  if not ul_in_book(p_book) then raise exception 'Open your shared book first'; end if;
  insert into open_when_letters (book_id, author, label, body)
    values (p_book, auth.uid(), left(trim(p_label), 60), left(trim(p_body), 2000)) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.ul_us_open_letter(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  update open_when_letters l set opened_at = coalesce(opened_at, now())
    where l.id = p_id and l.author <> auth.uid() and ul_in_book(l.book_id);
end;
$$;

create or replace function public.ul_us_letters(p_book uuid)
returns table (id uuid, label text, body text, mine boolean, opened_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.label, case when l.author = auth.uid() or l.opened_at is not null then l.body end,
         l.author = auth.uid(), l.opened_at, l.created_at
  from open_when_letters l
  where l.book_id = p_book and ul_in_book(p_book)
  order by l.created_at desc;
$$;

-- ── The Travelling Notebook ─────────────────────────────────────────────────
create table public.pen_pal_promises (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  why         text not null check (why in ('language', 'course', 'break', 'city', 'firstyears')),
  match_pref  text not null default 'anyone' check (match_pref in ('anyone', 'same_gender')),
  looking     boolean not null default true,
  promised_at timestamptz not null default now()
);
alter table public.pen_pal_promises enable row level security;
create policy pen_pal_promises_own on public.pen_pal_promises for select using (auth.uid() = user_id);

create table public.notebooks (
  id          uuid primary key default gen_random_uuid(),
  a           uuid not null references public.profiles(id) on delete cascade,
  b           uuid not null references public.profiles(id) on delete cascade,
  why         text not null,
  holder      uuid not null references public.profiles(id) on delete cascade,
  status      text not null default 'active' check (status in ('active', 'closed')),
  distance_km int not null,
  travel_days int not null check (travel_days between 1 and 7),
  a_continue  boolean,
  b_continue  boolean,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz,
  closed_by   uuid,
  check (a <> b)
);
-- A pair is never matched twice, whatever happened the first time.
create unique index notebooks_pair_idx on public.notebooks (least(a, b), greatest(a, b));
alter table public.notebooks enable row level security;

create table public.notebook_pages (
  id           uuid primary key default gen_random_uuid(),
  notebook_id  uuid not null references public.notebooks(id) on delete cascade,
  page_no      int not null check (page_no >= 1),
  author       uuid not null references public.profiles(id) on delete cascade,
  prompt       text check (char_length(prompt) <= 120),
  body         text not null check (char_length(body) between 1 and 1200),
  photo_path   text check (char_length(photo_path) <= 200),
  sent_at      timestamptz not null default now(),
  lands_at     timestamptz not null,
  check_status text not null default 'ok' check (check_status in ('ok', 'held', 'removed')),
  check_reason text,
  unique (notebook_id, page_no)
);
alter table public.notebook_pages enable row level security;

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter    uuid not null references public.profiles(id) on delete cascade,
  page_id     uuid references public.notebook_pages(id) on delete set null,
  notebook_id uuid references public.notebooks(id) on delete set null,
  reason      text not null check (reason in ('bothers_me', 'contact', 'sexual', 'hostile', 'scam', 'other')),
  detail      text check (char_length(detail) <= 500),
  status      text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at  timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy reports_own_read on public.reports for select using (auth.uid() = reporter);

create table public.hidden_pages (
  user_id uuid not null references public.profiles(id) on delete cascade,
  page_id uuid not null references public.notebook_pages(id) on delete cascade,
  primary key (user_id, page_id)
);
alter table public.hidden_pages enable row level security;

-- The words check. 'blocked:<reason>' refuses to send; 'held:<reason>' sends
-- but holds the page for a person before it lands; 'ok' otherwise. The app
-- runs the same contact rules as you type (src/lib/safety.ts).
create or replace function public.ul_check_text(p text) returns text
language plpgsql immutable as $$
declare t text := lower(coalesce(p, ''));
begin
  if t ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then return 'blocked:an email address'; end if;
  if t ~ '(^|[^a-z0-9])@[a-z0-9_.]{2,}' then return 'blocked:a handle'; end if;
  if t ~ '(https?://|www\.|[a-z0-9-]+\.(com|net|org|io|me|ly|gg|co|app|link)(\M|/))' then return 'blocked:a link'; end if;
  if t ~ '\+?[0-9][0-9 ().-]{7,}[0-9]' then return 'blocked:a phone number'; end if;
  if t ~ '\m(snap ?chat|snap|insta|instagram|ig|whats ?app|telegram|discord|wechat|kik|signal|tiktok|facebook|messenger|line id|dm me|add me|text me)\M' then
    return 'blocked:a way to move to another app';
  end if;
  if t ~ '\m(money|cash|bank|paypal|venmo|cash ?app|crypto|bitcoin|btc|usdt|gift ?cards?|western union|wire transfer|invest|investment|loan|send me \$?[0-9])' then
    return 'held:money';
  end if;
  if t ~ '\m(nudes?|sexy|sex|horny|naked|onlyfans|send pics)\M' then return 'held:sexual'; end if;
  if t ~ '\m(kill yourself|kys|stupid bitch|retard)\M' then return 'held:hostile'; end if;
  return 'ok';
end;
$$;

create or replace function public.ul_pen_pal_promise(p_why text, p_pref text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from profiles where id = me and is_adult) then
    raise exception 'Pen pals are for students who are 18 or over';
  end if;
  insert into pen_pal_promises (user_id, why, match_pref, looking) values (me, p_why, coalesce(p_pref, 'anyone'), true)
    on conflict (user_id) do update set why = excluded.why, match_pref = excluded.match_pref, looking = true;
end;
$$;

-- Matches me with someone else who's looking: another university, both
-- adults, never blocked, never matched before, under 3 open notebooks each.
-- Same why first. Returns the new notebook, or null if nobody's waiting yet
-- (I stay in the queue and the next person to look finds me).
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
  if not my.is_adult then raise exception 'Pen pals are for students who are 18 or over'; end if;
  if (select count(*) from notebooks where status = 'active' and me in (a, b)) >= 3 then
    raise exception 'You have 3 notebooks going already';
  end if;
  update pen_pal_promises set looking = true where user_id = me;

  select pp.user_id into them
  from pen_pal_promises pp
  join profiles p on p.id = pp.user_id
  where pp.looking and pp.user_id <> me
    and p.is_adult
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

  -- The one who was waiting gets to write page 1.
  insert into notebooks (a, b, why, holder, distance_km, travel_days)
  values (them, me, mine.why, them, km, greatest(1, least(7, ceil(km / 4000.0)::int)))
  returning id into new_id;
  update pen_pal_promises set looking = false where user_id in (me, them);
  return new_id;
end;
$$;

create or replace function public.ul_notebooks()
returns table (id uuid, status text, why text, other_name text, other_university text, other_country text,
               distance_km int, travel_days int, page_count int, holder_is_me boolean, can_write boolean,
               next_lands_at timestamptz, needs_vote boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.status, n.why, p.first_name, u.short_name, u.country, n.distance_km, n.travel_days,
    (select count(*)::int from notebook_pages x where x.notebook_id = n.id),
    n.holder = auth.uid(),
    n.status = 'active' and n.holder = auth.uid()
      and coalesce((select x.lands_at <= now() and x.check_status = 'ok' from notebook_pages x
                    where x.notebook_id = n.id order by x.page_no desc limit 1), true)
      and ((select count(*) from notebook_pages x where x.notebook_id = n.id) < 4 or (n.a_continue and n.b_continue)),
    (select x.lands_at from notebook_pages x where x.notebook_id = n.id and x.lands_at > now()
     order by x.page_no desc limit 1),
    n.status = 'active'
      and (select count(*) from notebook_pages x where x.notebook_id = n.id and x.lands_at <= now()) >= 4
      and (case when n.a = auth.uid() then n.a_continue else n.b_continue end) is null,
    n.created_at
  from notebooks n
  cross join lateral (select case when n.a = auth.uid() then n.b else n.a end as other) o
  join profiles p on p.id = o.other
  join universities u on u.id = p.university_id
  where auth.uid() in (n.a, n.b)
  order by n.status, n.created_at desc;
$$;

-- Pages I can see: my own (with their check status), and theirs once landed
-- and cleared. Pages I reported are gone for me.
create or replace function public.ul_notebook_pages(p_notebook uuid)
returns table (id uuid, page_no int, mine boolean, author_name text, prompt text, body text, photo_path text,
               sent_at timestamptz, lands_at timestamptz, landed boolean, check_status text)
language sql stable security definer set search_path = public as $$
  select x.id, x.page_no, x.author = auth.uid(), p.first_name, x.prompt, x.body, x.photo_path,
         x.sent_at, x.lands_at, x.lands_at <= now(), x.check_status
  from notebook_pages x
  join notebooks n on n.id = x.notebook_id
  join profiles p on p.id = x.author
  where x.notebook_id = p_notebook and auth.uid() in (n.a, n.b)
    and (x.author = auth.uid() or (x.lands_at <= now() and x.check_status = 'ok'))
    and not exists (select 1 from hidden_pages h where h.user_id = auth.uid() and h.page_id = x.id)
  order by x.page_no;
$$;

create or replace function public.ul_notebook_send(p_notebook uuid, p_prompt text, p_body text, p_photo text default null)
returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n notebooks;
  last notebook_pages;
  nxt int;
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
  select * into last from notebook_pages where notebook_id = n.id order by page_no desc limit 1;
  if last.id is not null and last.lands_at > now() then raise exception 'The notebook hasn''t landed yet'; end if;
  nxt := coalesce(last.page_no, 0) + 1;
  if nxt >= 5 and not (coalesce(n.a_continue, false) and coalesce(n.b_continue, false)) then
    raise exception 'You both need to say "keep writing" first';
  end if;
  if nxt <= 4 and p_photo is not null then raise exception 'Photos open up from page 5'; end if;
  if txt = '' then raise exception 'Write something first'; end if;
  if p_photo is not null and split_part(p_photo, '/', 1) <> me::text then raise exception 'That photo isn''t yours'; end if;

  verdict := ul_check_text(txt);
  if verdict like 'blocked:%' then
    raise exception 'Your page has %. Handles, numbers and links stay out of the notebook, so it stays safe for both of you.', split_part(verdict, ':', 2);
  end if;
  other := case when n.a = me then n.b else n.a end;
  select u.timezone into tz from profiles p join universities u on u.id = p.university_id where p.id = other;
  if spd = 86400 then
    -- Real time: travel the days, then land at the next 7:30 AM where they are.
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

-- After page 4 each of you answers "keep writing?" privately. A no closes it
-- kindly; the other person is matched again.
create or replace function public.ul_notebook_vote(p_notebook uuid, p_keep boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); n notebooks;
begin
  select * into n from notebooks where id = p_notebook and me in (a, b) and status = 'active' for update;
  if n.id is null then return; end if;
  if p_keep then
    update notebooks set a_continue = case when a = me then true else a_continue end,
                         b_continue = case when b = me then true else b_continue end
      where id = n.id;
  else
    update notebooks set status = 'closed', closed_at = now(), closed_by = me where id = n.id;
    update pen_pal_promises set looking = true where user_id = case when n.a = me then n.b else n.a end;
  end if;
end;
$$;

create or replace function public.ul_notebook_close(p_notebook uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); n notebooks;
begin
  select * into n from notebooks where id = p_notebook and me in (a, b) and status = 'active' for update;
  if n.id is null then return; end if;
  update notebooks set status = 'closed', closed_at = now(), closed_by = me where id = n.id;
  update pen_pal_promises set looking = true where user_id = case when n.a = me then n.b else n.a end;
end;
$$;

-- "Does this bother you?" One tap hides the page for me and files a report.
create or replace function public.ul_report_page(p_page uuid, p_reason text, p_detail text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); nb uuid;
begin
  select x.notebook_id into nb from notebook_pages x join notebooks n on n.id = x.notebook_id
    where x.id = p_page and me in (n.a, n.b) and x.author <> me;
  if nb is null then raise exception 'You can only report a page you were sent'; end if;
  insert into reports (reporter, page_id, notebook_id, reason, detail) values (me, p_page, nb, p_reason, left(p_detail, 500));
  insert into hidden_pages (user_id, page_id) values (me, p_page) on conflict do nothing;
end;
$$;

-- ── photos ──────────────────────────────────────────────────────────────────
-- Private bucket; path <auth.uid()>/<file>. A photo is readable by its owner,
-- by a friend tagged on a shared journal page that uses it, and by a pen pal
-- once the notebook page carrying it has landed and cleared.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.ul_can_read_photo(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(p_name, '/', 1) = auth.uid()::text
    or exists (
      select 1 from journal_pages j join page_people pp on pp.page_id = j.id
      where j.photo_path = p_name and not j.is_private and pp.person = auth.uid()
        and ul_are_friends(j.owner, auth.uid())
    )
    or exists (
      select 1 from notebook_pages x join notebooks n on n.id = x.notebook_id
      where x.photo_path = p_name and auth.uid() in (n.a, n.b) and x.lands_at <= now() and x.check_status = 'ok'
    );
$$;

create policy "photos read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.ul_can_read_photo(name));
create policy "photos upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ── function grants ─────────────────────────────────────────────────────────
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.proname like 'ul\_%'
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
