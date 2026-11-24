-- The Drop, redone for honesty over reach.
-- Answers are anonymous to the campus by default ('anon'); 'friends' shows your
-- name to friends only; 'me' keeps it in your book. Photos are never shown to
-- anyone else. Counts never appear on the home screen.

alter table public.drop_answers
  add column visibility text not null default 'anon' check (visibility in ('me', 'anon', 'friends')),
  add column status     text not null default 'ok' check (status in ('ok', 'removed'));

drop function if exists public.ul_drop_today();
create or replace function public.ul_drop_today()
returns table (day date, prompt text, lands_at timestamptz, is_open boolean, my_body text, my_photo text, my_visibility text, campus_count int)
language plpgsql stable security definer set search_path = public as $$
declare uni text; tz text; d date; c int;
begin
  select p.university_id, u.timezone into uni, tz from profiles p join universities u on u.id = p.university_id where p.id = auth.uid();
  if uni is null then return; end if;
  d := (now() at time zone tz)::date;
  select count(distinct owner)::int into c from drop_answers where university_id = uni and drop_answers.day = d;
  return query
    select d, f.prompt, f.lands_at, now() >= f.lands_at, a.body, a.photo_path, a.visibility, case when c >= 5 then c end
    from ul_drop_for(uni, d) f
    left join drop_answers a on a.owner = auth.uid() and a.day = d;
end;
$$;

drop function if exists public.ul_drop_answer(text, text);
create or replace function public.ul_drop_answer(p_body text, p_photo text default null, p_visibility text default 'anon') returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); t record; uni text; b text := nullif(left(trim(coalesce(p_body, '')), 280), '');
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_visibility not in ('me', 'anon', 'friends') then raise exception 'Pick who sees it'; end if;
  select * into t from ul_drop_today();
  if t.day is null then raise exception 'Finish setting up your book first'; end if;
  if not t.is_open then raise exception 'Today''s Drop hasn''t landed yet'; end if;
  if b is null and p_photo is null then raise exception 'Add a photo or a line'; end if;
  if p_photo is not null and split_part(p_photo, '/', 1) <> me::text then raise exception 'That photo isn''t yours'; end if;
  if p_visibility <> 'me' and b is not null and ul_check_text(b) <> 'ok' then
    raise exception 'Keep handles, numbers and links out of a shared answer';
  end if;
  select university_id into uni from profiles where id = me;
  insert into drop_answers (owner, university_id, day, prompt, body, photo_path, visibility)
  values (me, uni, t.day, t.prompt, b, p_photo, p_visibility)
  on conflict (owner, day) do update
    set body = excluded.body, photo_path = coalesce(excluded.photo_path, drop_answers.photo_path), visibility = excluded.visibility, status = 'ok';
end;
$$;

-- The wall: today's shared answers on my campus. Text only. Anonymous unless
-- the writer chose 'friends' and we are friends.
create or replace function public.ul_drop_wall()
returns table (id uuid, body text, by_name text, mine boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.university_id, (now() at time zone u.timezone)::date as d from profiles p join universities u on u.id = p.university_id where p.id = auth.uid())
  select a.id, a.body,
         case when a.visibility = 'friends' and ul_are_friends(a.owner, me.id) then ul_first_name(a.owner) end,
         a.owner = me.id, a.created_at
  from drop_answers a, me
  where a.university_id = me.university_id and a.day = me.d and a.status = 'ok' and a.body is not null
    and (a.visibility <> 'me' or a.owner = me.id)
    and not ul_is_blocked(a.owner, me.id)
    and not ul_hidden('drop_answer', a.id)
  order by a.created_at desc
  limit 200;
$$;

-- One line for the home screen: someone else's anonymous answer, if there is one.
create or replace function public.ul_drop_peek() returns text
language sql stable security definer set search_path = public as $$
  select w.body from ul_drop_wall() w where not w.mine order by random() limit 1;
$$;

-- Reporting a wall answer.
alter table public.reports drop constraint if exists reports_subject_kind_check;
alter table public.reports add constraint reports_subject_kind_check
  check (subject_kind in ('spot', 'margin', 'sib_note', 'twin_line', 'group_page', 'coffee', 'crew', 'drop_answer'));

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
  union all select a.owner, a.body, 'Drop answer' from drop_answers a where p_kind = 'drop_answer' and a.id = p_id;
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
                     'ul_subject_info', 'ul_twin_pair', 'ul_crew_code')
       or f.proname like 'ul\_trg\_%' then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
