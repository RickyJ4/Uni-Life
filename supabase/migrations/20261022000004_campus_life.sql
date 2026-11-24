-- University Life, the rest of the campus canvas: the campus map (hidden spots
-- and margins), the flat book, the Long Table, twin campus week, Ask a Grad,
-- Big Sib and the Field Brief. Every new thing a student writes for others is
-- word-checked, same-campus unless it says otherwise, and reportable through
-- one ul_report() into the review queue.

-- ── profile: programme and graduation ───────────────────────────────────────
alter table public.profiles
  add column program   text check (char_length(program) <= 60),
  add column grad_year int check (grad_year between 1950 and 2100);

create or replace function public.ul_set_study(p_program text, p_grad_year int) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_grad_year is not null and (p_grad_year > extract(year from now())::int or p_grad_year < 1950) then
    raise exception 'Pick the year you graduated';
  end if;
  update profiles set program = nullif(left(trim(coalesce(p_program, '')), 60), ''), grad_year = p_grad_year, updated_at = now()
    where id = auth.uid();
end;
$$;

-- ── one way to report anything new ──────────────────────────────────────────
alter table public.reports
  add column subject_kind text check (subject_kind in ('spot', 'margin', 'sib_note', 'twin_line', 'group_page', 'coffee', 'crew')),
  add column subject_id   uuid;

create table public.hidden_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind    text not null,
  item_id uuid not null,
  primary key (user_id, kind, item_id)
);
alter table public.hidden_items enable row level security;

create or replace function public.ul_hidden(p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from hidden_items where user_id = auth.uid() and kind = p_kind and item_id = p_id);
$$;

-- ── the campus map: hidden spots and margins ────────────────────────────────
create table public.campus_spots (
  id            uuid primary key default gen_random_uuid(),
  university_id text not null references public.universities(id),
  created_by    uuid not null references public.profiles(id) on delete cascade,
  kind          text not null check (kind in ('study', 'eat', 'quiet', 'view', 'hidden', 'event')),
  name          text not null check (char_length(name) between 1 and 60),
  tip           text check (char_length(tip) <= 200),
  lat           double precision not null check (lat between -90 and 90),
  lon           double precision not null check (lon between -180 and 180),
  status        text not null default 'live' check (status in ('live', 'removed')),
  created_at    timestamptz not null default now()
);
create index campus_spots_campus_idx on public.campus_spots (university_id) where status = 'live';
alter table public.campus_spots enable row level security;

-- A margin: a short note someone leaves on a spot, like writing in a library book.
create table public.spot_margins (
  id         uuid primary key default gen_random_uuid(),
  spot_id    uuid not null references public.campus_spots(id) on delete cascade,
  author     uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 200),
  status     text not null default 'live' check (status in ('live', 'removed')),
  created_at timestamptz not null default now()
);
create index spot_margins_spot_idx on public.spot_margins (spot_id);
alter table public.spot_margins enable row level security;

create or replace function public.ul_campus_center()
returns table (lat double precision, lon double precision, name text)
language sql stable security definer set search_path = public as $$
  select u.lat, u.lon, u.short_name from profiles p join universities u on u.id = p.university_id where p.id = auth.uid();
$$;

create or replace function public.ul_spot_add(p_kind text, p_name text, p_tip text, p_lat float8, p_lon float8) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); u universities; nm text := trim(coalesce(p_name, '')); tp text := nullif(trim(coalesce(p_tip, '')), ''); new_id uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select un.* into u from profiles p join universities un on un.id = p.university_id where p.id = me;
  if u.id is null then raise exception 'Finish setting up your book first'; end if;
  if nm = '' then raise exception 'Name the spot'; end if;
  if p_lat is null or p_lon is null or ul_km(u.lat, u.lon, p_lat, p_lon) > 5 then raise exception 'Pin it on or near your campus'; end if;
  if ul_check_text(nm || ' ' || coalesce(tp, '')) <> 'ok' then
    raise exception 'Keep it about the place: no handles, numbers, links or money talk';
  end if;
  if (select count(*) from campus_spots where created_by = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'That''s plenty of pins for one day';
  end if;
  insert into campus_spots (university_id, created_by, kind, name, tip, lat, lon)
  values (u.id, me, p_kind, left(nm, 60), left(tp, 200), p_lat, p_lon) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.ul_spots()
returns table (id uuid, kind text, name text, tip text, lat float8, lon float8, by_name text, mine boolean, margins int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.kind, s.name, s.tip, s.lat, s.lon, ul_first_name(s.created_by), s.created_by = auth.uid(),
    (select count(*)::int from spot_margins m where m.spot_id = s.id and m.status = 'live'), s.created_at
  from campus_spots s
  where s.status = 'live'
    and s.university_id = (select university_id from profiles where id = auth.uid())
    and not ul_hidden('spot', s.id)
    and not ul_is_blocked(s.created_by, auth.uid())
  order by s.created_at desc
  limit 300;
$$;

create or replace function public.ul_spot_margins(p_spot uuid)
returns table (id uuid, body text, by_name text, mine boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.body, ul_first_name(m.author), m.author = auth.uid(), m.created_at
  from spot_margins m join campus_spots s on s.id = m.spot_id
  where m.spot_id = p_spot and m.status = 'live' and s.status = 'live'
    and s.university_id = (select university_id from profiles where id = auth.uid())
    and not ul_hidden('margin', m.id)
    and not ul_is_blocked(m.author, auth.uid())
  order by m.created_at;
$$;

create or replace function public.ul_spot_margin_add(p_spot uuid, p_body text) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := trim(coalesce(p_body, '')); new_id uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from campus_spots s where s.id = p_spot and s.status = 'live'
                   and s.university_id = (select university_id from profiles where id = me)) then
    raise exception 'That spot isn''t on your campus';
  end if;
  if b = '' then raise exception 'Write something in the margin'; end if;
  if ul_check_text(b) <> 'ok' then raise exception 'Keep margins kind and about the place: no handles, numbers or links'; end if;
  if (select count(*) from spot_margins where author = me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'That''s a lot of margins for one day';
  end if;
  insert into spot_margins (spot_id, author, body) values (p_spot, me, left(b, 200)) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.ul_spot_remove(p_spot uuid) returns void
language sql volatile security definer set search_path = public as $$
  update campus_spots set status = 'removed' where id = p_spot and created_by = auth.uid();
$$;

create or replace function public.ul_margin_remove(p_margin uuid) returns void
language sql volatile security definer set search_path = public as $$
  update spot_margins set status = 'removed' where id = p_margin and author = auth.uid();
$$;

-- ── the flat book ───────────────────────────────────────────────────────────
-- Flatmates, a floor or a friend group share one book. Anyone in it adds pages.
create table public.group_books (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 60),
  cover_color text not null default '#1D3B2C' check (cover_color ~ '^#[0-9A-Fa-f]{6}$'),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table public.group_books enable row level security;

create table public.group_members (
  book_id    uuid not null references public.group_books(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  status     text not null default 'invited' check (status in ('invited', 'member')),
  invited_by uuid references public.profiles(id) on delete set null,
  joined_at  timestamptz,
  primary key (book_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);
alter table public.group_members enable row level security;

create table public.group_pages (
  id         uuid primary key default gen_random_uuid(),
  book_id    uuid not null references public.group_books(id) on delete cascade,
  author     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day        date not null default current_date,
  body       text not null default '' check (char_length(body) <= 2000),
  photo_path text check (char_length(photo_path) <= 200),
  created_at timestamptz not null default now(),
  check (body <> '' or photo_path is not null)
);
create index group_pages_book_idx on public.group_pages (book_id, day desc);
alter table public.group_pages enable row level security;

create or replace function public.ul_in_group(p_book uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where book_id = p_book and user_id = auth.uid() and status = 'member');
$$;

create policy group_pages_read on public.group_pages for select using (ul_in_group(book_id) and not ul_hidden('group_page', id));
create policy group_pages_insert on public.group_pages for insert with check (
  ul_in_group(book_id) and author = auth.uid() and (photo_path is null or split_part(photo_path, '/', 1) = auth.uid()::text)
);
create policy group_pages_delete on public.group_pages for delete using (author = auth.uid());

create or replace function public.ul_group_create(p_title text, p_friends uuid[], p_cover text default '#1D3B2C') returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := trim(coalesce(p_title, '')); new_id uuid; f uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if t = '' then raise exception 'Name the book'; end if;
  if ul_check_text(t) <> 'ok' then raise exception 'Pick a different name'; end if;
  if coalesce(array_length(p_friends, 1), 0) > 11 then raise exception 'A flat book holds up to 12 people'; end if;
  insert into group_books (title, cover_color, created_by)
  values (left(t, 60), case when p_cover ~ '^#[0-9A-Fa-f]{6}$' then p_cover else '#1D3B2C' end, me) returning id into new_id;
  insert into group_members (book_id, user_id, status, joined_at) values (new_id, me, 'member', now());
  foreach f in array coalesce(p_friends, '{}') loop
    if f <> me and ul_are_friends(me, f) then
      insert into group_members (book_id, user_id, invited_by) values (new_id, f, me) on conflict do nothing;
    end if;
  end loop;
  return new_id;
end;
$$;

create or replace function public.ul_group_invite(p_book uuid, p_friend uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not ul_in_group(p_book) then raise exception 'Join the book first'; end if;
  if not ul_are_friends(auth.uid(), p_friend) then raise exception 'You can only add friends'; end if;
  if (select count(*) from group_members where book_id = p_book) >= 12 then raise exception 'A flat book holds up to 12 people'; end if;
  insert into group_members (book_id, user_id, invited_by) values (p_book, p_friend, auth.uid()) on conflict do nothing;
end;
$$;

create or replace function public.ul_group_respond(p_book uuid, p_accept boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_accept then
    update group_members set status = 'member', joined_at = now() where book_id = p_book and user_id = auth.uid() and status = 'invited';
  else
    delete from group_members where book_id = p_book and user_id = auth.uid() and status = 'invited';
  end if;
end;
$$;

create or replace function public.ul_group_leave(p_book uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  delete from group_members where book_id = p_book and user_id = auth.uid();
  if not exists (select 1 from group_members where book_id = p_book and status = 'member') then
    delete from group_books where id = p_book;
  end if;
end;
$$;

create or replace function public.ul_groups()
returns table (id uuid, title text, cover_color text, my_status text, members text[], member_count int, page_count int,
               last_page_at timestamptz, invited_by_name text)
language sql stable security definer set search_path = public as $$
  select g.id, g.title, g.cover_color, me.status,
    array(select p.first_name from group_members m join profiles p on p.id = m.user_id
          where m.book_id = g.id and m.status = 'member' order by m.joined_at),
    (select count(*)::int from group_members m where m.book_id = g.id and m.status = 'member'),
    (select count(*)::int from group_pages x where x.book_id = g.id),
    (select max(x.created_at) from group_pages x where x.book_id = g.id),
    ul_first_name(me.invited_by)
  from group_books g join group_members me on me.book_id = g.id and me.user_id = auth.uid()
  order by me.status desc, g.created_at desc;
$$;

create or replace function public.ul_group_members(p_book uuid)
returns table (user_id uuid, name text, status text, is_me boolean)
language sql stable security definer set search_path = public as $$
  select m.user_id, p.first_name, m.status, m.user_id = auth.uid()
  from group_members m join profiles p on p.id = m.user_id
  where m.book_id = p_book and ul_in_group(p_book)
  order by m.status desc, m.joined_at;
$$;

-- ── the Long Table: big tables for the students who stay over the break ─────
alter table public.open_tables drop constraint open_tables_kind_check;
alter table public.open_tables add constraint open_tables_kind_check check (kind in ('study', 'eat', 'walk', 'try', 'long'));
alter table public.open_tables drop constraint open_tables_seats_check;
alter table public.open_tables add constraint open_tables_seats_check check (seats between 2 and 12);

create or replace function public.ul_is_stayer(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select off_card = 'stayer' from profiles where id = p), false);
$$;

create or replace function public.ul_long_table()
returns table (i_am_stayer boolean, stayers int)
language sql stable security definer set search_path = public as $$
  select ul_is_stayer(auth.uid()),
    (select case when count(*) >= 5 then count(*)::int end from profiles p
     where p.off_card = 'stayer' and p.university_id = (select university_id from profiles where id = auth.uid()));
$$;

create or replace function public.ul_table_open(p_kind text, p_title text, p_place text, p_starts timestamptz, p_seats int) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); uni text; new_id uuid; t text := trim(coalesce(p_title, '')); pl text := trim(coalesce(p_place, ''));
begin
  if me is null then raise exception 'Sign in first'; end if;
  select university_id into uni from profiles where id = me;
  if uni is null then raise exception 'Finish setting up your book first'; end if;
  if not ul_campus_open(uni) then raise exception 'Open Tables switch on once more students from your campus join'; end if;
  if p_kind = 'long' and not ul_is_stayer(me) then raise exception 'The Long Table is for Stayers. Draw the Stayer card on the You page'; end if;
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
  values (uni, me, p_kind, left(t, 80), left(pl, 80), p_starts,
          greatest(2, least(case when p_kind = 'long' then 12 else 6 end, coalesce(p_seats, 4))))
  returning id into new_id;
  insert into table_seats (table_id, user_id) values (new_id, me);
  return new_id;
end;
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
  if t.kind = 'long' and not ul_is_stayer(me) then raise exception 'The Long Table is for Stayers'; end if;
  if t.status <> 'open' then raise exception 'That table was cancelled'; end if;
  if t.starts_at <= now() then raise exception 'That table has started'; end if;
  if exists (select 1 from table_seats where table_id = t.id and user_id = me) then return; end if;
  if (select count(*) from table_seats where table_id = t.id) >= t.seats then raise exception 'This table is full'; end if;
  insert into table_seats (table_id, user_id) values (t.id, me);
end;
$$;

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
    and (t.kind <> 'long' or mine.user_id is not null or ul_is_stayer(auth.uid()))
    and not exists (select 1 from hidden_tables h where h.user_id = auth.uid() and h.table_id = t.id)
    and not ul_table_blocked(t.id, auth.uid())
  order by t.starts_at;
$$;

-- ── twin campus week ────────────────────────────────────────────────────────
-- Each week, campuses are paired, in different countries where possible, and
-- fill one shared page towards a goal together. No scoreboard between them.
create table public.twin_weeks (
  id         uuid primary key default gen_random_uuid(),
  week_start date not null,
  uni_a      text not null references public.universities(id),
  uni_b      text not null references public.universities(id),
  goal       int not null check (goal > 0),
  prompt     text not null,
  created_at timestamptz not null default now(),
  check (uni_a <> uni_b)
);
alter table public.twin_weeks enable row level security;

create table public.twin_members (
  twin_id       uuid not null references public.twin_weeks(id) on delete cascade,
  university_id text not null references public.universities(id),
  week_start    date not null,
  primary key (twin_id, university_id),
  unique (university_id, week_start)
);
alter table public.twin_members enable row level security;

create table public.twin_lines (
  id            uuid primary key default gen_random_uuid(),
  twin_id       uuid not null references public.twin_weeks(id) on delete cascade,
  author        uuid not null references public.profiles(id) on delete cascade,
  university_id text not null references public.universities(id),
  body          text not null check (char_length(body) between 1 and 140),
  status        text not null default 'live' check (status in ('live', 'removed')),
  created_at    timestamptz not null default now(),
  unique (twin_id, author)
);
alter table public.twin_lines enable row level security;

create or replace function public.ul_week_start() returns date
language sql stable as $$ select date_trunc('week', now())::date; $$;

-- Pairs every campus with students that isn't twinned yet this week.
create or replace function public.ul_twin_pair() returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  ws date := ul_week_start();
  r record;
  partner universities;
  n int;
  new_id uuid;
  prompts constant text[] := array[
    'What does a normal Tuesday look like on your campus?',
    'The best cheap food near your campus',
    'A word only your campus uses',
    'What everyone is stressed about this week',
    'Your favourite place to sit between classes',
    'A tradition at your uni the other campus should steal',
    'The view on your walk in this morning'
  ];
begin
  for r in
    select u.id, u.country_code from universities u
    where exists (select 1 from profiles p where p.university_id = u.id) and ul_campus_open(u.id)
      and not exists (select 1 from twin_members tm where tm.university_id = u.id and tm.week_start = ws)
    order by hashtext(u.id || ws::text)
  loop
    continue when exists (select 1 from twin_members tm where tm.university_id = r.id and tm.week_start = ws);
    select u2.* into partner from universities u2
    where u2.id <> r.id
      and exists (select 1 from profiles p where p.university_id = u2.id) and ul_campus_open(u2.id)
      and not exists (select 1 from twin_members tm where tm.university_id = u2.id and tm.week_start = ws)
    order by (u2.country_code = r.country_code), hashtext(u2.id || r.id || ws::text)
    limit 1;
    continue when partner.id is null;
    select count(*) into n from profiles where university_id in (r.id, partner.id);
    insert into twin_weeks (week_start, uni_a, uni_b, goal, prompt)
    values (ws, r.id, partner.id, greatest(10, 2 * n), prompts[1 + ((hashtext(r.id || partner.id || ws::text)::bigint & 2147483647) % array_length(prompts, 1))])
    returning id into new_id;
    insert into twin_members (twin_id, university_id, week_start) values (new_id, r.id, ws), (new_id, partner.id, ws);
    insert into notifications (user_id, kind, title, body, link)
    select p.id, 'twin', 'Twin campus week: you''re paired with ' || ou.short_name,
           'Fill one page together with ' || ou.city || ', ' || ou.country || ' this week.', '/twin'
    from profiles p join universities ou on ou.id = case when p.university_id = r.id then partner.id else r.id end
    where p.university_id in (r.id, partner.id);
  end loop;
end;
$$;

create or replace function public.ul_twin()
returns table (id uuid, week_start date, other_name text, other_short text, other_city text, other_country text, other_country_code text,
               goal int, progress int, prompt text, my_line text, can_write boolean)
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.university_id from profiles p where p.id = auth.uid()),
  tw as (
    select w.* from twin_weeks w join twin_members tm on tm.twin_id = w.id join me on tm.university_id = me.university_id
    where w.week_start = ul_week_start()
  )
  select tw.id, tw.week_start, ou.name, ou.short_name, ou.city, ou.country, ou.country_code, tw.goal,
    ((select count(*) from drop_answers d where d.university_id in (tw.uni_a, tw.uni_b)
        and d.day >= tw.week_start and d.day < tw.week_start + 7)
     + (select count(*) from twin_lines l where l.twin_id = tw.id and l.status = 'live'))::int,
    tw.prompt,
    (select l.body from twin_lines l where l.twin_id = tw.id and l.author = auth.uid()),
    ul_adult_ok(auth.uid())
  from tw cross join me
  join universities ou on ou.id = case when tw.uni_a = me.university_id then tw.uni_b else tw.uni_a end;
$$;

create or replace function public.ul_twin_lines(p_twin uuid)
returns table (id uuid, body text, by_name text, campus text, mine boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.body, ul_first_name(l.author), u.short_name, l.author = auth.uid(), l.created_at
  from twin_lines l join universities u on u.id = l.university_id
  where l.twin_id = p_twin and l.status = 'live'
    and exists (select 1 from twin_members tm where tm.twin_id = p_twin
                and tm.university_id = (select university_id from profiles where id = auth.uid()))
    and not ul_hidden('twin_line', l.id)
    and not ul_is_blocked(l.author, auth.uid())
  order by l.created_at desc
  limit 120;
$$;

-- One line per student per week. Writing across campuses is 18+.
create or replace function public.ul_twin_line(p_body text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); tw uuid; uni text; b text := trim(coalesce(p_body, ''));
begin
  if me is null then raise exception 'Sign in first'; end if;
  select id into tw from ul_twin();
  if tw is null then raise exception 'Your campus isn''t twinned this week'; end if;
  if not ul_adult_ok(me) then raise exception 'Writing on the shared page is for students who are 18 or over'; end if;
  if b = '' then raise exception 'Write a line first'; end if;
  if ul_check_text(b) <> 'ok' then raise exception 'Keep it to your campus: no handles, numbers, links or money talk'; end if;
  select university_id into uni from profiles where id = me;
  insert into twin_lines (twin_id, author, university_id, body) values (tw, me, uni, left(b, 140))
    on conflict (twin_id, author) do update set body = excluded.body, status = 'live', created_at = now();
end;
$$;

-- ── Big Sib ─────────────────────────────────────────────────────────────────
-- Upper-years look out for a first-year at their own campus for the first term.
create table public.big_sib_offers (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  note       text check (char_length(note) <= 200),
  capacity   int not null default 1 check (capacity between 1 and 3),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.big_sib_offers enable row level security;
create policy big_sib_offers_own on public.big_sib_offers for select using (auth.uid() = user_id);

create table public.sib_pairs (
  id            uuid primary key default gen_random_uuid(),
  big           uuid not null references public.profiles(id) on delete cascade,
  little        uuid not null references public.profiles(id) on delete cascade,
  university_id text not null references public.universities(id),
  status        text not null default 'active' check (status in ('active', 'ended')),
  created_at    timestamptz not null default now(),
  ended_at      timestamptz,
  check (big <> little)
);
create unique index sib_pairs_pair_idx on public.sib_pairs (big, little);
create unique index sib_pairs_one_big_idx on public.sib_pairs (little) where status = 'active';
alter table public.sib_pairs enable row level security;

create table public.sib_notes (
  id         uuid primary key default gen_random_uuid(),
  pair_id    uuid not null references public.sib_pairs(id) on delete cascade,
  author     uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index sib_notes_pair_idx on public.sib_notes (pair_id, created_at);
alter table public.sib_notes enable row level security;

create or replace function public.ul_big_sib_offer(p_note text, p_capacity int) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); n text := nullif(trim(coalesce(p_note, '')), '');
begin
  if me is null then raise exception 'Sign in first'; end if;
  if (select year_of_study from profiles where id = me) < 2 then raise exception 'Big Sibs are second-years and up'; end if;
  if n is not null and ul_check_text(n) <> 'ok' then raise exception 'Keep your note to uni life: no handles, numbers or links'; end if;
  insert into big_sib_offers (user_id, note, capacity, active) values (me, left(n, 200), greatest(1, least(3, coalesce(p_capacity, 1))), true)
    on conflict (user_id) do update set note = excluded.note, capacity = excluded.capacity, active = true;
end;
$$;

create or replace function public.ul_big_sib_stop() returns void
language sql volatile security definer set search_path = public as $$
  update big_sib_offers set active = false where user_id = auth.uid();
$$;

create or replace function public.ul_find_big_sib() returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); my profiles; big uuid; new_id uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into my from profiles where id = me;
  if my.year_of_study <> 1 then raise exception 'Big Sibs are for first-years'; end if;
  if exists (select 1 from sib_pairs where little = me and status = 'active') then raise exception 'You have a Big Sib already'; end if;
  select o.user_id into big
  from big_sib_offers o join profiles p on p.id = o.user_id
  where o.active and o.user_id <> me and p.university_id = my.university_id
    and not ul_is_blocked(me, o.user_id)
    and not exists (select 1 from sib_pairs sp where sp.big = o.user_id and sp.little = me)
    and (select count(*) from sib_pairs sp where sp.big = o.user_id and sp.status = 'active') < o.capacity
  order by (p.program is not null and p.program = my.program) desc, o.created_at
  limit 1
  for update of o skip locked;
  if big is null then return null; end if;
  insert into sib_pairs (big, little, university_id) values (big, me, my.university_id) returning id into new_id;
  perform ul_notify(big, 'big_sib', 'You''re ' || my.first_name || '''s Big Sib', 'Say hello on your Big Sib page.', '/sib/' || new_id);
  return new_id;
end;
$$;

create or replace function public.ul_sibs()
returns table (id uuid, role text, other_id uuid, other_name text, other_year int, other_program text, status text,
               created_at timestamptz, note_count int, offer_note text)
language sql stable security definer set search_path = public as $$
  select sp.id, case when sp.big = auth.uid() then 'big' else 'little' end, o.other, p.first_name, p.year_of_study, p.program,
    sp.status, sp.created_at, (select count(*)::int from sib_notes n where n.pair_id = sp.id),
    (select bo.note from big_sib_offers bo where bo.user_id = sp.big)
  from sib_pairs sp
  cross join lateral (select case when sp.big = auth.uid() then sp.little else sp.big end as other) o
  join profiles p on p.id = o.other
  where auth.uid() in (sp.big, sp.little) and not ul_is_blocked(sp.big, sp.little)
  order by sp.status, sp.created_at desc;
$$;

create or replace function public.ul_sib_notes(p_pair uuid)
returns table (id uuid, body text, mine boolean, by_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.body, n.author = auth.uid(), ul_first_name(n.author), n.created_at
  from sib_notes n join sib_pairs sp on sp.id = n.pair_id
  where n.pair_id = p_pair and auth.uid() in (sp.big, sp.little) and not ul_hidden('sib_note', n.id)
  order by n.created_at;
$$;

create or replace function public.ul_sib_note(p_pair uuid, p_body text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); sp sib_pairs; b text := trim(coalesce(p_body, '')); v text;
begin
  select * into sp from sib_pairs where id = p_pair and me in (big, little) and status = 'active';
  if sp.id is null then raise exception 'That Big Sib page is closed'; end if;
  if b = '' then raise exception 'Write something first'; end if;
  v := ul_check_text(b);
  if v like 'blocked:%' then raise exception 'Your note has %. Meet on campus instead; handles and numbers stay off the page.', split_part(v, ':', 2); end if;
  if v <> 'ok' then raise exception 'Keep it kind and about uni life'; end if;
  insert into sib_notes (pair_id, author, body) values (sp.id, me, left(b, 1000));
  perform ul_notify(case when sp.big = me then sp.little else sp.big end, 'sib_note', ul_first_name(me) || ' wrote on your Big Sib page',
                    left(b, 80), '/sib/' || sp.id);
end;
$$;

create or replace function public.ul_sib_end(p_pair uuid) returns void
language sql volatile security definer set search_path = public as $$
  update sib_pairs set status = 'ended', ended_at = now() where id = p_pair and auth.uid() in (big, little) and status = 'active';
$$;

-- ── Ask a Grad ──────────────────────────────────────────────────────────────
-- Graduates offer a few coffees a month, on campus, in a public place.
create table public.grad_offers (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  topic      text not null check (char_length(topic) between 1 and 140),
  slots      int not null default 2 check (slots between 1 and 4),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.grad_offers enable row level security;
create policy grad_offers_own on public.grad_offers for select using (auth.uid() = user_id);

create table public.coffee_requests (
  id           uuid primary key default gen_random_uuid(),
  grad         uuid not null references public.profiles(id) on delete cascade,
  student      uuid not null references public.profiles(id) on delete cascade,
  note         text not null check (char_length(note) between 1 and 280),
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'done', 'cancelled')),
  meet_at      timestamptz,
  place        text check (char_length(place) <= 80),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (grad <> student)
);
create index coffee_requests_grad_idx on public.coffee_requests (grad, status);
alter table public.coffee_requests enable row level security;

create or replace function public.ul_grad_slots_left(p_grad uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select o.slots from grad_offers o where o.user_id = p_grad and o.active), 0)
       - (select count(*)::int from coffee_requests c where c.grad = p_grad and c.status in ('accepted', 'done')
          and c.responded_at >= date_trunc('month', now()));
$$;

create or replace function public.ul_grad_offer(p_topic text, p_slots int) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := trim(coalesce(p_topic, ''));
begin
  if me is null then raise exception 'Sign in first'; end if;
  if (select grad_year from profiles where id = me) is null then
    raise exception 'Ask a Grad is for graduates. Add the year you graduated on the You page';
  end if;
  if t = '' then raise exception 'Say what you can help with'; end if;
  if ul_check_text(t) <> 'ok' then raise exception 'Keep it to what you can help with: no handles, numbers or links'; end if;
  insert into grad_offers (user_id, topic, slots, active) values (me, left(t, 140), greatest(1, least(4, coalesce(p_slots, 2))), true)
    on conflict (user_id) do update set topic = excluded.topic, slots = excluded.slots, active = true;
end;
$$;

create or replace function public.ul_grad_offer_stop() returns void
language sql volatile security definer set search_path = public as $$
  update grad_offers set active = false where user_id = auth.uid();
$$;

create or replace function public.ul_grads()
returns table (user_id uuid, name text, program text, grad_year int, topic text, slots_left int, my_request text)
language sql stable security definer set search_path = public as $$
  select o.user_id, p.first_name, p.program, p.grad_year, o.topic, greatest(0, ul_grad_slots_left(o.user_id)),
    (select c.status from coffee_requests c where c.grad = o.user_id and c.student = auth.uid() order by c.created_at desc limit 1)
  from grad_offers o join profiles p on p.id = o.user_id
  where o.active and o.user_id <> auth.uid()
    and p.university_id = (select university_id from profiles where id = auth.uid())
    and not ul_is_blocked(o.user_id, auth.uid())
  order by (p.program is not null and p.program = (select program from profiles where id = auth.uid())) desc, o.created_at;
$$;

create or replace function public.ul_coffee_ask(p_grad uuid, p_note text) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); n text := trim(coalesce(p_note, '')); new_id uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from grad_offers o join profiles p on p.id = o.user_id
                 where o.user_id = p_grad and o.active and p.university_id = (select university_id from profiles where id = me))
     or ul_is_blocked(me, p_grad) then
    raise exception 'That grad isn''t taking coffees right now';
  end if;
  if ul_grad_slots_left(p_grad) <= 0 then raise exception 'Their coffees for this month are taken. Try next month'; end if;
  if exists (select 1 from coffee_requests where grad = p_grad and student = me and status in ('pending', 'accepted')) then
    raise exception 'You have a coffee with them on the way already';
  end if;
  if n = '' then raise exception 'Say what you''d like to ask'; end if;
  if ul_check_text(n) <> 'ok' then raise exception 'Keep it to your question: no handles, numbers or links'; end if;
  insert into coffee_requests (grad, student, note) values (p_grad, me, left(n, 280)) returning id into new_id;
  perform ul_notify(p_grad, 'coffee', ul_first_name(me) || ' would like a coffee', left(n, 100), '/grads');
  return new_id;
end;
$$;

create or replace function public.ul_coffees()
returns table (id uuid, role text, other_id uuid, other_name text, other_program text, other_year int, note text, status text,
               meet_at timestamptz, place text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, case when c.grad = auth.uid() then 'grad' else 'student' end, o.other, p.first_name, p.program, p.year_of_study,
    c.note, c.status, c.meet_at, c.place, c.created_at
  from coffee_requests c
  cross join lateral (select case when c.grad = auth.uid() then c.student else c.grad end as other) o
  join profiles p on p.id = o.other
  where auth.uid() in (c.grad, c.student) and not ul_hidden('coffee', c.id)
  order by (c.status in ('pending', 'accepted')) desc, c.created_at desc
  limit 50;
$$;

create or replace function public.ul_coffee_respond(p_id uuid, p_accept boolean, p_meet_at timestamptz default null, p_place text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); c coffee_requests; pl text := trim(coalesce(p_place, ''));
begin
  select * into c from coffee_requests where id = p_id and grad = me and status = 'pending' for update;
  if c.id is null then return; end if;
  if not p_accept then
    update coffee_requests set status = 'declined', responded_at = now() where id = c.id;
    return;
  end if;
  if ul_grad_slots_left(me) <= 0 then raise exception 'Your coffees for this month are all taken'; end if;
  if p_meet_at is null or p_meet_at < now() + interval '1 minute' or p_meet_at > now() + interval '30 days' then
    raise exception 'Pick a time in the next 30 days';
  end if;
  if pl = '' then raise exception 'Pick a public place on campus'; end if;
  if ul_check_text(pl) <> 'ok' then raise exception 'Keep it to a place on campus'; end if;
  update coffee_requests set status = 'accepted', meet_at = p_meet_at, place = left(pl, 80), responded_at = now() where id = c.id;
  perform ul_notify(c.student, 'coffee_yes', ul_first_name(me) || ' said yes to coffee', 'At ' || left(pl, 80) || '.', '/grads');
end;
$$;

create or replace function public.ul_coffee_cancel(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); c coffee_requests;
begin
  select * into c from coffee_requests where id = p_id and me in (grad, student) and status in ('pending', 'accepted') for update;
  if c.id is null then return; end if;
  update coffee_requests set status = 'cancelled' where id = c.id;
  if c.status = 'accepted' then
    perform ul_notify(case when c.grad = me then c.student else c.grad end, 'coffee_off', 'A coffee was called off', 'Nothing to worry about. Plans change.', '/grads');
  end if;
end;
$$;

create or replace function public.ul_coffee_done(p_id uuid) returns void
language sql volatile security definer set search_path = public as $$
  update coffee_requests set status = 'done' where id = p_id and auth.uid() in (grad, student) and status = 'accepted' and meet_at <= now();
$$;

-- ── the Field Brief ─────────────────────────────────────────────────────────
-- An organization sets the term's brief; crews of up to 5 from one campus
-- pitch; reviewers shortlist crews for Expo Night.
create table public.briefs (
  id         uuid primary key default gen_random_uuid(),
  org_name   text not null check (char_length(org_name) between 1 and 80),
  title      text not null check (char_length(title) between 1 and 120),
  body       text not null check (char_length(body) between 1 and 3000),
  due_at     timestamptz not null,
  expo_at    timestamptz not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (expo_at >= due_at)
);
alter table public.briefs enable row level security;
create policy briefs_read on public.briefs for select to authenticated using (true);

create table public.crews (
  id            uuid primary key default gen_random_uuid(),
  brief_id      uuid not null references public.briefs(id) on delete cascade,
  university_id text not null references public.universities(id),
  name          text not null check (char_length(name) between 1 and 40),
  code          text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (brief_id, university_id, name)
);
alter table public.crews enable row level security;

create table public.crew_members (
  crew_id   uuid not null references public.crews(id) on delete cascade,
  brief_id  uuid not null references public.briefs(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (crew_id, user_id),
  unique (brief_id, user_id)
);
alter table public.crew_members enable row level security;

create table public.crew_submissions (
  crew_id      uuid primary key references public.crews(id) on delete cascade,
  pitch        text not null check (char_length(pitch) between 1 and 3000),
  photo_path   text check (char_length(photo_path) <= 200),
  submitted_by uuid references public.profiles(id) on delete set null,
  updated_at   timestamptz not null default now(),
  shortlisted  boolean not null default false
);
alter table public.crew_submissions enable row level security;

insert into public.briefs (org_name, title, body, due_at, expo_at) values (
  'Uni Life',
  'Make the first eight weeks less lonely',
  'Almost half of first-years feel lonely in their first term, and the window for making friends closes fast. Design one thing your campus could actually run in the first eight weeks that helps new students find their people without pressure. It can be an event, a ritual, a space, a habit or a small change to something that already exists. Tell us who it''s for, what happens, what it costs and how you''d know it worked. Crews of up to five from one campus. One pitch per crew, and a photo if it helps.',
  now() + interval '30 days',
  now() + interval '45 days'
);

create or replace function public.ul_briefs()
returns table (id uuid, org_name text, title text, body text, due_at timestamptz, expo_at timestamptz, is_open boolean,
               crew_id uuid, crew_name text, crew_code text, members text[], pitch text, photo_path text, submitted_at timestamptz,
               shortlisted boolean, crews_count int)
language sql stable security definer set search_path = public as $$
  select b.id, b.org_name, b.title, b.body, b.due_at, b.expo_at, b.due_at > now(),
    c.id, c.name, c.code,
    case when c.id is not null then array(select p.first_name from crew_members m join profiles p on p.id = m.user_id
                                         where m.crew_id = c.id order by m.joined_at) end,
    s.pitch, s.photo_path, s.updated_at, coalesce(s.shortlisted, false),
    (select count(*)::int from crews x where x.brief_id = b.id)
  from briefs b
  left join crew_members cm on cm.brief_id = b.id and cm.user_id = auth.uid()
  left join crews c on c.id = cm.crew_id
  left join crew_submissions s on s.crew_id = c.id
  where b.expo_at > now() - interval '30 days'
  order by b.due_at;
$$;

create or replace function public.ul_crew_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; bytes bytea; c text;
begin
  loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := '';
    for i in 0..5 loop c := c || substr(alphabet, 1 + (get_byte(bytes, i) % 32), 1); end loop;
    exit when not exists (select 1 from crews where code = c);
  end loop;
  return c;
end;
$$;

create or replace function public.ul_crew_create(p_brief uuid, p_name text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); n text := trim(coalesce(p_name, '')); cid uuid; c text := ul_crew_code();
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from briefs where id = p_brief and due_at > now()) then raise exception 'That brief has closed'; end if;
  if exists (select 1 from crew_members where brief_id = p_brief and user_id = me) then raise exception 'You''re in a crew for this brief already'; end if;
  if n = '' then raise exception 'Name your crew'; end if;
  if ul_check_text(n) <> 'ok' then raise exception 'Pick a different crew name'; end if;
  insert into crews (brief_id, university_id, name, code, created_by)
  values (p_brief, (select university_id from profiles where id = me), left(n, 40), c, me) returning id into cid;
  insert into crew_members (crew_id, brief_id, user_id) values (cid, p_brief, me);
  return c;
end;
$$;

create or replace function public.ul_crew_join(p_code text) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); c crews;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into c from crews where code = ul_clean_code(p_code);
  if c.id is null or c.university_id <> (select university_id from profiles where id = me) then raise exception 'No crew on your campus has that code'; end if;
  if not exists (select 1 from briefs where id = c.brief_id and due_at > now()) then raise exception 'That brief has closed'; end if;
  if exists (select 1 from crew_members where crew_id = c.id and user_id = me) then return c.id; end if;
  if exists (select 1 from crew_members where brief_id = c.brief_id and user_id = me) then raise exception 'You''re in another crew for this brief'; end if;
  if (select count(*) from crew_members where crew_id = c.id) >= 5 then raise exception 'That crew is full'; end if;
  if exists (select 1 from crew_members m where m.crew_id = c.id and ul_is_blocked(m.user_id, me)) then raise exception 'No crew on your campus has that code'; end if;
  insert into crew_members (crew_id, brief_id, user_id) values (c.id, c.brief_id, me);
  perform ul_notify(m.user_id, 'crew', ul_first_name(me) || ' joined ' || c.name, 'Your Field Brief crew is growing.', '/brief')
  from crew_members m where m.crew_id = c.id and m.user_id <> me;
  return c.id;
end;
$$;

create or replace function public.ul_crew_leave(p_crew uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  delete from crew_members where crew_id = p_crew and user_id = auth.uid();
  if not exists (select 1 from crew_members where crew_id = p_crew) then delete from crews where id = p_crew; end if;
end;
$$;

create or replace function public.ul_crew_submit(p_crew uuid, p_pitch text, p_photo text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); bid uuid; t text := trim(coalesce(p_pitch, '')); v text;
begin
  select cm.brief_id into bid from crew_members cm where cm.crew_id = p_crew and cm.user_id = me;
  if bid is null then raise exception 'Join the crew first'; end if;
  if not exists (select 1 from briefs where id = bid and due_at > now()) then raise exception 'That brief has closed'; end if;
  if t = '' then raise exception 'Write your pitch first'; end if;
  v := ul_check_text(t);
  if v like 'blocked:%' then raise exception 'Your pitch has %. Keep contact details out; reviewers reach your crew through the app.', split_part(v, ':', 2); end if;
  if p_photo is not null and split_part(p_photo, '/', 1) <> me::text then raise exception 'That photo isn''t yours'; end if;
  insert into crew_submissions (crew_id, pitch, photo_path, submitted_by) values (p_crew, left(t, 3000), p_photo, me)
    on conflict (crew_id) do update set pitch = excluded.pitch, photo_path = coalesce(excluded.photo_path, crew_submissions.photo_path),
                                        submitted_by = excluded.submitted_by, updated_at = now();
end;
$$;

create or replace function public.ul_mod_brief_create(p_org text, p_title text, p_body text, p_due timestamptz, p_expo timestamptz) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare new_id uuid;
begin
  if not ul_is_mod() then raise exception 'Reviewers only'; end if;
  if p_due <= now() then raise exception 'The due date has to be in the future'; end if;
  insert into briefs (org_name, title, body, due_at, expo_at, created_by)
  values (trim(p_org), trim(p_title), trim(p_body), p_due, greatest(p_expo, p_due), auth.uid()) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.ul_mod_submissions(p_brief uuid)
returns table (crew_id uuid, crew_name text, university text, members int, pitch text, photo_path text, updated_at timestamptz, shortlisted boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not ul_is_mod() then raise exception 'Reviewers only'; end if;
  return query
    select c.id, c.name, u.short_name, (select count(*)::int from crew_members m where m.crew_id = c.id),
           s.pitch, s.photo_path, s.updated_at, s.shortlisted
    from crew_submissions s join crews c on c.id = s.crew_id join universities u on u.id = c.university_id
    where c.brief_id = p_brief
    order by s.shortlisted desc, s.updated_at;
end;
$$;

create or replace function public.ul_mod_shortlist(p_crew uuid, p_on boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
declare cname text; was boolean;
begin
  if not ul_is_mod() then raise exception 'Reviewers only'; end if;
  select s.shortlisted into was from crew_submissions s where s.crew_id = p_crew;
  update crew_submissions set shortlisted = p_on where crew_id = p_crew;
  if p_on and not coalesce(was, false) then
    select name into cname from crews where id = p_crew;
    perform ul_notify(m.user_id, 'expo', cname || ' is through to Expo Night', 'Your Field Brief pitch made the shortlist.', '/brief')
    from crew_members m where m.crew_id = p_crew;
  end if;
end;
$$;

-- ── photos: also flat book pages and crew pitches ───────────────────────────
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
    )
    or exists (select 1 from group_pages g where g.photo_path = p_name and ul_in_group(g.book_id))
    or exists (
      select 1 from crew_submissions s where s.photo_path = p_name
        and (ul_is_mod() or exists (select 1 from crew_members m where m.crew_id = s.crew_id and m.user_id = auth.uid()))
    );
$$;

-- ── notifications for the new things ────────────────────────────────────────
create or replace function public.ul_trg_group_members() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'invited' then
    perform ul_notify(new.user_id, 'flat_invite', ul_first_name(new.invited_by) || ' added you to a flat book',
                      (select title from group_books where id = new.book_id), '/flat/' || new.book_id);
  end if;
  return null;
end;
$$;
create trigger group_members_notify after insert on public.group_members for each row execute function public.ul_trg_group_members();

create or replace function public.ul_trg_group_pages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform ul_notify(m.user_id, 'flat_page', ul_first_name(new.author) || ' added a page',
                    (select title from group_books where id = new.book_id), '/flat/' || new.book_id)
  from group_members m where m.book_id = new.book_id and m.status = 'member' and m.user_id <> new.author;
  return null;
end;
$$;
create trigger group_pages_notify after insert on public.group_pages for each row execute function public.ul_trg_group_pages();

-- ── reporting anything new ──────────────────────────────────────────────────
-- Who wrote it and what it says, for the reviewer.
create or replace function public.ul_subject_info(p_kind text, p_id uuid)
returns table (author uuid, body text, label text)
language sql stable security definer set search_path = public as $$
  select s.created_by, s.name || coalesce(' · ' || s.tip, ''), 'Map pin' from campus_spots s where p_kind = 'spot' and s.id = p_id
  union all select m.author, m.body, 'Margin note' from spot_margins m where p_kind = 'margin' and m.id = p_id
  union all select n.author, n.body, 'Big Sib page' from sib_notes n where p_kind = 'sib_note' and n.id = p_id
  union all select l.author, l.body, 'Twin campus page' from twin_lines l where p_kind = 'twin_line' and l.id = p_id
  union all select g.author, g.body, 'Flat book page' from group_pages g where p_kind = 'group_page' and g.id = p_id
  union all select c.student, c.note || coalesce(' · ' || c.place, ''), 'Coffee' from coffee_requests c where p_kind = 'coffee' and c.id = p_id
  union all select c.created_by, c.name, 'Field Brief crew' from crews c where p_kind = 'crew' and c.id = p_id;
$$;

create or replace function public.ul_report(p_kind text, p_id uuid, p_reason text, p_detail text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); uni text; ok boolean; who uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select university_id into uni from profiles where id = me;
  ok := case p_kind
    when 'spot' then exists (select 1 from campus_spots s where s.id = p_id and s.university_id = uni)
    when 'margin' then exists (select 1 from spot_margins m join campus_spots s on s.id = m.spot_id where m.id = p_id and s.university_id = uni)
    when 'sib_note' then exists (select 1 from sib_notes n join sib_pairs sp on sp.id = n.pair_id where n.id = p_id and me in (sp.big, sp.little))
    when 'twin_line' then exists (select 1 from twin_lines l join twin_members tm on tm.twin_id = l.twin_id where l.id = p_id and tm.university_id = uni)
    when 'group_page' then exists (select 1 from group_pages g where g.id = p_id and ul_in_group(g.book_id))
    when 'coffee' then exists (select 1 from coffee_requests c where c.id = p_id and me in (c.grad, c.student))
    when 'crew' then exists (select 1 from crews c where c.id = p_id and c.university_id = uni)
    else false
  end;
  if p_kind = 'coffee' then
    select case when c.grad = me then c.student else c.grad end into who from coffee_requests c where c.id = p_id;
  else
    select si.author into who from ul_subject_info(p_kind, p_id) si;
  end if;
  if not coalesce(ok, false) or who is null or who = me then raise exception 'You can only report something someone else made'; end if;
  insert into reports (reporter, subject_kind, subject_id, reason, detail) values (me, p_kind, p_id, p_reason, left(p_detail, 500));
  insert into hidden_items (user_id, kind, item_id) values (me, p_kind, p_id) on conflict do nothing;
end;
$$;

create or replace function public.ul_trg_reports() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform ul_notify_mods('review', 'New report',
    coalesce((select si.label from ul_subject_info(new.subject_kind, new.subject_id) si),
             case when new.table_id is not null then 'An Open Table' else 'A notebook page' end) || ' · ' || new.reason);
  return null;
end;
$$;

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
    where r.status = 'open' and r.subject_kind is null
    union all
    select 'report'::text, r.id, r.created_at, r.reason, r.detail, si.label, si.body,
           si.author, p.first_name, u.short_name,
           (select count(*)::int from reports r3 where r3.subject_id = r.subject_id),
           p.pen_pals_paused, null::uuid, null::uuid, null::uuid, ul_first_name(r.reporter)
    from reports r
    left join lateral ul_subject_info(r.subject_kind, r.subject_id) si on true
    left join profiles p on p.id = si.author
    left join universities u on u.id = p.university_id
    where r.status = 'open' and r.subject_kind is not null
    order by 3;
end;
$$;

-- close on a new kind takes that thing down; pause also stops their Big Sib
-- and Ask a Grad offers.
create or replace function public.ul_mod_report(p_report uuid, p_action text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare r reports; who uuid;
begin
  if not ul_is_mod() then raise exception 'Reviewers only'; end if;
  if p_action not in ('dismiss', 'close', 'pause') then raise exception 'Unknown action'; end if;
  select * into r from reports where id = p_report and status = 'open' for update;
  if r.id is null then return; end if;
  select coalesce((select author from notebook_pages where id = r.page_id),
                  (select host from open_tables where id = r.table_id),
                  (select si.author from ul_subject_info(r.subject_kind, r.subject_id) si)) into who;
  if p_action in ('close', 'pause') then
    if r.notebook_id is not null then
      update notebooks set status = 'closed', closed_at = now(), closed_by = auth.uid() where id = r.notebook_id and status = 'active';
    end if;
    if r.table_id is not null then update open_tables set status = 'cancelled' where id = r.table_id and status = 'open'; end if;
    case r.subject_kind
      when 'spot' then update campus_spots set status = 'removed' where id = r.subject_id;
      when 'margin' then update spot_margins set status = 'removed' where id = r.subject_id;
      when 'twin_line' then update twin_lines set status = 'removed' where id = r.subject_id;
      when 'sib_note' then
        update sib_pairs set status = 'ended', ended_at = now() where id = (select pair_id from sib_notes where id = r.subject_id);
        delete from sib_notes where id = r.subject_id;
      when 'group_page' then delete from group_pages where id = r.subject_id;
      when 'coffee' then update coffee_requests set status = 'cancelled' where id = r.subject_id;
      when 'crew' then delete from crews where id = r.subject_id;
      else null;
    end case;
  end if;
  if p_action = 'pause' and who is not null then
    update profiles set pen_pals_paused = true where id = who;
    update pen_pal_promises set looking = false where user_id = who;
    update notebooks set status = 'closed', closed_at = now(), closed_by = auth.uid() where status = 'active' and who in (a, b);
    update open_tables set status = 'cancelled' where host = who and status = 'open' and starts_at > now();
    update big_sib_offers set active = false where user_id = who;
    update grad_offers set active = false where user_id = who;
  end if;
  update reports set status = case when p_action = 'dismiss' then 'dismissed' else 'actioned' end,
                     action = p_action, decided_by = auth.uid(), decided_at = now()
    where id = r.id;
end;
$$;

-- ── the minute tick, now pairing twin campuses too ──────────────────────────
create or replace function public.ul_tick() returns void
language plpgsql volatile security definer set search_path = public as $$
declare r record; d date;
begin
  for r in
    select x.id, x.notebook_id, x.page_no, x.author, case when n.a = x.author then n.b else n.a end as reader
    from notebook_pages x join notebooks n on n.id = x.notebook_id
    where not x.landed_notified and x.check_status = 'ok' and x.lands_at <= now() and n.status = 'active'
  loop
    update notebook_pages set landed_notified = true where id = r.id;
    perform ul_notify(r.reader, 'notebook', 'The notebook landed', ul_first_name(r.author) || ' added page ' || r.page_no || '. It''s your turn.', '/notebook/' || r.notebook_id);
  end loop;

  for r in select id, owner, title from firsts where comeback_status = 'pending' and comeback_due <= now() and not comeback_notified loop
    update firsts set comeback_notified = true where id = r.id;
    perform ul_notify(r.owner, 'comeback', 'Comeback check-in', r.title || '. How did it go?', '/firsts');
  end loop;

  for r in select id, owner, title from capsules where opens_at <= now() and not open_notified loop
    update capsules set open_notified = true where id = r.id;
    perform ul_notify(r.owner, 'capsule', 'A letter from an earlier you just opened', r.title, '/capsules');
  end loop;

  for r in select id, title, place from open_tables where status = 'open' and not reminded and starts_at <= now() + interval '30 minutes' and starts_at > now() loop
    update open_tables set reminded = true where id = r.id;
    perform ul_notify(s.user_id, 'table_soon', r.title || ' starts soon', 'At ' || r.place || '. Clink when you get there.', '/campus')
    from table_seats s where s.table_id = r.id;
  end loop;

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

  perform ul_twin_pair();
  perform ul_send_pushes();
end;
$$;

-- ── function grants ─────────────────────────────────────────────────────────
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.proname like 'ul\_%'
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.proname in ('ul_notify', 'ul_notify_mods', 'ul_tick', 'ul_send_pushes', 'ul_first_name', 'ul_table_blocked',
                     'ul_subject_info', 'ul_twin_pair', 'ul_crew_code')
       or f.proname like 'ul\_trg\_%' then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
