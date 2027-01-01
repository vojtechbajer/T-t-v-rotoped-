create table public.weights (
  id uuid primary key,
  weighed_on date not null,
  kg numeric(5,2) not null check (kg between 20 and 300),
  created_at timestamptz not null default now()
);
create index weights_weighed_on_idx on public.weights (weighed_on);

-- Stejně jako u jízd: bez policies, dovnitř jen přes funkce, které chtějí kód.
alter table public.weights enable row level security;
revoke all on public.weights from anon, authenticated;

create function public.list_weights(p_code text)
returns table (id uuid, weighed_on date, kg numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_code(p_code);
  return query
    select w.id, w.weighed_on, w.kg
    from public.weights w order by w.weighed_on, w.created_at;
end $$;

create function public.add_weight(p_code text, p_id uuid, p_weighed_on date, p_kg numeric)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_code(p_code);
  insert into public.weights (id, weighed_on, kg)
  values (p_id, p_weighed_on, p_kg)
  on conflict (id) do nothing;
end $$;

create function public.delete_weight(p_code text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_code(p_code);
  delete from public.weights where id = p_id;
end $$;

revoke execute on function public.list_weights(text), public.add_weight(text, uuid, date, numeric), public.delete_weight(text, uuid) from public, authenticated;
grant execute on function public.list_weights(text), public.add_weight(text, uuid, date, numeric), public.delete_weight(text, uuid) to anon;
