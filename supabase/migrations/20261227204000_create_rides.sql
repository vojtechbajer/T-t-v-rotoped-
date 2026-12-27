create table public.rides (
  id uuid primary key,
  ridden_on date not null,
  minutes integer not null check (minutes between 1 and 1440),
  km numeric(6,2) not null check (km between 0 and 1000),
  kcal integer not null check (kcal between 0 and 10000),
  created_at timestamptz not null default now()
);
create index rides_ridden_on_idx on public.rides (ridden_on);

-- Bez policies: k tabulce se nedá dostat přímo, jen přes funkce níže, které chtějí kód.
alter table public.rides enable row level security;
revoke all on public.rides from anon, authenticated;

create schema private;
create table private.access_code (code_hash text primary key);

create function private.check_code(p_code text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from private.access_code
    where code_hash = encode(sha256(convert_to(coalesce(p_code, ''), 'UTF8')), 'hex')
  ) then
    raise exception 'wrong code' using errcode = '28000';
  end if;
end $$;

create function public.list_rides(p_code text)
returns table (id uuid, ridden_on date, minutes integer, km numeric, kcal integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_code(p_code);
  return query
    select r.id, r.ridden_on, r.minutes, r.km, r.kcal
    from public.rides r order by r.ridden_on, r.created_at;
end $$;

-- Id posílá aplikace, takže opakované odeslání po výpadku nezaloží jízdu dvakrát.
create function public.add_ride(p_code text, p_id uuid, p_ridden_on date, p_minutes integer, p_km numeric, p_kcal integer)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_code(p_code);
  insert into public.rides (id, ridden_on, minutes, km, kcal)
  values (p_id, p_ridden_on, p_minutes, p_km, p_kcal)
  on conflict (id) do nothing;
end $$;

create function public.delete_ride(p_code text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_code(p_code);
  delete from public.rides where id = p_id;
end $$;

-- Volá ji denně Vercel cron, aby Supabase projekt kvůli nečinnosti neuspal.
create function public.ping() returns integer
language sql stable set search_path = '' as $$ select count(*)::integer from (select 1) x $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.list_rides(text), public.add_ride(text, uuid, date, integer, numeric, integer), public.delete_ride(text, uuid), public.ping() from public, authenticated;
grant execute on function public.list_rides(text), public.add_ride(text, uuid, date, integer, numeric, integer), public.delete_ride(text, uuid), public.ping() to anon;
