-- Who recorded what. Run once after schema.sql (safe to run again).
-- Adds an append-only log and makes the database itself write the account name on every entry.
begin;
create table if not exists public.petshop_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  email  text,          -- login account; null = changed outside the app (SQL)
  device text,          -- phone label sent by the app, e.g. "SM-A546B #K3F9"
  action text not null, -- insert / update / delete
  col    text not null,
  path   text not null,
  before jsonb,
  after  jsonb
);
create index if not exists petshop_log_email_idx on public.petshop_log (email, id desc);
alter table public.petshop_log enable row level security;
-- the team can read the log; nobody can add, change or erase lines through the app
revoke all on public.petshop_log from anon, authenticated;
grant select on public.petshop_log to authenticated;
drop policy if exists "petshop log read" on public.petshop_log;
create policy "petshop log read" on public.petshop_log for select to authenticated using (public.petshop_is_team());

create or replace function public.petshop_stamp() returns trigger
language plpgsql set search_path = '' as $$
declare em text := lower(auth.jwt() ->> 'email');
begin
  -- 'by' belongs to the app (picked name); the login account goes in 'acct' (creator) and 'uacct' (last editor)
  if em is null then return new; end if;
  new.data := new.data || jsonb_build_object('uacct', em);
  if tg_op = 'INSERT' then
    new.data := new.data || jsonb_build_object('acct', em);
  else
    new.data := (new.data - 'acct') || jsonb_strip_nulls(jsonb_build_object('acct', old.data -> 'acct'));
  end if;
  return new;
end $$;
create or replace function public.petshop_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb; n jsonb; p text; c text;
  dev text := left(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-omd-device', 60);
begin
  if tg_op <> 'INSERT' then o := old.data; p := old.path; c := old.col; end if;
  if tg_op <> 'DELETE' then n := new.data; p := new.path; c := new.col; end if;
  if tg_op = 'UPDATE' and (o - '{by,bd,ub,ud,ut,acct,uacct}'::text[]) = (n - '{by,bd,ub,ud,ut,acct,uacct}'::text[]) then return null; end if;
  insert into public.petshop_log (email, device, action, col, path, before, after)
  values (lower(auth.jwt() ->> 'email'), dev, lower(tg_op), c, p, o, n);
  return null;
end $$;

drop trigger if exists petshop_stamp on public.petshop_docs;
create trigger petshop_stamp before insert or update on public.petshop_docs for each row execute function public.petshop_stamp();
drop trigger if exists petshop_audit on public.petshop_docs;
create trigger petshop_audit after insert or update or delete on public.petshop_docs for each row execute function public.petshop_audit();
commit;
