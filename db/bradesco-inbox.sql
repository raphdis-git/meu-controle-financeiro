-- Additive integration. Existing financial tables and records are preserved.
begin;
create table public.bradesco_sms_events (
 user_id uuid not null references auth.users(id) on delete cascade,
 event_id uuid not null,
 card_last4 text not null check (card_last4 ~ '^[0-9]{4}$'),
 purchase_at timestamp without time zone not null,
 title text not null check (length(title) between 1 and 1600),
 total_cents bigint not null check (total_cents between 1 and 9007199254740991),
 parts integer not null check (parts between 1 and 48 and parts <= total_cents),
 status text not null default 'pending' check (status in ('pending','applied')),
 received_at timestamptz not null default now(),
 applied_at timestamptz,
 first_period integer,
 target_row text,
 primary key (user_id,event_id)
);
alter table public.bradesco_sms_events enable row level security;
revoke all on public.bradesco_sms_events from public, anon, authenticated;
grant select on public.bradesco_sms_events to authenticated;
grant select, insert, update on public.bradesco_sms_events to service_role;
create policy bradesco_owner_select on public.bradesco_sms_events for select to authenticated using ((select auth.uid())=user_id);

-- Only callable by trusted server; no automatic assignment to the first account.
create function public.ingest_bradesco_sms(p_user uuid,p_event uuid,p_last4 text,p_at timestamp,p_title text,p_total bigint,p_parts integer)
returns text language plpgsql security invoker set search_path='' as $$
declare e public.bradesco_sms_events%rowtype; inserted boolean;
begin
 insert into public.bradesco_sms_events(user_id,event_id,card_last4,purchase_at,title,total_cents,parts)
 values(p_user,p_event,p_last4,p_at,p_title,p_total,p_parts)
 on conflict (user_id,event_id) do nothing;
 inserted:=found;
 if inserted then return 'received'; end if;
 select * into strict e from public.bradesco_sms_events where user_id=p_user and event_id=p_event;
 if (e.card_last4,e.purchase_at,e.title,e.total_cents,e.parts) is distinct from (p_last4,p_at,p_title,p_total,p_parts)
 then return 'event_conflict'; end if;
 return 'already_received';
end;
$$;
revoke all on function public.ingest_bradesco_sms(uuid,uuid,text,timestamp,text,bigint,integer) from public,anon,authenticated;
grant execute on function public.ingest_bradesco_sms(uuid,uuid,text,timestamp,text,bigint,integer) to service_role;

-- Apply one event to a verified card and first invoice month in one transaction.
-- Refuse paid, archived, excluded and manual-total invoices rather than change history.
create function public.apply_bradesco_sms(p_user uuid,p_event uuid,p_row text,p_first date)
returns text language plpgsql security invoker set search_path='' as $$
declare
 e public.bradesco_sms_events%rowtype; d jsonb; r jsonb; entry jsonb; purchase jsonb;
 period integer; k text; i integer; base bigint; revision_before bigint;
begin
 select * into e from public.bradesco_sms_events where user_id=p_user and event_id=p_event for update;
 if not found then return 'event_not_found'; end if;
 if e.status='applied' then return 'already_applied'; end if;
 if p_first is null or extract(day from p_first)<>1 or p_first<date_trunc('month',e.purchase_at)::date then return 'invalid_first_invoice'; end if;
 select document,revision into d,revision_before from public.orcamentos where user_id=p_user for update;
 if not found then return 'budget_not_found'; end if;
 select x into r from jsonb_array_elements(d->'rows') x where x->>'id'=p_row and x->>'group'='7' and x->>'name' ilike '%bradesco%';
 if not found then return 'card_not_found'; end if;
 if coalesce(jsonb_array_length(coalesce(r->'recurrences','[]'::jsonb)),0)>0 then return 'review_card_recurrence'; end if;
 base:=e.total_cents/e.parts;
 for i in 0..e.parts-1 loop
  period:=(extract(year from p_first)::integer*12+extract(month from p_first)::integer-1)+i;
  k:=p_row||'-'||(period/12)::text||'-'||(period%12)::text;
  if (d->'archived') @> jsonb_build_array(period) then return 'review_archived_invoice'; end if;
  entry:=coalesce(d->'records'->k,'{"value":null,"description":"","manual":null,"paid":false,"actual":null,"due":"","paiddate":"","purchases":[]}'::jsonb);
  if jsonb_typeof(entry) is distinct from 'object' or jsonb_typeof(entry->'purchases') is distinct from 'array' then return 'review_invalid_invoice'; end if;
  if entry->>'paid'='true' or entry->>'excluded'='true' then return 'review_closed_invoice'; end if;
  if entry->>'manual' is not null and entry->>'usePurchaseSum' is distinct from 'true' then return 'review_manual_total'; end if;
  if exists(select 1 from jsonb_array_elements(entry->'purchases') p where p->>'group'=p_event::text) then return 'review_existing_event'; end if;
  if exists(select 1 from jsonb_array_elements(entry->'purchases') p
    where p->>'source' is distinct from 'bradesco_sms' and upper(trim(p->>'title'))=upper(trim(e.title))
    and p->>'cents'=(base+case when i<e.total_cents%e.parts then 1 else 0 end)::text)
  then return 'review_manual_purchase'; end if;
  purchase:=jsonb_build_object('title',e.title,'cents',base+case when i<e.total_cents%e.parts then 1 else 0 end,
    'part',i+1,'parts',e.parts,'group',p_event::text,'offset',i,'source','bradesco_sms','purchaseDate',e.purchase_at);
  entry:=jsonb_set(entry,'{purchases}',(entry->'purchases')||jsonb_build_array(purchase));
  d:=jsonb_set(d,array['records',k],entry,true);
 end loop;
 update public.orcamentos set document=d,revision=revision_before+1,updated_at=now() where user_id=p_user and revision=revision_before;
 if not found then raise exception 'REVISION_CONFLICT' using errcode='PT409'; end if;
 update public.bradesco_sms_events set status='applied',applied_at=now(),first_period=extract(year from p_first)::integer*12+extract(month from p_first)::integer-1,target_row=p_row where user_id=p_user and event_id=p_event;
 return 'applied';
end;
$$;
revoke all on function public.apply_bradesco_sms(uuid,uuid,text,date) from public,anon,authenticated;
grant execute on function public.apply_bradesco_sms(uuid,uuid,text,date) to service_role;
commit;
