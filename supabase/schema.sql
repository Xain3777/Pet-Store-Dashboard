-- OH MY DOG dashboard: run once in Supabase → SQL Editor → New query → Run

-- 1) Who may use the dashboard (add each partner's login email)
create table if not exists public.team (
  email text primary key
);
alter table public.team enable row level security;
drop policy if exists "team members see team" on public.team;
create policy "team members see team" on public.team
  for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

-- 2) All shop data: one row per document (products/…, sales/…, meta/settings, …)
create table if not exists public.docs (
  path       text primary key,
  col        text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists docs_col_idx on public.docs (col);
alter table public.docs enable row level security;
alter table public.docs replica identity full;

create or replace function public.is_team() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team where lower(email) = lower(auth.jwt() ->> 'email'))
$$;

drop policy if exists "team read"   on public.docs;
drop policy if exists "team insert" on public.docs;
drop policy if exists "team update" on public.docs;
drop policy if exists "team delete" on public.docs;
create policy "team read"   on public.docs for select to authenticated using (public.is_team());
create policy "team insert" on public.docs for insert to authenticated with check (public.is_team());
create policy "team update" on public.docs for update to authenticated using (public.is_team()) with check (public.is_team());
create policy "team delete" on public.docs for delete to authenticated using (public.is_team());

-- 3) Live updates between phones
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- 4) Add the partners' emails (edit these, then run again any time)
-- insert into public.team (email) values
--   ('leen@example.com'), ('ali@example.com'), ('zein@example.com'), ('joulie@example.com')
-- on conflict do nothing;
