begin;
create or replace function public.save_orcamento(p_document jsonb,p_revision bigint)
returns bigint language plpgsql security invoker set search_path='' as $$
declare next_revision bigint;
begin
 if auth.uid() is null then raise exception 'LOGIN_REQUIRED' using errcode='42501'; end if;
 if p_revision is null or p_revision<0 then raise exception 'INVALID_REVISION'; end if;
 if p_revision=0 then
  insert into public.orcamentos(user_id,document,revision) values(auth.uid(),p_document,1) on conflict do nothing returning revision into next_revision;
 else
  update public.orcamentos set document=p_document,revision=revision+1,updated_at=now() where user_id=auth.uid() and revision=p_revision returning revision into next_revision;
 end if;
 -- A stale client revision is an HTTP conflict, not a retryable SQL transaction.
 if next_revision is null then raise exception 'REVISION_CONFLICT' using errcode='PT409'; end if;
 return next_revision;
end;
$$;
commit;
