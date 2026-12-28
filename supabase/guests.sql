-- Apply after schema.sql. Public clients only receive the redacted snapshot.
begin;
lock table public.rosales in share row exclusive mode;
create function public.rosales_redact(v jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
begin
 case jsonb_typeof(v)
 when 'array' then return coalesce((select jsonb_agg(public.rosales_redact(value) order by ordinality) from jsonb_array_elements(v) with ordinality),'[]'::jsonb);
 when 'object' then return coalesce((select jsonb_object_agg(key,public.rosales_redact(value)) from jsonb_each(v) where key <> 'rating'),'{}'::jsonb);
 else return v;
 end case;
end $$;
revoke execute on function public.rosales_redact(jsonb) from public,anon,authenticated;

create table public.rosales_guest (
 id integer primary key check(id=1), revision bigint not null, payload jsonb not null
);
alter table public.rosales_guest enable row level security;
revoke all on public.rosales_guest from public,anon,authenticated;
grant select on public.rosales_guest to anon,authenticated;
create policy guest_read on public.rosales_guest for select to anon,authenticated using(true);
create function public.rosales_publish() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.rosales_guest(id,revision,payload) values(new.id,new.revision,public.rosales_redact(new.payload))
 on conflict(id) do update set revision=excluded.revision,payload=excluded.payload;
 return new;
end $$;
revoke execute on function public.rosales_publish() from public,anon,authenticated;
create trigger publish_group after insert or update on public.rosales for each row execute function public.rosales_publish();
insert into public.rosales_guest select id,revision,public.rosales_redact(payload) from public.rosales;
alter publication supabase_realtime add table public.rosales_guest;

-- Evaluate each unordered 5v5 partition once. Only player IDs leave the function.
create function public.rosales_draw(ids text[], previous_ids text[] default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare chosen jsonb;
begin
 if cardinality(ids) is distinct from 10 or cardinality(previous_ids)>5 or
 (select count(distinct val) from unnest(ids) val)<>10 then
 raise exception 'Convocatoria inválida';
 end if;
 with players as materialized (
 select p->>'id' id,(p->>'rating')::int rating,(row_number() over(order by p->>'id')-1)::int n
 from public.rosales r cross join lateral jsonb_array_elements(r.payload->'players') p
 where r.id=1 and p->>'id'=any(ids)
 ), options as (
 select array_agg(id order by n) filter(where inside) a,array_agg(id order by n) filter(where not inside) b,
 abs(sum(case when inside then rating else -rating end)) diff
 from generate_series(1,1023,2) mask cross join players
 cross join lateral (select (mask & (1<<n))<>0 inside) z
 where bit_count(mask::bit(10))=5 group by mask having count(*)=10
 ), candidates as (select *,min(diff) over() best from options)
 select case when random()<0.5 then jsonb_build_array(a,b) else jsonb_build_array(b,a) end into chosen
 from candidates where diff<=best+2
 order by (a <@ previous_ids or b <@ previous_ids),random() limit 1;
 if chosen is null then raise exception 'Jugadores inexistentes'; end if;
 return chosen;
end $$;
revoke execute on function public.rosales_draw(text[],text[]) from public;
grant execute on function public.rosales_draw(text[],text[]) to anon,authenticated;
drop policy read_group on public.rosales;
create policy admin_read on public.rosales for select to authenticated using (((select auth.jwt())->'app_metadata'->>'rosales')='admin');
revoke select on public.rosales from anon;
notify pgrst,'reload schema';
commit;
