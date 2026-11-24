-- Uni Life: soccer, not "sports". Sports get one scene each (soccer first;
-- cricket, F1 and tennis to follow). Interests keep the order you picked
-- them in, and the first one is your main scene: it styles your team sheet
-- and every class you haven't set yourself.

alter table public.profiles drop constraint if exists profiles_interests_check;
update public.profiles set interests = array_replace(interests, 'sports', 'soccer') where 'sports' = any(interests);
alter table public.profiles add constraint profiles_interests_check
  check (interests <@ array['soccer', 'music', 'fashion', 'gaming', 'film']::text[] and cardinality(interests) <= 5);

alter table public.course_enrolments drop constraint if exists course_enrolments_scene_check;
update public.course_enrolments set scene = 'soccer' where scene = 'sports';
alter table public.course_enrolments add constraint course_enrolments_scene_check
  check (scene in ('soccer', 'music', 'fashion', 'gaming', 'film'));

create or replace function public.ul_set_interests(p_interests text[]) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); clean text[];
begin
  if me is null then raise exception 'Sign in first'; end if;
  -- Once each, in the order picked.
  select coalesce(array_agg(x order by first_at), '{}') into clean
    from (select x, min(ord) first_at from unnest(coalesce(p_interests, '{}')) with ordinality as t(x, ord) group by x) d;
  if not clean <@ array['soccer', 'music', 'fashion', 'gaming', 'film']::text[] then
    raise exception 'Pick from soccer, music, fashion, gaming or film';
  end if;
  update profiles set interests = clean, updated_at = now() where id = me;
  if not found then raise exception 'Finish setting up your book first'; end if;
end;
$$;

create or replace function public.ul_course_scene(p_code text, p_scene text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c text := ul_course_code(p_code);
begin
  if p_scene is not null and p_scene not in ('soccer', 'music', 'fashion', 'gaming', 'film') then
    raise exception 'Pick from soccer, music, fashion, gaming or film';
  end if;
  update course_enrolments set scene = p_scene where owner = me and term = ul_my_term() and code = c;
  if not found then raise exception 'Add % first', c; end if;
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
