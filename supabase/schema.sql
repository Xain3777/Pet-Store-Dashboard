-- OH MY DOG dashboard: run once in Supabase → SQL Editor → New query → Run

-- 1) Who may use the dashboard (add each partner's login email)
create table if not exists public.petshop_team (
  email text primary key
);
alter table public.petshop_team enable row level security;
drop policy if exists "petshop team sees self" on public.petshop_team;
create policy "petshop team sees self" on public.petshop_team
  for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

-- 2) All shop data: one row per document (products/…, sales/…, meta/settings, …)
create table if not exists public.petshop_docs (
  path       text primary key,
  col        text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists petshop_docs_col_idx on public.petshop_docs (col);
alter table public.petshop_docs enable row level security;
alter table public.petshop_docs replica identity full;

create or replace function public.petshop_is_team() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.petshop_team where lower(email) = lower(auth.jwt() ->> 'email'))
$$;

drop policy if exists "petshop read"   on public.petshop_docs;
drop policy if exists "petshop insert" on public.petshop_docs;
drop policy if exists "petshop update" on public.petshop_docs;
drop policy if exists "petshop delete" on public.petshop_docs;
create policy "petshop read"   on public.petshop_docs for select to authenticated using (public.petshop_is_team());
create policy "petshop insert" on public.petshop_docs for insert to authenticated with check (public.petshop_is_team());
create policy "petshop update" on public.petshop_docs for update to authenticated using (public.petshop_is_team()) with check (public.petshop_is_team());
create policy "petshop delete" on public.petshop_docs for delete to authenticated using (public.petshop_is_team());

-- 3) Live updates between phones
do $$ begin
  alter publication supabase_realtime add table public.petshop_docs;
exception when duplicate_object then null; end $$;

-- 4) Add the partners' emails (edit these, then run again any time)
-- insert into public.petshop_team (email) values
--   ('leen@example.com'), ('ali@example.com'), ('zein@example.com'), ('joulie@example.com')
-- on conflict do nothing;
