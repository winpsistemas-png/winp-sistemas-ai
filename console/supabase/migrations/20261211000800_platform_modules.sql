-- Fundacao modular da plataforma Winp Sistemas AI:
-- 1 nucleo multiempresa com ativacao de modulos por empresa (atendimento, agenda, gestao, contabilidade).

create table public.tenant_modules (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  module_key text not null check (module_key in ('atendimento', 'agenda', 'gestao', 'contabilidade')),
  status text not null default 'disabled' check (status in ('disabled', 'pilot', 'active')),
  activated_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, module_key)
);

create index tenant_modules_tenant_status on public.tenant_modules(tenant_id, status);

alter table public.tenant_modules enable row level security;
revoke all on public.tenant_modules from public, anon, authenticated;
grant all on public.tenant_modules to service_role;
grant select on public.tenant_modules to authenticated;

create policy tenant_modules_read on public.tenant_modules
  for select to authenticated
  using (
    winp_private.tenant_role_for(tenant_id) is not null
    or (select winp_private.is_platform_admin())
  );

-- Backfill seguro para empresas ja existentes no banco.
insert into public.tenant_modules (tenant_id, module_key, status, activated_at)
select t.id, m.module_key, m.default_status, case when m.default_status <> 'disabled' then now() else null end
from public.tenants t
cross join (
  values
    ('atendimento', 'pilot'),
    ('agenda', 'disabled'),
    ('gestao', 'disabled'),
    ('contabilidade', 'disabled')
) as m(module_key, default_status)
on conflict (tenant_id, module_key) do nothing;

-- Gestao de modulos por empresa restrita a platform_admin, com auditoria obrigatoria.
create function public.set_tenant_module(
  company_id uuid,
  module_name text,
  next_status text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if not (select winp_private.is_platform_admin()) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if company_id is null
     or module_name not in ('atendimento', 'agenda', 'gestao', 'contabilidade')
     or next_status not in ('disabled', 'pilot', 'active') then
    raise exception 'invalid module configuration' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tenants where id = company_id) then
    raise exception 'company not found' using errcode = '22023';
  end if;

  insert into public.tenant_modules (tenant_id, module_key, status, activated_at, updated_at)
  values (
    company_id,
    module_name,
    next_status,
    case when next_status <> 'disabled' then now() else null end,
    now()
  )
  on conflict (tenant_id, module_key) do update
    set status = excluded.status,
        activated_at = case
          when excluded.status = 'disabled' then null
          else coalesce(public.tenant_modules.activated_at, now())
        end,
        updated_at = now();

  insert into public.audit_logs (tenant_id, actor_user_id, action)
  values (company_id, actor, 'module_' || module_name || '_' || next_status);

  return true;
end;
$$;

revoke all on function public.set_tenant_module(uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_tenant_module(uuid, text, text) to authenticated;

-- Atualiza provision_company para inicializar automaticamente os modulos da empresa recem-criada.
create or replace function public.provision_company(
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
  insert into public.tenant_modules(tenant_id, module_key, status, activated_at)
    values
      (company_id, 'atendimento', 'pilot', now()),
      (company_id, 'agenda', 'disabled', null),
      (company_id, 'gestao', 'disabled', null),
      (company_id, 'contabilidade', 'disabled', null);
  insert into public.audit_logs(tenant_id, actor_user_id, action)
    values (company_id, (select auth.uid()), 'company_provisioned');
  return company_id;
end;
$$;
