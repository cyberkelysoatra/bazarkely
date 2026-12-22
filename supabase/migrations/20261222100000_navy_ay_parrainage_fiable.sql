-- NAVY-CC-04 : referral only for accounts created within the last 7 days.
create or replace function public.navy_record_referral(p_referrer_partner_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_created timestamptz;
  v_rows integer;
begin
  if v_uid is null then
    raise exception 'navy_record_referral: sign-in required' using errcode = '42501';
  end if;
  select u.created_at into v_created from auth.users u where u.id = v_uid;
  if v_created is null or v_created < now() - interval '7 days' then
    return false;
  end if;
  if not exists (select 1 from public.navy_partners
                  where id = p_referrer_partner_id and status = 'approved' and user_id <> v_uid) then
    return false;
  end if;
  insert into public.navy_referrals (user_id, referrer_partner_id)
  values (v_uid, p_referrer_partner_id)
  on conflict (user_id) do nothing;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

-- What the signed-in account may still do about its own referral.
create or replace function public.navy_my_referral()
returns table (has_referrer boolean, referrer_name text, can_add_until timestamptz)
language plpgsql security definer stable set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'navy_my_referral: sign-in required' using errcode = '42501';
  end if;
  return query
  select (r.user_id is not null),
         case when p.kind = 'epicier' then coalesce(p.shop_name, p.display_name) else p.display_name end,
         case when r.user_id is null and u.created_at >= now() - interval '7 days'
              then u.created_at + interval '7 days' end
    from auth.users u
    left join public.navy_referrals r on r.user_id = u.id
    left join public.navy_partners p on p.id = r.referrer_partner_id
   where u.id = v_uid;
end;
$$;

revoke all on function public.navy_record_referral(uuid) from public, anon;
grant execute on function public.navy_record_referral(uuid) to authenticated;
revoke all on function public.navy_my_referral() from public, anon;
grant execute on function public.navy_my_referral() to authenticated;
