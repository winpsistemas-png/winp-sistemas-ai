create table winp_private.text_response_quota (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  usage_day date not null,
  requests integer not null check (requests between 1 and 20),
  primary key (tenant_id, usage_day)
);

revoke all on winp_private.text_response_quota from public, anon, authenticated;

create function public.reserve_text_response(company_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare reserved boolean;
begin
  if winp_private.tenant_role_for(company_id) is distinct from 'company_admin'::public.tenant_role then
    return false;
  end if;

  insert into winp_private.text_response_quota as quota (tenant_id, usage_day, requests)
  values (company_id, (now() at time zone 'UTC')::date, 1)
  on conflict (tenant_id, usage_day) do update
    set requests = quota.requests + 1
    where quota.requests < 20
  returning true into reserved;

  return coalesce(reserved, false);
end;
$$;

revoke all on function public.reserve_text_response(uuid) from public, anon, authenticated;
grant execute on function public.reserve_text_response(uuid) to authenticated;
