-- Things that arrive (Nov 2026): the Pigeonhole's "seen" marks, a push when
-- a friend shows you a page, Sign My Book with Open When seals, Postmark
-- (one postcard a week to a stranger abroad), Round the World (a letter that
-- passes through six countries), campus Lore, and friends across campuses for
-- adults without the ID check. Nothing here is a chat: every exchange is one
-- way, one line, or sealed.

-- ── friends across campuses: adults, by the birth year they gave ────────────
create or replace function public.ul_may_connect(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select pa.university_id = pb.university_id or (pa.is_adult and pb.is_adult)
  from profiles pa, profiles pb where pa.id = a and pb.id = b;
$$;

-- ── seen marks, so "new" means new ──────────────────────────────────────────
create table public.seen_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind    text not null check (kind in ('page', 'note', 'postcard', 'letter', 'signature')),
  item_id uuid not null,
  seen_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);
alter table public.seen_items enable row level security;
create policy seen_items_own on public.seen_items for select using (user_id = auth.uid());
revoke insert, update, delete on public.seen_items from authenticated, anon;

create or replace function public.ul_mark_seen(p_kind text, p_ids uuid[]) returns void
language sql volatile security definer set search_path = public as $$
  insert into seen_items (user_id, kind, item_id)
  select auth.uid(), p_kind, unnest(p_ids) where auth.uid() is not null
  on conflict do nothing;
$$;

create or replace function public.ul_seen(p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from seen_items where user_id = auth.uid() and kind = p_kind and item_id = p_id);
$$;

-- ── a push when a friend shows you a page ───────────────────────────────────
create or replace function public.ul_trg_page_shown() returns trigger
language plpgsql security definer set search_path = public as $$
declare pg journal_pages;
begin
  select * into pg from journal_pages where id = new.page_id;
  if pg.id is null or pg.is_private then return null; end if;
  if exists (select 1 from notifications where user_id = new.person and link = '/page/' || pg.id) then return null; end if;
  perform ul_notify(new.person, 'page_shown', ul_first_name(pg.owner) || ' showed you a page', left(coalesce(nullif(pg.body, ''), pg.prompt, ''), 120), '/page/' || pg.id);
  return null;
end;
$$;
create trigger page_people_shown after insert on public.page_people for each row execute function public.ul_trg_page_shown();

create or replace function public.ul_trg_page_public() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_private and not new.is_private then
    perform ul_notify(pp.person, 'page_shown', ul_first_name(new.owner) || ' showed you a page', left(coalesce(nullif(new.body, ''), new.prompt, ''), 120), '/page/' || new.id)
    from page_people pp
    where pp.page_id = new.id
      and not exists (select 1 from notifications n where n.user_id = pp.person and n.link = '/page/' || new.id);
  end if;
  return null;
end;
$$;
create trigger journal_pages_public after update of is_private on public.journal_pages for each row execute function public.ul_trg_page_public();

-- ── term end: when sealed things open ───────────────────────────────────────
-- No university calendars: a sensible last day by hemisphere, which each
-- student can move once a term.
alter table public.profiles add column term_end date;

create or replace function public.ul_default_term_end(p uuid, d date default current_date) returns date
language sql stable security definer set search_path = public as $$
  select case
    when coalesce((select u.lat from profiles pr join universities u on u.id = pr.university_id where pr.id = p), 1) >= 0 then
      case
        when extract(month from d) between 8 and 12 and d <= make_date(extract(year from d)::int, 12, 18) then make_date(extract(year from d)::int, 12, 18)
        when extract(month from d) = 12 then make_date(extract(year from d)::int + 1, 4, 30)
        when extract(month from d) between 1 and 4 then make_date(extract(year from d)::int, 4, 30)
        else make_date(extract(year from d)::int, 8, 15)
      end
    else
      case
        when d <= make_date(extract(year from d)::int, 6, 20) then make_date(extract(year from d)::int, 6, 20)
        when d <= make_date(extract(year from d)::int, 11, 25) then make_date(extract(year from d)::int, 11, 25)
        else make_date(extract(year from d)::int + 1, 6, 20)
      end
  end;
$$;

create or replace function public.ul_term_end(p uuid) returns date
language sql stable security definer set search_path = public as $$
  select case when pr.term_end is not null and pr.term_end >= current_date then pr.term_end else ul_default_term_end(p) end
  from profiles pr where pr.id = p;
$$;

create or replace function public.ul_my_term_end() returns date
language sql stable security definer set search_path = public as $$
  select ul_term_end(auth.uid());
$$;

create or replace function public.ul_set_term_end(p_day date) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_day < current_date or p_day > current_date + 240 then raise exception 'Pick a day in the next few months'; end if;
  update profiles set term_end = p_day, updated_at = now() where id = auth.uid();
end;
$$;

-- ── Sign My Book, with Open When seals ──────────────────────────────────────
create table public.book_signatures (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references public.profiles(id) on delete cascade,
  signer     uuid not null references public.profiles(id) on delete cascade,
  term_end   date not null,
  body       text not null check (char_length(body) between 1 and 400),
  seal       text not null default 'term' check (seal in ('term', 'exam', 'next_term', 'need')),
  opens_on   date,
  opened_at  timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner, signer, term_end)
);
create index book_signatures_owner_idx on public.book_signatures (owner, term_end);
alter table public.book_signatures enable row level security;
revoke all on public.book_signatures from authenticated, anon;

-- The day a seal breaks. "need" has none: the owner opens it when they want.
create or replace function public.ul_seal_day(p_owner uuid, p_seal text) returns date
language sql stable security definer set search_path = public as $$
  select case p_seal
    when 'term' then ul_term_end(p_owner)
    when 'next_term' then ul_term_end(p_owner) + 21
    when 'exam' then coalesce(
      (select max(d.day) from course_dates d where d.owner = p_owner and d.kind = 'final' and d.day >= current_date and d.day <= ul_term_end(p_owner) + 30),
      (select max(d.day) from course_dates d where d.owner = p_owner and d.day >= current_date and d.day <= ul_term_end(p_owner) + 30),
      ul_term_end(p_owner))
    else null
  end;
$$;

create or replace function public.ul_sign_book(p_owner uuid, p_body text, p_seal text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := trim(coalesce(p_body, '')); chk text; te date; fresh boolean;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_owner = me then raise exception 'Friends sign your book, not you'; end if;
  if not ul_are_friends(me, p_owner) or ul_is_blocked(me, p_owner) then raise exception 'Only friends can sign a book'; end if;
  if p_seal not in ('term', 'exam', 'next_term', 'need') then raise exception 'Pick when it opens'; end if;
  if b = '' then raise exception 'Write something first'; end if;
  if char_length(b) > 400 then raise exception 'Keep it to a few lines'; end if;
  chk := ul_check_text(b);
  if chk <> 'ok' and chk <> 'held:money' then raise exception 'Keep it kind: no handles, numbers or links'; end if;
  if (select count(*) from book_signatures where signer = me and updated_at > now() - interval '1 day') >= 20 then
    raise exception 'That''s a lot of signing today. More tomorrow.';
  end if;
  te := ul_term_end(p_owner);
  fresh := not exists (select 1 from book_signatures where owner = p_owner and signer = me and term_end = te);
  insert into book_signatures (owner, signer, term_end, body, seal, opens_on)
  values (p_owner, me, te, b, p_seal, ul_seal_day(p_owner, p_seal))
  on conflict (owner, signer, term_end) do update
    set body = excluded.body, seal = excluded.seal, opens_on = excluded.opens_on, updated_at = now()
    where book_signatures.opened_at is null;
  if fresh then
    perform ul_notify(p_owner, 'signature', ul_first_name(me) || ' signed your book',
      case when p_seal = 'need' then 'Sealed. Open it when you need it.' else 'Sealed until ' || to_char(ul_seal_day(p_owner, p_seal), 'FMDD Mon') end,
      '/signatures');
  end if;
end;
$$;

create or replace function public.ul_unsign_book(p_owner uuid) returns void
language sql volatile security definer set search_path = public as $$
  delete from book_signatures where owner = p_owner and signer = auth.uid() and opened_at is null;
$$;

-- My book's signatures. Words show only once the seal breaks.
create or replace function public.ul_signatures() returns table (
  id uuid, signer uuid, signer_name text, seal text, opens_on date, can_open boolean, opened boolean, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.signer, p.first_name, s.seal, s.opens_on,
         (s.seal = 'need' or s.opens_on <= current_date),
         s.opened_at is not null,
         case when s.opened_at is not null or (s.seal <> 'need' and s.opens_on <= current_date) then s.body end,
         s.created_at
  from book_signatures s join profiles p on p.id = s.signer
  where s.owner = auth.uid() and not ul_is_blocked(s.owner, s.signer) and not ul_hidden('signature', s.id)
  order by s.created_at;
$$;

create or replace function public.ul_signature_open(p_id uuid) returns void
language sql volatile security definer set search_path = public as $$
  update book_signatures set opened_at = now()
  where id = p_id and owner = auth.uid() and opened_at is null and (seal = 'need' or opens_on <= current_date);
$$;

-- What I wrote in a friend's book this term (to edit it before it opens).
create or replace function public.ul_my_signature(p_owner uuid) returns table (body text, seal text, opens_on date, opened boolean)
language sql stable security definer set search_path = public as $$
  select s.body, s.seal, s.opens_on, s.opened_at is not null
  from book_signatures s where s.owner = p_owner and s.signer = auth.uid() and s.term_end = ul_term_end(p_owner);
$$;

-- ── Postmark: one postcard a week, to and from somewhere you didn't pick ────
create table public.postcards (
  id          uuid primary key default gen_random_uuid(),
  sender      uuid not null references public.profiles(id) on delete cascade,
  from_uni    text not null references public.universities(id),
  week        date not null,
  body        text not null default '' check (char_length(body) <= 140),
  photo_path  text,
  recipient   uuid references public.profiles(id) on delete set null,
  sent_at     timestamptz not null default now(),
  assigned_at timestamptz,
  lands_at    timestamptz,
  opened_at   timestamptz,
  status      text not null default 'ok' check (status in ('ok', 'removed')),
  check (char_length(body) > 0 or photo_path is not null),
  unique (sender, week)
);
create index postcards_pool_idx on public.postcards (sent_at) where recipient is null and status = 'ok';
create index postcards_recipient_idx on public.postcards (recipient);
alter table public.postcards enable row level security;
revoke all on public.postcards from authenticated, anon;

create or replace function public.ul_postcard_send(p_body text, p_photo text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := trim(coalesce(p_body, '')); my_uni text; my_cc text; wk date := date_trunc('week', now())::date; c postcards; km int;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from profiles where id = me and is_adult and not pen_pals_paused) then raise exception 'Postcards abroad are for students who are 18 or over'; end if;
  if b = '' and p_photo is null then raise exception 'Add a photo or a line'; end if;
  if char_length(b) > 140 then raise exception 'One line fits on a postcard'; end if;
  if b <> '' and ul_check_text(b) <> 'ok' then raise exception 'Keep it about your campus: no handles, numbers or links'; end if;
  if p_photo is not null and split_part(p_photo, '/', 1) <> me::text then raise exception 'That photo isn''t yours'; end if;
  if exists (select 1 from postcards where sender = me and week = wk) then raise exception 'One postcard a week. Next one Monday.'; end if;
  select pr.university_id, u.country_code into my_uni, my_cc from profiles pr join universities u on u.id = pr.university_id where pr.id = me;
  insert into postcards (sender, from_uni, week, body, photo_path) values (me, my_uni, wk, b, p_photo);
  -- Sending earns one back: the oldest card waiting from another country.
  select pc.* into c from postcards pc join universities u on u.id = pc.from_uni
  where pc.recipient is null and pc.status = 'ok' and pc.sender <> me and u.country_code <> my_cc
    and pc.sent_at > now() - interval '21 days' and not ul_is_blocked(me, pc.sender)
    and not exists (select 1 from postcards o where o.recipient = me and o.sender = pc.sender)
  order by pc.sent_at limit 1 for update of pc skip locked;
  if c.id is not null then
    select ul_km(u1.lat, u1.lon, u2.lat, u2.lon) into km from universities u1, universities u2 where u1.id = c.from_uni and u2.id = my_uni;
    update postcards set recipient = me, assigned_at = now(),
      lands_at = now() + make_interval(secs => greatest(1, least(3, ceil(coalesce(km, 4000) / 4000.0)::int)) * ul_seconds_per_day())
    where id = c.id;
    perform ul_notify(me, 'postcard', 'A postcard is on its way', 'From ' || (select city || ', ' || country from universities where id = c.from_uni), '/postcards');
  end if;
end;
$$;

-- Cards to me (words and photo only once landed) and the one I sent this week.
create or replace function public.ul_postcards() returns table (
  id uuid, mine boolean, from_city text, from_country text, from_cc text, to_city text, body text, photo_path text,
  lands_at timestamptz, landed boolean, opened boolean, sent_at timestamptz)
language sql stable security definer set search_path = public as $$
  select pc.id, false, u.city, u.country, u.country_code, null::text,
         case when pc.lands_at <= now() then pc.body end, case when pc.lands_at <= now() then pc.photo_path end,
         pc.lands_at, pc.lands_at <= now(), pc.opened_at is not null, pc.sent_at
  from postcards pc join universities u on u.id = pc.from_uni
  where pc.recipient = auth.uid() and pc.status = 'ok' and not ul_is_blocked(pc.recipient, pc.sender) and not ul_hidden('postcard', pc.id)
  union all
  select pc.id, true, u.city, u.country, u.country_code,
         (select u2.city || ', ' || u2.country from profiles r join universities u2 on u2.id = r.university_id where r.id = pc.recipient and pc.lands_at <= now()),
         pc.body, pc.photo_path, pc.lands_at, coalesce(pc.lands_at <= now(), false), pc.opened_at is not null, pc.sent_at
  from postcards pc join universities u on u.id = pc.from_uni
  where pc.sender = auth.uid() and pc.sent_at > now() - interval '35 days'
  order by 12 desc;
$$;

create or replace function public.ul_postcard_open(p_id uuid) returns void
language sql volatile security definer set search_path = public as $$
  update postcards set opened_at = now() where id = p_id and recipient = auth.uid() and lands_at <= now() and opened_at is null;
$$;

-- ── Round the World: one letter, six countries, one line each ───────────────
create table public.rtw_members (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now()
);
alter table public.rtw_members enable row level security;
revoke all on public.rtw_members from authenticated, anon;

create table public.rtw_letters (
  id           uuid primary key default gen_random_uuid(),
  origin       uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'travelling' check (status in ('travelling', 'home')),
  holder       uuid references public.profiles(id) on delete set null,
  holder_since timestamptz,
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index rtw_letters_holder_idx on public.rtw_letters (holder);
alter table public.rtw_letters enable row level security;
revoke all on public.rtw_letters from authenticated, anon;

create table public.rtw_lines (
  id         uuid primary key default gen_random_uuid(),
  letter_id  uuid not null references public.rtw_letters(id) on delete cascade,
  author     uuid not null references public.profiles(id) on delete cascade,
  uni        text not null references public.universities(id),
  line_no    int not null check (line_no between 1 and 6),
  body       text not null check (char_length(body) between 1 and 120),
  status     text not null default 'ok' check (status in ('ok', 'removed')),
  created_at timestamptz not null default now(),
  unique (letter_id, line_no),
  unique (letter_id, author)
);
alter table public.rtw_lines enable row level security;
revoke all on public.rtw_lines from authenticated, anon;

-- Hand the letter on: to a member in a country it hasn't visited, or home after six lines.
create or replace function public.ul_rtw_pass(p_letter uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare n int; nxt uuid; org uuid;
begin
  select count(*) into n from rtw_lines where letter_id = p_letter;
  select origin into org from rtw_letters where id = p_letter;
  if n >= 6 then
    update rtw_letters set status = 'home', holder = null, holder_since = null, finished_at = now() where id = p_letter;
    perform ul_notify(l.author, 'rtw_home', case when l.author = org then 'Your letter came home' else 'A letter you wrote in came home' end,
                      'Six countries. See the route.', '/letters')
    from rtw_lines l where l.letter_id = p_letter;
    return;
  end if;
  select m.user_id into nxt
  from rtw_members m join profiles p on p.id = m.user_id join universities u on u.id = p.university_id
  where p.is_adult and not p.pen_pals_paused
    and not exists (select 1 from rtw_lines l join universities lu on lu.id = l.uni where l.letter_id = p_letter and lu.country_code = u.country_code)
    and not exists (select 1 from rtw_letters h where h.holder = m.user_id and h.status = 'travelling')
    and not exists (select 1 from rtw_lines l where l.letter_id = p_letter and ul_is_blocked(l.author, m.user_id))
  order by random() limit 1;
  update rtw_letters set holder = nxt, holder_since = case when nxt is null then null else now() end where id = p_letter;
  if nxt is not null then
    perform ul_notify(nxt, 'rtw_arrived', 'A letter reached you', 'From ' || (select u.city from rtw_letters r join profiles p on p.id = r.origin join universities u on u.id = p.university_id where r.id = p_letter) || '. Add one line and pass it on.', '/letters');
  end if;
end;
$$;

create or replace function public.ul_rtw_start(p_body text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := trim(coalesce(p_body, '')); lid uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from profiles where id = me and is_adult and not pen_pals_paused) then raise exception 'Round the World is for students who are 18 or over'; end if;
  if b = '' or char_length(b) > 120 then raise exception 'One line starts it'; end if;
  if ul_check_text(b) <> 'ok' then raise exception 'Keep it friendly: no handles, numbers or links'; end if;
  if exists (select 1 from rtw_letters where origin = me and status = 'travelling') then raise exception 'Your letter is still travelling'; end if;
  insert into rtw_members (user_id) values (me) on conflict do nothing;
  insert into rtw_letters (origin) values (me) returning id into lid;
  insert into rtw_lines (letter_id, author, uni, line_no, body) select lid, me, university_id, 1, b from profiles where id = me;
  perform ul_rtw_pass(lid);
end;
$$;

-- Joining, or opening the app: pick up a letter that's waiting, and move on any left too long.
create or replace function public.ul_rtw_claim() returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); my_cc text; l uuid; stale record;
begin
  if me is null or not exists (select 1 from rtw_members where user_id = me) then return; end if;
  for stale in select id from rtw_letters where status = 'travelling' and holder is not null and holder_since < now() - make_interval(secs => 2 * ul_seconds_per_day()) loop
    perform ul_rtw_pass(stale.id);
  end loop;
  if exists (select 1 from rtw_letters where holder = me and status = 'travelling') then return; end if;
  if not exists (select 1 from profiles where id = me and is_adult and not pen_pals_paused) then return; end if;
  select u.country_code into my_cc from profiles p join universities u on u.id = p.university_id where p.id = me;
  select r.id into l from rtw_letters r
  where r.status = 'travelling' and r.holder is null
    and not exists (select 1 from rtw_lines x join universities xu on xu.id = x.uni where x.letter_id = r.id and xu.country_code = my_cc)
    and not exists (select 1 from rtw_lines x where x.letter_id = r.id and (x.author = me or ul_is_blocked(x.author, me)))
  order by r.created_at limit 1 for update skip locked;
  if l is not null then update rtw_letters set holder = me, holder_since = now() where id = l; end if;
end;
$$;

create or replace function public.ul_rtw_join() returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and is_adult) then raise exception 'Round the World is for students who are 18 or over'; end if;
  insert into rtw_members (user_id) values (auth.uid()) on conflict do nothing;
  perform ul_rtw_claim();
end;
$$;

create or replace function public.ul_rtw_write(p_letter uuid, p_body text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := trim(coalesce(p_body, '')); n int;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from rtw_letters where id = p_letter and holder = me and status = 'travelling') then raise exception 'This letter has moved on'; end if;
  if b = '' or char_length(b) > 120 then raise exception 'One line'; end if;
  if ul_check_text(b) <> 'ok' then raise exception 'Keep it friendly: no handles, numbers or links'; end if;
  select count(*) into n from rtw_lines where letter_id = p_letter;
  insert into rtw_lines (letter_id, author, uni, line_no, body) select p_letter, me, university_id, n + 1, b from profiles where id = me;
  perform ul_rtw_pass(p_letter);
end;
$$;

create or replace function public.ul_rtw_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from rtw_members where user_id = auth.uid());
$$;

-- Letters I'm holding, started, or wrote in. Lines carry place, never names.
create or replace function public.ul_rtw_letters() returns table (
  id uuid, status text, role text, holding boolean, origin_city text, now_city text, line_count int, lines jsonb, created_at timestamptz, finished_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.status,
         case when r.origin = auth.uid() then 'origin' when r.holder = auth.uid() then 'holder' else 'writer' end,
         r.holder = auth.uid() and r.status = 'travelling',
         ou.city,
         (select hu.city from profiles hp join universities hu on hu.id = hp.university_id where hp.id = r.holder),
         (select count(*)::int from rtw_lines x where x.letter_id = r.id),
         (select coalesce(jsonb_agg(jsonb_build_object(
                   'id', x.id, 'n', x.line_no, 'city', xu.city, 'country', xu.country, 'cc', xu.country_code, 'lat', xu.lat, 'lon', xu.lon,
                   'body', case when x.status = 'ok' and not ul_hidden('rtw_line', x.id) then x.body end,
                   'mine', x.author = auth.uid()) order by x.line_no), '[]'::jsonb)
          from rtw_lines x join universities xu on xu.id = x.uni where x.letter_id = r.id),
         r.created_at, r.finished_at
  from rtw_letters r join profiles op on op.id = r.origin join universities ou on ou.id = op.university_id
  where r.holder = auth.uid() or r.origin = auth.uid() or exists (select 1 from rtw_lines x where x.letter_id = r.id and x.author = auth.uid())
  order by (r.holder = auth.uid() and r.status = 'travelling') desc, coalesce(r.finished_at, r.created_at) desc
  limit 20;
$$;

-- ── campus Lore: the words only your campus uses ────────────────────────────
create table public.lore (
  id            uuid primary key default gen_random_uuid(),
  university_id text not null references public.universities(id),
  author        uuid not null references public.profiles(id) on delete cascade,
  term          text not null check (char_length(term) between 1 and 40),
  meaning       text not null check (char_length(meaning) between 1 and 160),
  status        text not null default 'ok' check (status in ('ok', 'removed')),
  created_at    timestamptz not null default now()
);
create unique index lore_term_idx on public.lore (university_id, lower(term));
alter table public.lore enable row level security;
revoke all on public.lore from authenticated, anon;

create or replace function public.ul_lore_add(p_term text, p_meaning text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := trim(coalesce(p_term, '')); m text := trim(coalesce(p_meaning, '')); uni text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if t = '' or m = '' then raise exception 'The word and what it means'; end if;
  if char_length(t) > 40 or char_length(m) > 160 then raise exception 'Shorter: a word and one line'; end if;
  if ul_check_text(t || ' ' || m) <> 'ok' then raise exception 'Keep it about the campus: no names, handles, numbers or links'; end if;
  if (select count(*) from lore where author = me and created_at > now() - interval '1 day') >= 3 then raise exception 'Three a day. More tomorrow.'; end if;
  select university_id into uni from profiles where id = me;
  if exists (select 1 from lore where university_id = uni and lower(term) = lower(t)) then raise exception 'Your campus already has that one'; end if;
  insert into lore (university_id, author, term, meaning) values (uni, me, t, m);
end;
$$;

-- Anything reported three times stays off Home until a reviewer looks.
create or replace function public.ul_lore_ok(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(distinct reporter) from reports where subject_kind = 'lore' and subject_id = p_id and status = 'open') < 3;
$$;

create or replace function public.ul_lore() returns table (id uuid, term text, meaning text, mine boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.term, l.meaning, l.author = auth.uid(), l.created_at
  from lore l
  where l.university_id = (select university_id from profiles where id = auth.uid())
    and l.status = 'ok' and not ul_hidden('lore', l.id) and ul_lore_ok(l.id)
  order by l.created_at desc limit 200;
$$;

-- Today's word: the same for the whole campus, a new one each morning.
create or replace function public.ul_lore_today() returns table (id uuid, term text, meaning text)
language sql stable security definer set search_path = public as $$
  select l.id, l.term, l.meaning
  from lore l
  where l.university_id = (select university_id from profiles where id = auth.uid())
    and l.status = 'ok' and l.created_at < now() - interval '6 hours'
    and not ul_hidden('lore', l.id) and ul_lore_ok(l.id)
  order by md5(l.id::text || current_date::text) limit 1;
$$;

-- ── photos: a landed postcard's photo is readable by its recipient ──────────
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
    )
    or exists (
      select 1 from postcards pc where pc.photo_path = p_name and pc.status = 'ok'
        and ((pc.recipient = auth.uid() and pc.lands_at <= now()) or ul_is_mod())
    );
$$;

-- ── reporting the new things ────────────────────────────────────────────────
alter table public.reports drop constraint if exists reports_subject_kind_check;
alter table public.reports add constraint reports_subject_kind_check
  check (subject_kind in ('spot', 'margin', 'sib_note', 'twin_line', 'group_page', 'coffee', 'crew', 'drop_answer', 'course_line', 'page_note',
                          'signature', 'postcard', 'rtw_line', 'lore'));

create or replace function public.ul_subject_info(p_kind text, p_id uuid)
returns table (author uuid, body text, label text)
language sql stable security definer set search_path = public as $$
  select s.created_by, s.name || coalesce(' · ' || s.tip, ''), 'Map pin' from campus_spots s where p_kind = 'spot' and s.id = p_id
  union all select m.author, m.body, 'Margin note' from spot_margins m where p_kind = 'margin' and m.id = p_id
  union all select n.author, n.body, 'Big Sib page' from sib_notes n where p_kind = 'sib_note' and n.id = p_id
  union all select l.author, l.body, 'Twin campus page' from twin_lines l where p_kind = 'twin_line' and l.id = p_id
  union all select g.author, g.body, 'Flat book page' from group_pages g where p_kind = 'group_page' and g.id = p_id
  union all select c.student, c.note || coalesce(' · ' || c.place, ''), 'Coffee' from coffee_requests c where p_kind = 'coffee' and c.id = p_id
  union all select c.created_by, c.name, 'Field Brief crew' from crews c where p_kind = 'crew' and c.id = p_id
  union all select a.owner, a.body, 'Drop answer' from drop_answers a where p_kind = 'drop_answer' and a.id = p_id
  union all select l.author, l.code || ': ' || l.body, 'Class drama' from course_lines l where p_kind = 'course_line' and l.id = p_id
  union all select n.author, n.body, 'Note on a page' from page_notes n where p_kind = 'page_note' and n.id = p_id
  union all select s.signer, s.body, 'Book signature' from book_signatures s where p_kind = 'signature' and s.id = p_id
  union all select pc.sender, coalesce(nullif(pc.body, ''), '[photo]'), 'Postcard' from postcards pc where p_kind = 'postcard' and pc.id = p_id
  union all select l.author, l.body, 'Round the World line' from rtw_lines l where p_kind = 'rtw_line' and l.id = p_id
  union all select l.author, l.term || ': ' || l.meaning, 'Campus lore' from lore l where p_kind = 'lore' and l.id = p_id;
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
    when 'drop_answer' then exists (select 1 from drop_answers a where a.id = p_id and a.university_id = uni and a.visibility <> 'me')
    when 'course_line' then exists (select 1 from course_lines l where l.id = p_id and l.university_id = uni and ul_my_course_campus(l.code) = uni)
    when 'page_note' then exists (select 1 from page_notes n join journal_pages j on j.id = n.page_id where n.id = p_id and j.owner = me)
    when 'signature' then exists (select 1 from book_signatures s where s.id = p_id and s.owner = me)
    when 'postcard' then exists (select 1 from postcards pc where pc.id = p_id and pc.recipient = me)
    when 'rtw_line' then exists (select 1 from rtw_lines l join rtw_letters r on r.id = l.letter_id where l.id = p_id
                                  and (r.holder = me or r.origin = me or exists (select 1 from rtw_lines x where x.letter_id = r.id and x.author = me)))
    when 'lore' then exists (select 1 from lore l where l.id = p_id and l.university_id = uni)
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
      when 'drop_answer' then update drop_answers set status = 'removed' where id = r.subject_id;
      when 'course_line' then update course_lines set status = 'removed' where id = r.subject_id;
      when 'page_note' then delete from page_notes where id = r.subject_id;
      when 'signature' then delete from book_signatures where id = r.subject_id;
      when 'postcard' then update postcards set status = 'removed' where id = r.subject_id;
      when 'rtw_line' then update rtw_lines set status = 'removed' where id = r.subject_id;
      when 'lore' then update lore set status = 'removed' where id = r.subject_id;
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
    delete from rtw_members where user_id = who;
    update rtw_letters set holder = null, holder_since = null where holder = who;
  end if;
  update reports set status = case when p_action = 'dismiss' then 'dismissed' else 'actioned' end,
                     action = p_action, decided_by = auth.uid(), decided_at = now()
    where id = r.id;
end;
$$;

-- ── function grants ─────────────────────────────────────────────────────────
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.proname in (
      'ul_may_connect', 'ul_mark_seen', 'ul_seen', 'ul_trg_page_shown', 'ul_trg_page_public',
      'ul_default_term_end', 'ul_term_end', 'ul_my_term_end', 'ul_set_term_end',
      'ul_seal_day', 'ul_sign_book', 'ul_unsign_book', 'ul_signatures', 'ul_signature_open', 'ul_my_signature',
      'ul_postcard_send', 'ul_postcards', 'ul_postcard_open',
      'ul_rtw_pass', 'ul_rtw_start', 'ul_rtw_claim', 'ul_rtw_join', 'ul_rtw_write', 'ul_rtw_member', 'ul_rtw_letters',
      'ul_lore_add', 'ul_lore_ok', 'ul_lore', 'ul_lore_today',
      'ul_can_read_photo', 'ul_subject_info', 'ul_report', 'ul_mod_report')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.proname in ('ul_trg_page_shown', 'ul_trg_page_public', 'ul_subject_info', 'ul_rtw_pass', 'ul_seal_day', 'ul_default_term_end') then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
