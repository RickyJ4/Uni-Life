-- Uni Life: matchday. Your lineup card gets an MVP (one class a term, your
-- pick) and an opposition: every exam and deadline you've booked.

alter table public.course_enrolments add column mvp boolean not null default false;
create unique index course_enrolments_one_mvp on public.course_enrolments (owner, term) where mvp;

-- One MVP a term. Null clears it.
create or replace function public.ul_course_mvp(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_term text := ul_my_term(); c text := ul_course_code(p_code);
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_code is not null and not exists (select 1 from course_enrolments e where e.owner = me and e.term = v_term and e.code = c) then
    raise exception 'Add % first', c;
  end if;
  update course_enrolments e set mvp = false where e.owner = me and e.term = v_term and e.mvp;
  if p_code is not null then
    update course_enrolments e set mvp = true where e.owner = me and e.term = v_term and e.code = c;
  end if;
end;
$$;

-- The opposition: every show still to come this term, soonest first.
create or replace function public.ul_my_shows()
returns table (code text, kind text, day date, title text)
language sql stable security definer set search_path = public as $$
  select d.code, d.kind, d.day, d.title
  from course_dates d
  join course_enrolments e on e.owner = d.owner and e.term = d.term and e.code = d.code
  where d.owner = auth.uid() and d.term = ul_my_term() and d.day >= current_date
  order by d.day, d.code;
$$;

drop function if exists public.ul_my_courses();
create or replace function public.ul_my_courses()
returns table (code text, title text, scene text, mvp boolean, classmates int, friends jsonb, next_kind text, next_day date, lines_today int)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); v_uni text; v_term text;
begin
  select p.university_id into v_uni from profiles p where p.id = me;
  if v_uni is null then return; end if;
  v_term := ul_my_term();
  return query
    select e.code, e.title, e.scene, e.mvp,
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
