-- Run after both integration SQL files in a test database; synthetic data rolled back.
begin;
insert into auth.users(id,email) values('a1111111-1111-4111-8111-111111111111','bradesco-calendar-test@example.invalid');
insert into public.orcamentos(user_id,document,revision) values(
 'a1111111-1111-4111-8111-111111111111',
 '{"rows":[{"id":42,"name":"Bradesco teste","group":7}],"records":{"42-2026-11":{"invoiceCloseDate":"2026-11-29","paid":true,"purchases":[]},"42-2027-0":{"invoiceCloseDate":"2026-12-29","paid":false,"purchases":[]}},"archived":[]}',1);
set local role service_role;
do $$
declare u uuid:='a1111111-1111-4111-8111-111111111111';
 ev uuid:='b1111111-1111-4111-8111-111111111111';
 ev2 uuid:='b2222222-2222-4222-8222-222222222222';
 ev3 uuid:='b3333333-3333-4333-8333-333333333333';
 d jsonb;
begin
 perform public.ingest_bradesco_sms(u,ev,'1234','2026-12-22 12:49','LOJA TESTE',29556,12);
 if public.apply_bradesco_sms_by_close(u,ev,'42')<>'applied' then raise exception 'calendar apply failed'; end if;
 if public.apply_bradesco_sms_by_close(u,ev,'42')<>'already_applied' then raise exception 'calendar replay failed'; end if;
 select document into d from public.orcamentos where user_id=u;
 if d->'records'->'42-2027-0'->>'invoiceCloseDate'<>'2026-12-29' or
 (d->'records'->'42-2027-0'->'purchases'->0->>'cents')::int<>2463 or
 (d->'records'->'42-2027-11'->'purchases'->0->>'part')::int<>12
 then raise exception 'calendar installment wrong'; end if;
 perform public.ingest_bradesco_sms(u,ev2,'1234','2026-12-29 12:00','LIMITE',100,1);
 if public.apply_bradesco_sms_by_close(u,ev2,'42')<>'review_closing_day' then raise exception 'boundary wrongly applied'; end if;
 perform public.ingest_bradesco_sms(u,ev3,'1234','2026-12-30 12:00','SEM CALENDARIO',100,1);
 if public.apply_bradesco_sms_by_close(u,ev3,'42')<>'review_invoice_calendar' then raise exception 'unconfigured month wrongly applied'; end if;
end $$;
reset role;
rollback;
