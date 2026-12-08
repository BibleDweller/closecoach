-- CloseCoach accounts: one row per saved item, readable and writable only by its owner.
-- Run once in Supabase: SQL Editor, New query, paste this, Run. Safe to run again.

create table if not exists public.cc_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 40),
  id text not null check (char_length(id) between 1 and 120),
  data jsonb check (data is null or pg_column_size(data) < 1000000),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

create index if not exists cc_items_user_updated on public.cc_items (user_id, updated_at);

alter table public.cc_items enable row level security;

drop policy if exists "cc_items read own" on public.cc_items;
drop policy if exists "cc_items insert own" on public.cc_items;
drop policy if exists "cc_items update own" on public.cc_items;
drop policy if exists "cc_items delete own" on public.cc_items;
create policy "cc_items read own" on public.cc_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "cc_items insert own" on public.cc_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "cc_items update own" on public.cc_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "cc_items delete own" on public.cc_items for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.cc_items from anon;
grant select, insert, update, delete on public.cc_items to authenticated;

-- The server stamps every change, so devices can ask for "everything since".
create or replace function public.cc_items_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists cc_items_touch on public.cc_items;
create trigger cc_items_touch before insert or update on public.cc_items
for each row execute function public.cc_items_touch();
