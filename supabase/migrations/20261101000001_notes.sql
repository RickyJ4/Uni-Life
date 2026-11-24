-- Notes: the response that comes back when you show a friend a page.
-- Only a friend the page was shared with can write one, one note each per
-- page. The owner sees every note; each friend sees only their own. No
-- replies, no counts. Plus two small setters, so year and gender can be asked
-- later instead of at sign-up.

create table public.page_notes (
  id         uuid primary key default gen_random_uuid(),
  page_id    uuid not null references public.journal_pages(id) on delete cascade,
  author     uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (page_id, author)
);
create index page_notes_page_idx on public.page_notes (page_id);
create index page_notes_author_idx on public.page_notes (author, updated_at desc);
alter table public.page_notes enable row level security;
revoke all on public.page_notes from authenticated, anon;

-- Write or rewrite my note on a page shared with me.
create or replace function public.ul_note_set(p_page uuid, p_body text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := trim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g')); pg journal_pages; chk text; fresh boolean;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into pg from journal_pages where id = p_page;
  if pg.id is null or pg.owner = me or pg.is_private
     or not exists (select 1 from page_people where page_id = p_page and person = me)
     or not ul_are_friends(pg.owner, me) or ul_is_blocked(pg.owner, me) then
    raise exception 'Only friends this page was shared with can leave a note';
  end if;
  if b = '' then raise exception 'Write a line first'; end if;
  if char_length(b) > 200 then raise exception 'One line is plenty'; end if;
  chk := ul_check_text(b);
  -- Friends talk about money; everything else the check flags is refused.
  if chk <> 'ok' and chk <> 'held:money' then raise exception 'Keep it kind: no handles, numbers or links'; end if;
  if (select count(*) from page_notes where author = me and updated_at > now() - interval '1 day') >= 30 then
    raise exception 'That''s a lot of notes today. More tomorrow.';
  end if;
  fresh := not exists (select 1 from page_notes where page_id = p_page and author = me);
  insert into page_notes (page_id, author, body) values (p_page, me, b)
    on conflict (page_id, author) do update set body = excluded.body, updated_at = now();
  if fresh then
    perform ul_notify(pg.owner, 'page_note', ul_first_name(me) || ' left a note', left(b, 120), '/page/' || p_page);
  end if;
end;
$$;

-- Take my own note back.
create or replace function public.ul_note_delete(p_page uuid) returns void
language sql volatile security definer set search_path = public as $$
  delete from page_notes where page_id = p_page and author = auth.uid();
$$;

-- The page's owner can take any note off their page.
create or replace function public.ul_note_remove(p_note uuid) returns void
language sql volatile security definer set search_path = public as $$
  delete from page_notes n using journal_pages j
  where n.id = p_note and j.id = n.page_id and j.owner = auth.uid();
$$;

-- The notes I can see on a page: all of them if it's mine, otherwise my own.
create or replace function public.ul_page_notes(p_page uuid)
returns table (id uuid, author uuid, author_name text, body text, mine boolean, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.author, p.first_name, n.body, n.author = auth.uid(), n.created_at, n.updated_at
  from page_notes n
  join journal_pages j on j.id = n.page_id
  join profiles p on p.id = n.author
  where n.page_id = p_page
    and (n.author = auth.uid()
         or (j.owner = auth.uid() and not ul_is_blocked(j.owner, n.author) and not ul_hidden('page_note', n.id)))
  order by n.created_at;
$$;

-- Notes left on my pages lately, newest first: the home's "Jo left a note".
create or replace function public.ul_notes_on_mine()
returns table (id uuid, page_id uuid, author uuid, author_name text, body text, photo_path text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.page_id, n.author, p.first_name, n.body, j.photo_path, n.created_at
  from page_notes n
  join journal_pages j on j.id = n.page_id
  join profiles p on p.id = n.author
  where j.owner = auth.uid() and n.updated_at > now() - interval '2 days'
    and not ul_is_blocked(j.owner, n.author) and not ul_hidden('page_note', n.id)
  order by n.updated_at desc
  limit 10;
$$;

-- ── asked later instead of at sign-up ───────────────────────────────────────
create or replace function public.ul_set_year(p_year int) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update profiles set year_of_study = greatest(1, least(8, coalesce(p_year, 1))), updated_at = now() where id = auth.uid();
end;
$$;

create or replace function public.ul_set_gender(p_gender text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_gender not in ('woman', 'man', 'nonbinary', 'undisclosed') then raise exception 'Pick one of the options'; end if;
  update profiles set gender = p_gender, updated_at = now() where id = auth.uid();
end;
$$;

-- ── reporting a note ────────────────────────────────────────────────────────
alter table public.reports drop constraint if exists reports_subject_kind_check;
alter table public.reports add constraint reports_subject_kind_check
  check (subject_kind in ('spot', 'margin', 'sib_note', 'twin_line', 'group_page', 'coffee', 'crew', 'drop_answer', 'course_line', 'page_note'));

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
  union all select n.author, n.body, 'Note on a page' from page_notes n where p_kind = 'page_note' and n.id = p_id;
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
    where ns.nspname = 'public' and p.proname in ('ul_note_set', 'ul_note_delete', 'ul_note_remove', 'ul_page_notes', 'ul_notes_on_mine',
                                                  'ul_set_year', 'ul_set_gender', 'ul_report', 'ul_mod_report', 'ul_subject_info')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.proname = 'ul_subject_info' then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
