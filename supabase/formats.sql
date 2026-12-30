-- Apply after groups.sql. Missing size means a legacy 5v5 game.
begin;
alter table public.rosales drop constraint rosales_payload_check,
 add constraint rosales_payload_check check (
   payload ?& array['players','selected','matches','teams'] and
   jsonb_typeof(payload->'players')='array' and
   jsonb_typeof(payload->'selected')='array' and
   coalesce(payload->'size','5'::jsonb) in ('5','7','8','11') and
   jsonb_array_length(payload->'selected') <= 2*coalesce((payload->>'size')::int,5) and
   jsonb_typeof(payload->'matches')='array' and
   (payload->'teams'='null'::jsonb or (
     jsonb_typeof(payload->'teams')='array' and jsonb_array_length(payload->'teams')=2 and
     jsonb_array_length(payload->'teams'->0)=coalesce((payload->>'size')::int,5) and
     jsonb_array_length(payload->'teams'->1)=coalesce((payload->>'size')::int,5)
   ))
 );

create or replace function public.rosales_draw(ids text[],previous_ids text[] default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 n integer:=cardinality(ids)/2;
 points integer[];
 ordered_ids text[];
 previous_mask integer;
 chosen integer;
begin
 if ids is null or cardinality(ids) not in (10,14,16,22) or cardinality(previous_ids)>11 or
 (select count(distinct val) from unnest(ids) val)<>2*n then
  raise exception 'Convocatoria inválida';
 end if;
 select array_agg(p->>'id' order by p->>'id'),array_agg((p->>'rating')::int order by p->>'id')
 into ordered_ids,points
 from public.rosales r cross join lateral jsonb_array_elements(r.payload->'players') p
 where r.id=(select m.club from public.rosales_members m where m.account=auth.uid()) and p->>'id'=any(ids);
 if cardinality(ordered_ids) is distinct from 2*n then raise exception 'Jugadores inexistentes'; end if;

 -- Force the first player into the first subset, then randomize the shirt colors.
 select sum(1<<i)::int into previous_mask from generate_series(0,2*n-1) i
 where (ordered_ids[i+1]=any(previous_ids))=(ordered_ids[1]=any(previous_ids));

 -- Meet in the middle: at most 3,072 half-rosters, instead of expanding
 -- 352,716 full partitions. Equal-size and equal-score buckets are sampled
 -- proportionally to their multiplicity. Keep the previous partition last.
 with recursive halves(side,pos,mask,k,score) as (
   values(0,1,1,1,points[1]),(1,0,0,0,0)
   union all
   select side,pos+1,mask|(take<<pos),k+take,score+take*points[side*n+pos+1]
   from halves cross join (values(0),(1)) as picks(take) where pos<n
 ), buckets as materialized (
   select side,k,score,mask=((previous_mask>>(side*n))&((1<<n)-1)) as same,
          count(*) as ways,(array_agg(mask order by random()))[1] as sample
   from halves where pos=n group by 1,2,3,4
 ), options as (
   select a.sample|(b.sample<<n) as mask, a.same and b.same as repeated,
     a.ways*b.ways as weight, abs((select sum(x) from unnest(points) x)-2*(a.score+b.score)) as diff
   from buckets a join buckets b on a.k+b.k=n where a.side=0 and b.side=1
 ), ranked as (select *,min(diff) over() best from options)
 select mask into chosen from ranked where diff<=best+2
 order by repeated nulls last,-ln(1-random())/weight limit 1;
 if random()<0.5 then chosen:=~chosen; end if;
 return (select jsonb_build_array(
   array_agg(ordered_ids[i+1]) filter(where chosen&(1<<i)<>0),
   array_agg(ordered_ids[i+1]) filter(where chosen&(1<<i)=0))
   from generate_series(0,2*n-1) i);
end $$;
revoke execute on function public.rosales_draw(text[],text[]) from public,anon;
grant execute on function public.rosales_draw(text[],text[]) to authenticated;
notify pgrst,'reload schema';
commit;
