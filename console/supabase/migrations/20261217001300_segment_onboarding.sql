-- Passo 2: Onboarding real por segmento no provisionamento da empresa.
-- Permite escolher o segmento na criacao (mantendo retrocompatibilidade com chamadas de 3 argumentos).

drop function if exists public.provision_company(text, text, text);

create function public.provision_company(
  company_code text,
  company_name text,
  owner_email text,
  initial_segment text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  owner_user uuid;
  company_id uuid;
  chosen_slug text := coalesce(nullif(pg_catalog.btrim(coalesce(initial_segment, '')), ''), 'personalizado');
  tpl public.segment_templates%rowtype;
  mod text;
  all_modules text[] := array[
    'atendimento',
    'agenda',
    'financeiro',
    'estoque',
    'vendas',
    'vitrine',
    'redes_sociais',
    'gestao',
    'contabilidade'
  ];
begin
  if not (select winp_private.is_platform_admin()) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if company_code is null or company_code !~ '^[a-z0-9][a-z0-9-]{1,39}$' or
     company_name is null or pg_catalog.char_length(pg_catalog.btrim(company_name)) not between 2 and 120 or
     owner_email is null or pg_catalog.char_length(pg_catalog.btrim(owner_email)) > 254 then
    raise exception 'invalid company data' using errcode = '22023';
  end if;

  select * into tpl from public.segment_templates where slug = chosen_slug;
  if not found then
    raise exception 'invalid segment template' using errcode = '22023';
  end if;

  select u.id into owner_user from auth.users u
  where pg_catalog.lower(u.email) = pg_catalog.lower(pg_catalog.btrim(owner_email))
    and u.email_confirmed_at is not null;
  if owner_user is null then
    raise exception 'confirmed owner not found' using errcode = '22023';
  end if;

  insert into public.tenants(code, name, segment_slug)
  values (company_code, pg_catalog.btrim(company_name), tpl.slug)
  returning id into company_id;

  insert into public.memberships(tenant_id, user_id, role)
  values (company_id, owner_user, 'company_admin');

  if initial_segment is null then
    -- Retrocompatibilidade para chamadas legadas sem segmento explicito
    insert into public.tenant_modules(tenant_id, module_key, status, activated_at)
    values
      (company_id, 'atendimento', 'pilot', now()),
      (company_id, 'agenda', 'disabled', null),
      (company_id, 'gestao', 'disabled', null),
      (company_id, 'contabilidade', 'disabled', null);
  else
    foreach mod in array all_modules
    loop
      if mod = any(tpl.modules) then
        insert into public.tenant_modules(tenant_id, module_key, status, activated_at, updated_at)
        values (company_id, mod, 'active', now(), now());
      else
        insert into public.tenant_modules(tenant_id, module_key, status, activated_at, updated_at)
        values (company_id, mod, 'disabled', null, now());
      end if;
    end loop;
  end if;

  insert into public.tenant_protocols (
    tenant_id,
    segment_slug,
    emergency_service_name,
    emergency_service_phone,
    normal_guidance,
    moderate_guidance,
    urgent_guidance,
    emergency_guidance,
    prohibited_terms,
    updated_at
  ) values (
    company_id,
    tpl.slug,
    tpl.emergency_service_name,
    tpl.emergency_service_phone,
    tpl.normal_guidance,
    tpl.moderate_guidance,
    tpl.urgent_guidance,
    tpl.emergency_guidance,
    tpl.prohibited_terms,
    now()
  );

  insert into public.audit_logs(tenant_id, actor_user_id, action)
  values (company_id, (select auth.uid()), 'company_provisioned');

  return company_id;
end;
$$;

revoke all on function public.provision_company(text, text, text, text) from public, anon, authenticated;
grant execute on function public.provision_company(text, text, text, text) to authenticated;
