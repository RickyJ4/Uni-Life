-- "When you need it" signatures stay sealed for a day, so opening one is never instant.
create or replace function public.ul_signatures() returns table (
  id uuid, signer uuid, signer_name text, seal text, opens_on date, can_open boolean, opened boolean, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.signer, p.first_name, s.seal, s.opens_on,
         case when s.seal = 'need' then s.created_at <= now() - interval '1 day' else s.opens_on <= current_date end,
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
  where id = p_id and owner = auth.uid() and opened_at is null
    and case when seal = 'need' then created_at <= now() - interval '1 day' else opens_on <= current_date end;
$$;

-- Term end by country, not latitude: Nairobi (1° south) runs a northern year,
-- and southern second terms run to early December (USP, UBA, U. de Chile, UCT, Melbourne).
create or replace function public.ul_default_term_end(p uuid, d date default current_date) returns date
language sql stable security definer set search_path = public as $$
  select case
    when coalesce((select u.country_code from profiles pr join universities u on u.id = pr.university_id where pr.id = p), '')
         not in ('AU', 'NZ', 'ZA', 'NA', 'BW', 'LS', 'SZ', 'MZ', 'ZW', 'ZM', 'BR', 'AR', 'CL', 'UY', 'PY', 'PE', 'BO') then
      case
        when extract(month from d) between 8 and 12 and d <= make_date(extract(year from d)::int, 12, 18) then make_date(extract(year from d)::int, 12, 18)
        when extract(month from d) = 12 then make_date(extract(year from d)::int + 1, 4, 30)
        when extract(month from d) between 1 and 4 then make_date(extract(year from d)::int, 4, 30)
        else make_date(extract(year from d)::int, 8, 15)
      end
    else
      case
        when d <= make_date(extract(year from d)::int, 6, 20) then make_date(extract(year from d)::int, 6, 20)
        when d <= make_date(extract(year from d)::int, 12, 5) then make_date(extract(year from d)::int, 12, 5)
        else make_date(extract(year from d)::int + 1, 6, 20)
      end
  end;
$$;
