-- Class life: every course becomes a place with hype.
--   The tour: your midterm, final and deadlines as show dates, with a count of
--   classmates who have the same date (from 3) and dates classmates added that
--   you don't have yet.
--   The starting lineup: your team sheet for the class. Spots take you, a
--   friend in the class, or a nickname. Friends see where you put them.
--   The drama: an anonymous wall per class on your campus. It opens once three
--   of you are in the class, so no line can be traced to one person.

-- ── the tour ─────────────────────────────────────────────────────────────────
create table public.course_dates (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references public.profiles(id) on delete cascade,
  term       text not null,
  code       text not null,
  kind       text not null check (kind in ('midterm', 'final', 'assignment', 'quiz', 'presentation', 'other')),
  title      text check (title is null or char_length(title) between 1 and 40),
  day        date not null,
  created_at timestamptz not null default now(),
  foreign key (owner, term, code) references public.course_enrolments (owner, term, code) on delete cascade
);
create index course_dates_course_idx on public.course_dates (term, code, kind, day);
alter table public.course_dates enable row level security;
create policy course_dates_own on public.course_dates for select using (auth.uid() = owner);
revoke insert, update, delete on public.course_dates from authenticated, anon;

-- ── the starting lineup ──────────────────────────────────────────────────────
create table public.course_lineups (
  owner      uuid not null references public.profiles(id) on delete cascade,
  term       text not null,
  code       text not null,
  slot       text not null check (slot in ('front_row', 'question', 'notes', 'late', 'snacks', 'captain')),
  person     uuid references public.profiles(id) on delete cascade,
  nickname   text check (nickname is null or char_length(nickname) between 1 and 24),
  updated_at timestamptz not null default now(),
  primary key (owner, term, code, slot),
  check ((person is null) <> (nickname is null)),
  foreign key (owner, term, code) references public.course_enrolments (owner, term, code) on delete cascade
);
alter table public.course_lineups enable row level security;
create policy course_lineups_own on public.course_lineups for select using (auth.uid() = owner);
revoke insert, update, delete on public.course_lineups from authenticated, anon;

-- ── the drama ────────────────────────────────────────────────────────────────
create table public.course_lines (
  id            uuid primary key default gen_random_uuid(),
  university_id text not null references public.universities(id),
  term          text not null,
  code          text not null,
  author        uuid not null references public.profiles(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 200),
  status        text not null default 'ok' check (status in ('ok', 'removed')),
  created_at    timestamptz not null default now()
);
create index course_lines_course_idx on public.course_lines (university_id, term, code, created_at desc);
alter table public.course_lines enable row level security;
revoke all on public.course_lines from authenticated, anon;

-- ── helpers ──────────────────────────────────────────────────────────────────
-- Am I in this course this term? Returns my campus if so.
create or replace function public.ul_my_course_campus(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select e.university_id from course_enrolments e
  where e.owner = auth.uid() and e.term = ul_my_term() and e.code = ul_course_code(p_code);
$$;

-- How many students on a campus are in a course this term.
create or replace function public.ul_course_size(p_uni text, p_term text, p_code text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from course_enrolments e where e.university_id = p_uni and e.term = p_term and e.code = p_code;
$$;

-- ── the tour ─────────────────────────────────────────────────────────────────
create or replace function public.ul_course_date_add(p_code text, p_kind text, p_day date, p_title text default null) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); c text := ul_course_code(p_code); t text := nullif(btrim(coalesce(p_title, '')), ''); id uuid;
begin
  if ul_my_course_campus(c) is null then raise exception 'Add the course first'; end if;
  if p_kind not in ('midterm', 'final', 'assignment', 'quiz', 'presentation', 'other') then raise exception 'Pick what it is'; end if;
  if p_day is null or p_day < current_date - 1 or p_day > current_date + 250 then raise exception 'Pick a date this term'; end if;
  if t is not null and ul_check_text(t) <> 'ok' then raise exception 'Just a short name for it'; end if;
  if (select count(*) from course_dates d where d.owner = me and d.term = ul_my_term() and d.code = c) >= 20 then
    raise exception 'Twenty dates is the most for one course';
  end if;
  insert into course_dates (owner, term, code, kind, title, day) values (me, ul_my_term(), c, p_kind, left(t, 40), p_day) returning course_dates.id into id;
  return id;
end;
$$;

create or replace function public.ul_course_date_remove(p_id uuid) returns void
language sql volatile security definer set search_path = public as $$
  delete from course_dates where id = p_id and owner = auth.uid();
$$;

-- ── the starting lineup ──────────────────────────────────────────────────────
create or replace function public.ul_course_slot(p_code text, p_slot text, p_person uuid default null, p_nickname text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); c text := ul_course_code(p_code); uni text := ul_my_course_campus(p_code);
        nick text := nullif(btrim(coalesce(p_nickname, '')), ''); prev uuid;
        roles constant jsonb := '{"front_row":"Front-row legend","question":"The 2:59 question","notes":"Note saviour","late":"Always late","snacks":"Snack dealer","captain":"Group chat captain"}';
begin
  if uni is null then raise exception 'Add the course first'; end if;
  if not roles ? p_slot then raise exception 'Unknown spot'; end if;
  if p_person is null and nick is null then
    delete from course_lineups l where l.owner = me and l.term = ul_my_term() and l.code = c and l.slot = p_slot;
    return;
  end if;
  if p_person is not null and p_person <> me then
    if not ul_are_friends(me, p_person) then raise exception 'Only friends can go in your lineup'; end if;
    if not exists (select 1 from course_enrolments e where e.owner = p_person and e.term = ul_my_term() and e.code = c and e.university_id = uni) then
      raise exception 'They are not in this course';
    end if;
  end if;
  if nick is not null and ul_check_text(nick) <> 'ok' then raise exception 'Keep the nickname friendly and short'; end if;
  select l.person into prev from course_lineups l where l.owner = me and l.term = ul_my_term() and l.code = c and l.slot = p_slot;
  insert into course_lineups (owner, term, code, slot, person, nickname)
    values (me, ul_my_term(), c, p_slot, p_person, case when p_person is null then left(nick, 24) end)
    on conflict (owner, term, code, slot) do update set person = excluded.person, nickname = excluded.nickname, updated_at = now();
  if p_person is not null and p_person <> me and prev is distinct from p_person then
    perform ul_notify(p_person, 'lineup', ul_first_name(me) || ' put you in their ' || c || ' lineup', roles ->> p_slot,
                      '/course?code=' || replace(c, ' ', '%20'));
  end if;
end;
$$;

-- ── the drama ────────────────────────────────────────────────────────────────
create or replace function public.ul_course_line_add(p_code text, p_body text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); c text := ul_course_code(p_code); uni text := ul_my_course_campus(p_code); b text := btrim(coalesce(p_body, ''));
begin
  if uni is null then raise exception 'Add the course first'; end if;
  if ul_course_size(uni, ul_my_term(), c) < 3 then raise exception 'The drama opens once three of you are in this course'; end if;
  if b = '' then raise exception 'Write a line'; end if;
  if char_length(b) > 200 then raise exception 'One line, 200 characters at most'; end if;
  if ul_check_text(b) <> 'ok' then raise exception 'Keep it about the class: no handles, numbers, links or anything mean'; end if;
  if (select count(*) from course_lines l where l.author = me and l.code = c and l.created_at > now() - interval '1 day') >= 5 then
    raise exception 'Five lines a day per class. Save some drama for tomorrow';
  end if;
  insert into course_lines (university_id, term, code, author, body) values (uni, ul_my_term(), c, me, b);
end;
$$;

create or replace function public.ul_course_lines(p_code text)
returns table (id uuid, body text, mine boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.body, l.author = auth.uid(), l.created_at
  from course_lines l
  where ul_my_course_campus(p_code) is not null
    and l.university_id = ul_my_course_campus(p_code) and l.term = ul_my_term() and l.code = ul_course_code(p_code)
    and l.status = 'ok'
    and not ul_is_blocked(l.author, auth.uid())
    and not ul_hidden('course_line', l.id)
  order by l.created_at desc
  limit 100;
$$;

-- ── the class page ───────────────────────────────────────────────────────────
create or replace function public.ul_course_page(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); c text := ul_course_code(p_code); uni text := ul_my_course_campus(p_code); trm text := ul_my_term();
        n int; result jsonb;
begin
  if uni is null then return null; end if;
  n := ul_course_size(uni, trm, c);
  select jsonb_build_object(
    'code', c,
    'title', (select e.title from course_enrolments e where e.owner = me and e.term = trm and e.code = c),
    'classmates', case when n - 1 >= 3 then n - 1 end,
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.first_name) order by p.first_name), '[]'::jsonb)
                from course_enrolments o join profiles p on p.id = o.owner
                where o.university_id = uni and o.term = trm and o.code = c and o.owner <> me and ul_are_friends(me, o.owner)),
    'wall_open', n >= 3,
    'wall_needs', greatest(0, 3 - n),
    'dates', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'day', d.day,
                'others', (select case when count(distinct o.owner) >= 3 then count(distinct o.owner)::int end
                           from course_dates o join course_enrolments oe on oe.owner = o.owner and oe.term = o.term and oe.code = o.code
                           where oe.university_id = uni and o.term = trm and o.code = c and o.kind = d.kind and o.day = d.day and o.owner <> me))
              order by d.day), '[]'::jsonb)
              from course_dates d where d.owner = me and d.term = trm and d.code = c),
    'suggestions', (select coalesce(jsonb_agg(jsonb_build_object('kind', s.kind, 'day', s.day, 'others', s.n) order by s.day), '[]'::jsonb)
                    from (select o.kind, o.day, count(distinct o.owner)::int n
                          from course_dates o join course_enrolments oe on oe.owner = o.owner and oe.term = o.term and oe.code = o.code
                          where oe.university_id = uni and o.term = trm and o.code = c and o.owner <> me and o.day >= current_date
                            and not exists (select 1 from course_dates m where m.owner = me and m.term = trm and m.code = c and m.kind = o.kind and m.day = o.day)
                          group by o.kind, o.day having count(distinct o.owner) >= 3
                          order by o.day limit 3) s),
    'lineup', (select coalesce(jsonb_agg(jsonb_build_object('slot', l.slot, 'person_id', l.person, 'me', l.person = me,
                 'name', case when l.person is not null then ul_first_name(l.person) else l.nickname end)), '[]'::jsonb)
               from course_lineups l where l.owner = me and l.term = trm and l.code = c
                 and (l.person is null or l.person = me or ul_are_friends(me, l.person))),
    'placed_me', (select coalesce(jsonb_agg(jsonb_build_object('by', ul_first_name(l.owner), 'slot', l.slot) order by l.updated_at desc), '[]'::jsonb)
                  from course_lineups l where l.person = me and l.owner <> me and l.term = trm and l.code = c and ul_are_friends(me, l.owner))
  ) into result;
  return result;
end;
$$;

-- Campus cards: the next show and today's drama, alongside who's in it.
drop function if exists public.ul_my_courses();
create or replace function public.ul_my_courses()
returns table (code text, title text, classmates int, friends jsonb, next_kind text, next_day date, lines_today int)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); v_uni text; v_term text;
begin
  select p.university_id into v_uni from profiles p where p.id = me;
  if v_uni is null then return; end if;
  v_term := ul_my_term();
  return query
    select e.code, e.title,
      (select case when count(*) >= 3 then count(*)::int end
         from course_enrolments o
         where o.university_id = v_uni and o.term = e.term and o.code = e.code and o.owner <> me and not ul_is_blocked(me, o.owner)),
      (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.first_name) order by p.first_name), '[]'::jsonb)
         from course_enrolments o join profiles p on p.id = o.owner
         where o.university_id = v_uni and o.term = e.term and o.code = e.code and o.owner <> me and ul_are_friends(me, o.owner)),
      nd.kind, nd.day,
      case when ul_course_size(v_uni, v_term, e.code) >= 3 then
        (select count(*)::int from course_lines l
         where l.university_id = v_uni and l.term = v_term and l.code = e.code and l.status = 'ok' and l.created_at > now() - interval '1 day')
      end
    from course_enrolments e
    left join lateral (select d.kind, d.day from course_dates d
                       where d.owner = me and d.term = e.term and d.code = e.code and d.day >= current_date
                       order by d.day limit 1) nd on true
    where e.owner = me and e.term = v_term
    order by nd.day nulls last, e.code;
end;
$$;

-- ── reporting a drama line ───────────────────────────────────────────────────
alter table public.reports drop constraint if exists reports_subject_kind_check;
alter table public.reports add constraint reports_subject_kind_check
  check (subject_kind in ('spot', 'margin', 'sib_note', 'twin_line', 'group_page', 'coffee', 'crew', 'drop_answer', 'course_line'));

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
  union all select l.author, l.code || ': ' || l.body, 'Class drama' from course_lines l where p_kind = 'course_line' and l.id = p_id;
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
                     'ul_subject_info', 'ul_twin_pair', 'ul_crew_code', 'ul_course_size')
       or f.proname like 'ul\_trg\_%' then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
