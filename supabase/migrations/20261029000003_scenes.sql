-- Uni Life: scenes. What you're into turns each class into its own world:
-- a match day, a tour, fashion week, a boss fight or a premiere.

-- ── what you're into ────────────────────────────────────────────────────────
alter table public.profiles
  add column interests text[] not null default '{}'
    check (interests <@ array['sports', 'music', 'fashion', 'gaming', 'film']::text[] and cardinality(interests) <= 5);

create or replace function public.ul_set_interests(p_interests text[]) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); clean text[];
begin
  if me is null then raise exception 'Sign in first'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into clean from unnest(coalesce(p_interests, '{}')) x;
  if not clean <@ array['sports', 'music', 'fashion', 'gaming', 'film']::text[] then
    raise exception 'Pick from sports, music, fashion, gaming or film';
  end if;
  update profiles set interests = clean, updated_at = now() where id = me;
  if not found then raise exception 'Finish setting up your book first'; end if;
end;
$$;

-- ── a scene per class ───────────────────────────────────────────────────────
-- Null means "from what you're into"; the app picks one of your interests.
alter table public.course_enrolments
  add column scene text check (scene in ('sports', 'music', 'fashion', 'gaming', 'film'));

create or replace function public.ul_course_scene(p_code text, p_scene text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c text := ul_course_code(p_code);
begin
  if p_scene is not null and p_scene not in ('sports', 'music', 'fashion', 'gaming', 'film') then
    raise exception 'Pick from sports, music, fashion, gaming or film';
  end if;
  update course_enrolments set scene = p_scene where owner = me and term = ul_my_term() and code = c;
  if not found then raise exception 'Add % first', c; end if;
end;
$$;

-- ── the class page, now with its scene ──────────────────────────────────────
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
    'scene', (select e.scene from course_enrolments e where e.owner = me and e.term = trm and e.code = c),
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

-- Campus cards get the scene too.
drop function if exists public.ul_my_courses();
create or replace function public.ul_my_courses()
returns table (code text, title text, scene text, classmates int, friends jsonb, next_kind text, next_day date, lines_today int)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); v_uni text; v_term text;
begin
  select p.university_id into v_uni from profiles p where p.id = me;
  if v_uni is null then return; end if;
  v_term := ul_my_term();
  return query
    select e.code, e.title, e.scene,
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
