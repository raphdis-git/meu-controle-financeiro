-- Run after schema creation in an isolated transaction; all synthetic data rolled back.
begin;
insert into auth.users(id,email) values('a1111111-1111-4111-8111-111111111111','bradesco-test@example.invalid');
insert into public.orcamentos(user_id,document,revision) values(
 'a1111111-1111-4111-8111-111111111111',
 '{"rows":[{"id":42,"name":"Bradesco teste","group":7}],"records":{},"archived":[]}',1);
set local role service_role;
do $$
declare u uuid:='a1111111-1111-4111-8111-111111111111';
 ev uuid:='b1111111-1111-4111-8111-111111111111';
 ev2 uuid:='b2222222-2222-4222-8222-222222222222';
 ev3 uuid:='b3333333-3333-4333-8333-333333333333';
 d jsonb; rev bigint;
begin
 if public.ingest_bradesco_sms(u,ev,'1234','2026-12-17 17:45','LOJA TESTE',15001,3)<>'received' then raise exception 'ingest failed'; end if;
 if public.ingest_bradesco_sms(u,ev,'1234','2026-12-17 17:45','LOJA TESTE',15001,3)<>'already_received' then raise exception 'retry failed'; end if;
 if public.ingest_bradesco_sms(u,ev,'1234','2026-12-17 17:45','LOJA TESTE',15002,3)<>'event_conflict' then raise exception 'conflict failed'; end if;
 if public.ingest_bradesco_sms(u,ev2,'1234','2026-12-17 17:45','LOJA TESTE',15001,3)<>'received' then raise exception 'distinct event failed'; end if;
 if public.apply_bradesco_sms(u,ev,'42','2026-12-01')<>'applied' then raise exception 'apply failed'; end if;
 if public.apply_bradesco_sms(u,ev,'42','2026-12-01')<>'already_applied' then raise exception 'apply replay failed'; end if;
 if public.apply_bradesco_sms(u,ev2,'42','2026-12-01')<>'applied' then raise exception 'distinct apply failed'; end if;
 select document,revision into d,rev from public.orcamentos where user_id=u;
 if rev<>3 or jsonb_array_length(d->'records'->'42-2026-11'->'purchases')<>2
 or (d->'records'->'42-2026-11'->'purchases'->0->>'cents')::int<>5001
 or (d->'records'->'42-2027-0'->'purchases'->0->>'cents')::int<>5000
 or (d->'records'->'42-2027-1'->'purchases'->0->>'cents')::int<>5000
 then raise exception 'amounts/months/revisions wrong'; end if;
 if public.ingest_bradesco_sms(u,ev3,'1234','2026-12-17 17:45','OUTRA TESTE',15001,3)<>'received' then raise exception 'ingest third failed'; end if;
 update public.orcamentos set document=jsonb_set(document,'{records,42-2027-0,manual}','50'::jsonb) where user_id=u;
 if public.apply_bradesco_sms(u,ev3,'42','2026-12-01')<>'review_manual_total' then raise exception 'manual total protection failed'; end if;
 if (select jsonb_array_length(document->'records'->'42-2026-11'->'purchases') from public.orcamentos where user_id=u)<>2 then raise exception 'partial application'; end if;
 if (select status from public.bradesco_sms_events where user_id=u and event_id=ev3)<>'pending' then raise exception 'review status failed'; end if;
end $$;
reset role;
select 'all_database_checks_passed' as result;
rollback;
