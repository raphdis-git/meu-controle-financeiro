-- Additive RPC: select an invoice under the same locks used to post the SMS.
begin;
create function public.apply_bradesco_sms_by_close(p_user uuid,p_event uuid,p_row text)
returns text language plpgsql security invoker set search_path='' as $$
declare
 e public.bradesco_sms_events%rowtype; d jsonb; r jsonb; current_entry jsonb; previous_entry jsonb;
 first_month date; candidate date; prior_month date; current_close date; previous_close date;
 day_of_purchase date; matches integer:=0; i integer; cur text; prev text;
begin
 select * into e from public.bradesco_sms_events where user_id=p_user and event_id=p_event for update;
 if not found then return 'event_not_found'; end if;
 if e.status='applied' then return 'already_applied'; end if;
 select document into d from public.orcamentos where user_id=p_user for update;
 if not found then return 'budget_not_found'; end if;
 select x into r from jsonb_array_elements(d->'rows') x where x->>'id'=p_row and x->>'group'='7' and x->>'name' ilike '%bradesco%';
 if not found then return 'card_not_found'; end if;
 day_of_purchase:=e.purchase_at::date;
 -- A purchase can belong to its own month or the following invoice;
 -- missing, unusual and ambiguous cycles remain pending.
 for i in 0..1 loop
  candidate:=(date_trunc('month',day_of_purchase)+make_interval(months=>i))::date;
  prior_month:=(candidate-interval '1 month')::date;
  current_entry:=d->'records'->(p_row||'-'||extract(year from candidate)::integer||'-'||(extract(month from candidate)::integer-1));
  previous_entry:=d->'records'->(p_row||'-'||extract(year from prior_month)::integer||'-'||(extract(month from prior_month)::integer-1));
  cur:=current_entry->>'invoiceCloseDate'; prev:=previous_entry->>'invoiceCloseDate';
  if cur=day_of_purchase::text or prev=day_of_purchase::text then return 'review_closing_day'; end if;
  if cur is null or prev is null or cur !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or prev !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then continue; end if;
  begin
   current_close:=cur::date; previous_close:=prev::date;
  exception when datetime_field_overflow or invalid_datetime_format then
   return 'review_invalid_closing_date';
  end;
  if previous_close>=current_close then return 'review_invalid_closing_date'; end if;
  if current_close=day_of_purchase or previous_close=day_of_purchase then return 'review_closing_day'; end if;
  if previous_close<day_of_purchase and day_of_purchase<current_close then
   matches:=matches+1; first_month:=candidate;
  end if;
 end loop;
 if matches<>1 then return 'review_invoice_calendar'; end if;
 return public.apply_bradesco_sms(p_user,p_event,p_row,first_month);
end;
$$;
revoke all on function public.apply_bradesco_sms_by_close(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.apply_bradesco_sms_by_close(uuid,uuid,text) to service_role;
commit;
