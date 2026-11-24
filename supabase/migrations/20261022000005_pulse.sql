-- The campus pulse: what the home screen shows the second it opens.
-- Counts only, never names. Moods appear once 5+ people have written today.

create or replace function public.ul_campus_pulse()
returns table (students int, wrote_today int, joined_week int, moods jsonb)
language plpgsql stable security definer set search_path = public as $$
declare uni text; tz text; d date; n int;
begin
  select p.university_id, u.timezone into uni, tz from profiles p join universities u on u.id = p.university_id where p.id = auth.uid();
  if uni is null then return; end if;
  d := (now() at time zone tz)::date;
  select count(distinct j.owner)::int into n from journal_pages j join profiles p on p.id = j.owner where p.university_id = uni and j.day = d;
  return query
    select
      (select count(*)::int from profiles where university_id = uni),
      n,
      (select count(*)::int from profiles where university_id = uni and created_at > now() - interval '7 days'),
      case when n >= 5 then
        (select coalesce(jsonb_object_agg(m, c), '{}'::jsonb) from (
           select j.mood m, count(*)::int c from journal_pages j join profiles p on p.id = j.owner
           where p.university_id = uni and j.day = d and j.mood is not null group by j.mood) x)
      end;
end;
$$;

revoke all on function public.ul_campus_pulse() from public, anon;
grant execute on function public.ul_campus_pulse() to authenticated;
