-- Round the World on by default for 18+, letters held for three days, the sender told
-- where each line was added; "ask them to sign yours"; a nearby wall when your campus is quiet.

-- ── Round the World: everyone 18+ is in unless they switch it off ──────────
alter table public.rtw_members add column active boolean not null default true;

create or replace function public.ul_rtw_hold_secs() returns int
language sql stable security definer set search_path = public as $$ select 3 * ul_seconds_per_day(); $$;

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
  where m.active and p.is_adult and not p.pen_pals_paused
    and not exists (select 1 from rtw_lines l join universities lu on lu.id = l.uni where l.letter_id = p_letter and lu.country_code = u.country_code)
    and not exists (select 1 from rtw_letters h where h.holder = m.user_id and h.status = 'travelling')
    and not exists (select 1 from rtw_lines l where l.letter_id = p_letter and ul_is_blocked(l.author, m.user_id))
  order by random() limit 1;
  update rtw_letters set holder = nxt, holder_since = case when nxt is null then null else now() end where id = p_letter;
  if nxt is not null then
    perform ul_notify(nxt, 'rtw_arrived', 'A letter is waiting for you', 'From ' || (select u.city from rtw_letters r join profiles p on p.id = r.origin join universities u on u.id = p.university_id where r.id = p_letter) || '. Add one line. Yours for three days.', '/letters');
  end if;
end;
$$;

-- Opening the app: join if 18+ (unless switched off), pick up a waiting letter, move on any held too long.
create or replace function public.ul_rtw_claim() returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); my_cc text; l uuid; stale record;
begin
  if me is null then return; end if;
  for stale in select id from rtw_letters where status = 'travelling' and holder is not null and holder_since < now() - make_interval(secs => ul_rtw_hold_secs()) loop
    perform ul_rtw_pass(stale.id);
  end loop;
  if not exists (select 1 from profiles where id = me and is_adult and not pen_pals_paused) then return; end if;
  insert into rtw_members (user_id) values (me) on conflict do nothing;
  if not exists (select 1 from rtw_members where user_id = me and active) then return; end if;
  if exists (select 1 from rtw_letters where holder = me and status = 'travelling') then return; end if;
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
  insert into rtw_members (user_id) values (auth.uid()) on conflict (user_id) do update set active = true;
  perform ul_rtw_claim();
end;
$$;

-- Switch it off: no more letters arrive, and one you're holding moves on.
create or replace function public.ul_rtw_leave() returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); h uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  insert into rtw_members (user_id, active) values (me, false) on conflict (user_id) do update set active = false;
  for h in select id from rtw_letters where holder = me and status = 'travelling' loop perform ul_rtw_pass(h); end loop;
end;
$$;

create or replace function public.ul_rtw_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select active from rtw_members where user_id = auth.uid()), true);
$$;

-- Adding a line tells whoever started the letter where it is now.
create or replace function public.ul_rtw_write(p_letter uuid, p_body text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := trim(coalesce(p_body, '')); n int; org uuid; city text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from rtw_letters where id = p_letter and holder = me and status = 'travelling') then raise exception 'This letter has moved on'; end if;
  if b = '' or char_length(b) > 120 then raise exception 'One line'; end if;
  if ul_check_text(b) <> 'ok' then raise exception 'Keep it friendly: no handles, numbers or links'; end if;
  select count(*) into n from rtw_lines where letter_id = p_letter;
  insert into rtw_lines (letter_id, author, uni, line_no, body) select p_letter, me, university_id, n + 1, b from profiles where id = me;
  select origin into org from rtw_letters where id = p_letter;
  select u.city into city from profiles p join universities u on u.id = p.university_id where p.id = me;
  if n + 1 < 6 and org <> me then
    perform ul_notify(org, 'rtw_moved', 'Line ' || (n + 1) || ' added in ' || coalesce(city, 'somewhere new'), 'Your letter is on its way.', '/letters');
  end if;
  perform ul_rtw_pass(p_letter);
end;
$$;

drop function if exists public.ul_rtw_letters();
create function public.ul_rtw_letters() returns table (
  id uuid, status text, role text, holding boolean, origin_city text, now_city text, line_count int, lines jsonb,
  created_at timestamptz, finished_at timestamptz, holder_until timestamptz)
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
         r.created_at, r.finished_at,
         case when r.holder = auth.uid() and r.status = 'travelling' then r.holder_since + make_interval(secs => ul_rtw_hold_secs()) end
  from rtw_letters r join profiles op on op.id = r.origin join universities ou on ou.id = op.university_id
  where r.holder = auth.uid() or r.origin = auth.uid() or exists (select 1 from rtw_lines x where x.letter_id = r.id and x.author = auth.uid())
  order by (r.holder = auth.uid() and r.status = 'travelling') desc, coalesce(r.finished_at, r.created_at) desc
  limit 20;
$$;

-- ── Sign My Book: ask a friend to sign yours, once a term ──────────────────
create table public.sign_asks (
  asker      uuid not null references public.profiles(id) on delete cascade,
  friend     uuid not null references public.profiles(id) on delete cascade,
  term_end   date not null,
  created_at timestamptz not null default now(),
  primary key (asker, friend, term_end)
);
alter table public.sign_asks enable row level security;
revoke all on public.sign_asks from authenticated, anon;

create or replace function public.ul_ask_sign(p_friend uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); te date; n int;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_friend = me or not ul_are_friends(me, p_friend) or ul_is_blocked(me, p_friend) then raise exception 'Only friends can sign a book'; end if;
  te := ul_term_end(me);
  if exists (select 1 from book_signatures where owner = me and signer = p_friend and term_end = te) then return 'signed'; end if;
  insert into sign_asks (asker, friend, term_end) values (me, p_friend, te) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return 'already'; end if;
  perform ul_notify(p_friend, 'sign_ask', ul_first_name(me) || ' asked you to sign their book',
                    'Sealed till ' || to_char(te, 'FMDD Mon') || '.', '/sign?id=' || me || '&name=' || coalesce(ul_first_name(me), ''));
  return 'sent';
end;
$$;

-- ── The Drop: when your campus is quiet, today's answers from nearby ────────
-- Same city first, then same country, then anywhere. Never names, never photos.
create or replace function public.ul_drop_nearby()
returns table (id uuid, body text, place text, prompt text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.university_id, u.city, u.country_code from profiles p join universities u on u.id = p.university_id where p.id = auth.uid())
  select a.id, a.body, au.short_name || ' · ' || au.city, a.prompt, a.created_at
  from drop_answers a join universities au on au.id = a.university_id, me
  where a.university_id <> me.university_id and a.created_at > now() - interval '24 hours'
    and a.status = 'ok' and a.body is not null and a.visibility <> 'me'
    and not ul_is_blocked(a.owner, me.id) and not ul_hidden('drop_answer', a.id)
  order by (au.city = me.city) desc, (au.country_code = me.country_code) desc, a.created_at desc
  limit 12;
$$;

-- Reporting: answers on the nearby wall can be reported too.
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
    when 'drop_answer' then exists (select 1 from drop_answers a where a.id = p_id and a.visibility <> 'me' and (a.university_id = uni or a.created_at > now() - interval '3 days'))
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

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.proname in (
      'ul_rtw_hold_secs', 'ul_rtw_pass', 'ul_rtw_claim', 'ul_rtw_join', 'ul_rtw_leave', 'ul_rtw_member', 'ul_rtw_write', 'ul_rtw_letters',
      'ul_ask_sign', 'ul_drop_nearby', 'ul_report')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.proname in ('ul_rtw_pass', 'ul_rtw_hold_secs') then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
