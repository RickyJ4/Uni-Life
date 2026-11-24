-- Courses: what you're taking this term.
-- Your list is yours. Friends who take the same course see each other by name.
-- Everyone else on your campus is only ever a count, and only from 3 up, so
-- nobody can be picked out. Nobody can search for you by course.

-- The term a date falls in, matching the app: Sep–Dec autumn, Jan–Apr winter, May–Aug summer.
create or replace function public.ul_term_of(d date) returns text
language sql immutable as $$
  select extract(year from d)::int || '-' ||
    case when extract(month from d) >= 9 then 'autumn' when extract(month from d) <= 4 then 'winter' else 'summer' end;
$$;

-- This term on my campus's clock.
create or replace function public.ul_my_term() returns text
language sql stable security definer set search_path = public as $$
  select ul_term_of((now() at time zone u.timezone)::date)
  from profiles p join universities u on u.id = p.university_id where p.id = auth.uid();
$$;

-- "cmpt120", "Cmpt  120" and "CMPT 120" are the same course.
create or replace function public.ul_course_code(p text) returns text
language sql immutable as $$
  select regexp_replace(regexp_replace(upper(btrim(coalesce(p, ''))), '\s+', ' ', 'g'), '^([A-Z]+) ?([0-9])', '\1 \2');
$$;

create table public.course_enrolments (
  owner         uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  university_id text not null references public.universities(id),
  term          text not null check (term ~ '^[0-9]{4}-(autumn|winter|summer)$'),
  code          text not null check (code ~ '^[A-Z0-9][A-Z0-9 ./-]{1,15}$'),
  title         text check (title is null or char_length(title) between 1 and 60),
  created_at    timestamptz not null default now(),
  primary key (owner, term, code)
);
create index course_enrolments_campus_idx on public.course_enrolments (university_id, term, code);
alter table public.course_enrolments enable row level security;
create policy course_enrolments_own on public.course_enrolments for select using (auth.uid() = owner);
revoke insert, update, delete on public.course_enrolments from authenticated, anon;

create or replace function public.ul_course_add(p_code text, p_title text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); v_uni text; v_term text; c text := ul_course_code(p_code); t text := nullif(btrim(coalesce(p_title, '')), '');
begin
  if me is null then raise exception 'Sign in first'; end if;
  select university_id into v_uni from profiles where id = me;
  if v_uni is null then raise exception 'Finish your book first'; end if;
  if c !~ '^[A-Z0-9][A-Z0-9 ./-]{1,15}$' then raise exception 'Use the course code, like CMPT 120'; end if;
  if t is not null and ul_check_text(t) like 'blocked:%' then raise exception 'Just the course name, please'; end if;
  v_term := ul_my_term();
  if (select count(*) from course_enrolments e where e.owner = me and e.term = v_term) >= 12
     and not exists (select 1 from course_enrolments e where e.owner = me and e.term = v_term and e.code = c) then
    raise exception 'Twelve courses is the most for one term';
  end if;
  insert into course_enrolments (owner, university_id, term, code, title) values (me, v_uni, v_term, c, left(t, 60))
    on conflict (owner, term, code) do update set title = coalesce(excluded.title, course_enrolments.title);
  return c;
end;
$$;

create or replace function public.ul_course_remove(p_code text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  delete from course_enrolments e where e.owner = auth.uid() and e.term = ul_my_term() and e.code = ul_course_code(p_code);
end;
$$;

-- My courses this term, each with the friends taking it and a campus count.
create or replace function public.ul_my_courses()
returns table (code text, title text, classmates int, friends jsonb)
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
         where o.university_id = v_uni and o.term = e.term and o.code = e.code and o.owner <> me and ul_are_friends(me, o.owner))
    from course_enrolments e
    where e.owner = me and e.term = v_term
    order by e.code;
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
