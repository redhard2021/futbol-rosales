begin;
create table public.rosales (
 id integer primary key check (id = 1),
 revision bigint not null default 1,
 payload jsonb not null check (
   payload ?& array['players','selected','matches','teams'] and
   jsonb_typeof(payload->'players')='array' and
   jsonb_typeof(payload->'selected')='array' and
   jsonb_array_length(payload->'selected') <= 10 and
   jsonb_typeof(payload->'matches')='array' and
   jsonb_typeof(payload->'teams') in ('array','null')
 )
);
alter table public.rosales enable row level security;
revoke all on public.rosales from public, anon, authenticated;
grant select on public.rosales to anon, authenticated;
grant update(payload) on public.rosales to authenticated;
create policy read_group on public.rosales for select to anon, authenticated using (true);
create policy edit_group on public.rosales for update to authenticated
 using (((select auth.jwt())->'app_metadata'->>'rosales') = 'admin')
 with check (((select auth.jwt())->'app_metadata'->>'rosales') = 'admin');
create function public.rosales_revision() returns trigger language plpgsql set search_path='' as $$
begin
 new.revision := old.revision + 1;
 return new;
end;
$$;
revoke execute on function public.rosales_revision() from public,anon,authenticated;
create trigger bump_revision before update on public.rosales for each row execute function public.rosales_revision();
alter publication supabase_realtime add table public.rosales;
commit;
