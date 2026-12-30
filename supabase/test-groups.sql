-- Integration tests as database owner. Every test row is rolled back.
begin;
create temporary table test_accounts as select gen_random_uuid() founder,gen_random_uuid() member,gen_random_uuid() other;
-- Auth may add trusted metadata after inserting the user.
insert into auth.users(id,raw_app_meta_data) select founder,'{}' from test_accounts;
update auth.users set raw_app_meta_data='{"rosales_invite":""}' where id=(select founder from test_accounts);
update auth.users set raw_app_meta_data=raw_app_meta_data where id=(select founder from test_accounts);
insert into auth.users(id,raw_app_meta_data) select other,'{"rosales_invite":""}' from test_accounts;
insert into auth.users(id,raw_app_meta_data)
 select a.member,jsonb_build_object('rosales_invite',c.code)
 from test_accounts a join public.rosales_members m on m.account=a.founder join public.rosales_codes c on m.club=c.club;
do $$
declare a record; own integer; foreign_team integer; test_players jsonb;
begin
 select * into a from test_accounts;
 select club into strict own from public.rosales_members where account=a.founder and admin;
 select club into strict foreign_team from public.rosales_members where account=a.other and admin;
 assert own<>foreign_team and own<>1 and foreign_team<>1;
 assert exists(select from public.rosales_members where account=a.member and club=own and not admin);
 select jsonb_agg(jsonb_build_object('id',i::text,'name','Test','rating',i)) into test_players from generate_series(1,10) i;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a.founder)::text,true);
 set local role authenticated;
 assert (select count(*)=1 from public.rosales);
 assert (select code ~ '^[A-Z]{4}$' from public.my_rosales_team());
 update public.rosales set payload=jsonb_set(payload,'{players}',test_players) where id=own;
 assert found;
 update public.rosales set payload=payload where id=foreign_team;
 assert not found;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a.member,'app_metadata',jsonb_build_object('rosales','admin'))::text,true);
 assert not exists(select from public.rosales);
 assert (select count(*)=1 from public.rosales_guest);
 assert (select code is null and not admin from public.my_rosales_team());
 assert (select not (payload->'players'->0 ? 'rating') from public.rosales_guest);
 assert jsonb_array_length(public.rosales_draw(array['1','2','3','4','5','6','7','8','9','10']))=2;
 update public.rosales set payload=payload where id=own;
 assert not found;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a.other)::text,true);
 assert not exists(select from public.rosales_guest where id=own);
 begin
 perform public.rosales_draw(array['1','2','3','4','5','6','7','8','9','10']);
 raise exception 'Cross-team draw';
 exception when raise_exception then if sqlerrm<>'Jugadores inexistentes' then raise; end if; end;
 reset role;
 assert not has_table_privilege('anon','public.rosales_guest','select');
 assert not has_table_privilege('anon','public.rosales','select');
 assert not has_function_privilege('anon','public.rosales_draw(text[],text[])','execute');
 assert not has_function_privilege('authenticated','public.rosales_signup_check(text,text,text)','execute');
end $$;
rollback;
