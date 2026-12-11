alter table public.tenants add column code text unique
  check (code ~ '^[a-z0-9][a-z0-9-]{1,39}$');

create function public.provision_company(
  company_code text, company_name text, owner_email text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  owner_user uuid;
  company_id uuid;
begin
  if not (select winp_private.is_platform_admin()) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if company_code is null or company_code !~ '^[a-z0-9][a-z0-9-]{1,39}$' or
     company_name is null or pg_catalog.char_length(pg_catalog.btrim(company_name)) not between 2 and 120 or
     owner_email is null or pg_catalog.char_length(pg_catalog.btrim(owner_email)) > 254 then
    raise exception 'invalid company data' using errcode = '22023';
  end if;

  select u.id into owner_user from auth.users u
  where pg_catalog.lower(u.email) = pg_catalog.lower(pg_catalog.btrim(owner_email))
    and u.email_confirmed_at is not null;
  if owner_user is null then
    raise exception 'confirmed owner not found' using errcode = '22023';
  end if;

  insert into public.tenants(code, name) values (company_code, pg_catalog.btrim(company_name))
    returning id into company_id;
  insert into public.memberships(tenant_id, user_id, role)
    values (company_id, owner_user, 'company_admin');
  insert into public.audit_logs(tenant_id, actor_user_id, action)
    values (company_id, (select auth.uid()), 'company_provisioned');
  return company_id;
end;
$$;

revoke all on function public.provision_company(text,text,text) from public, anon, authenticated;
grant execute on function public.provision_company(text,text,text) to authenticated;
