-- Kalorie jsou v zápisu nepovinné.
alter table public.rides alter column kcal drop not null;
