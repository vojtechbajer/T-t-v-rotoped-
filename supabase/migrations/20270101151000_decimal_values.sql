-- Doba a kalorie mohou být necelé, stejně jako vzdálenost.
alter table public.rides
  alter column minutes type numeric(6,2),
  alter column kcal type numeric(7,2);

drop function public.list_rides(text);
drop function public.add_ride(text, uuid, date, integer, numeric, integer);

create function public.list_rides(p_code text)
returns table (id uuid, ridden_on date, minutes numeric, km numeric, kcal numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_code(p_code);
  return query
    select r.id, r.ridden_on, r.minutes, r.km, r.kcal
    from public.rides r order by r.ridden_on, r.created_at;
end $$;

-- Id posílá aplikace, takže opakované odeslání po výpadku nezaloží jízdu dvakrát.
create function public.add_ride(p_code text, p_id uuid, p_ridden_on date, p_minutes numeric, p_km numeric, p_kcal numeric)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_code(p_code);
  insert into public.rides (id, ridden_on, minutes, km, kcal)
  values (p_id, p_ridden_on, p_minutes, p_km, p_kcal)
  on conflict (id) do nothing;
end $$;

revoke execute on function public.list_rides(text), public.add_ride(text, uuid, date, numeric, numeric, numeric) from public, authenticated;
grant execute on function public.list_rides(text), public.add_ride(text, uuid, date, numeric, numeric, numeric) to anon;
