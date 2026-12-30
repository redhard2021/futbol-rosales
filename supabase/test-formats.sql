-- Synthetic team isolated in a transaction. Never touch active groups.
begin;
do $$
declare
 founder uuid:=gen_random_uuid(); member uuid:=gen_random_uuid();
 team_id int; size int; players jsonb; ids text[]; draw jsonb; old_ids text[];
 delta int; t timestamptz;
begin
 insert into auth.users(id,raw_app_meta_data) values(founder,'{"rosales_invite":""}');
 select club into strict team_id from public.rosales_members where account=founder;
 insert into auth.users(id,raw_app_meta_data) select member,jsonb_build_object('rosales_invite',code) from public.rosales_codes where club=team_id;
 foreach size in array array[5,7,8,11] loop
  select jsonb_agg(jsonb_build_object('id',i::text,'name','Test','rating',1+i%10)),array_agg(i::text)
   into players,ids from generate_series(1,size*2) i;
  update public.rosales set payload=jsonb_build_object('size',size,'players',players,'selected',ids,'matches','[]'::jsonb,'teams',null) where id=team_id;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member)::text,true);
  set local role authenticated;
  old_ids:='{}';
  for trial in 1..8 loop
   draw:=public.rosales_draw(ids,old_ids);
   assert jsonb_array_length(draw->0)=size and jsonb_array_length(draw->1)=size;
   assert (select count(distinct x)=2*size from jsonb_array_elements_text((draw->0)||(draw->1)) x where x=any(ids));
   assert not exists(select from jsonb_array_elements(draw) a where a=to_jsonb(old_ids)) or trial=1;
   select array_agg(x) into old_ids from jsonb_array_elements_text(draw->0) x;
   select abs(sum((1+x::int%10)*case when x=any(old_ids) then 1 else -1 end)) into delta from unnest(ids) x;
   assert delta<=3;
  end loop;
  reset role;
 end loop;
end $$;
rollback;
