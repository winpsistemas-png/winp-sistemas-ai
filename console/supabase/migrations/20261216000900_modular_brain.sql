-- Fase 1 do Cerebro Modular Winp:
-- Salas modulares por segmento, protocolo especializado em 4 niveis com plantao,
-- nucleo de gestao empresarial (produtos/estoque, financeiro, rascunhos de conteudo)
-- e fila de propostas da IA com confirmacao humana atomica.

create table public.segment_templates (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 2 and 80),
  description text not null default '' check (pg_catalog.char_length(description) <= 300),
  modules text[] not null,
  emergency_service_name text not null default 'Servicos de emergencia (192 / 193 / 190)',
  emergency_service_phone text not null default '192',
  normal_guidance text not null default '',
  moderate_guidance text not null default '',
  urgent_guidance text not null default '',
  emergency_guidance text not null default '',
  prohibited_terms text[] not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.segment_templates enable row level security;
revoke all on public.segment_templates from public, anon, authenticated;
grant all on public.segment_templates to service_role;
grant select on public.segment_templates to authenticated;

create policy segment_templates_read on public.segment_templates
  for select to authenticated
  using (true);

insert into public.segment_templates (
  slug,
  name,
  description,
  modules,
  emergency_service_name,
  emergency_service_phone,
  normal_guidance,
  moderate_guidance,
  urgent_guidance,
  emergency_guidance,
  prohibited_terms
) values
  (
    'saude',
    'Saude / Clinica',
    'Clinicas, consultorios e servicos de saude com triagem segura, agenda e financeiro.',
    array['atendimento', 'agenda', 'financeiro'],
    'SAMU 192 / Pronto-Socorro',
    '192',
    'Responder duvidas administrativas, horarios, servicos e precos confirmados na base; auxiliar no agendamento sem inventar disponibilidade.',
    'Acolher o relato de desconforto leve/moderado, passar apenas orientacoes gerais aprovadas pelo responsavel tecnico, oferecer avaliacao e acionar o contato secundario.',
    'Identificar dor intensa, trauma ou sinal de alerta, orientar avaliacao urgente imediata e acionar o responsavel principal com escalonamento automatico.',
    'Orientar imediatamente a buscar atendimento de emergencia ou ligar para o SAMU 192 sem aguardar resposta da clinica; notificar responsaveis em paralelo.',
    array['diagnostico', 'prescricao', 'antibiotico', 'ibuprofeno', 'paracetamol', 'dipirona', 'amoxicilina', 'receitar', 'tome']
  ),
  (
    'oficina',
    'Oficina / Servicos Tecnicos',
    'Oficinas mecanicas, manutencao e assistencia tecnica com agenda, estoque, vendas e plantao.',
    array['atendimento', 'agenda', 'financeiro', 'estoque', 'vendas'],
    'Corpo de Bombeiros 193 / Guincho de plantao',
    '193',
    'Informar servicos, horarios, prazos medios cadastrados e coletar dados do veiculo/equipamento para agendamento ou avaliacao.',
    'Passar orientacoes basicas de seguranca aprovadas pelo responsavel tecnico, agendar vistoria e avisar o contato secundario.',
    'Orientar a interromper o uso em caso de pane critica ou superaquecimento e acionar o contato principal de plantao/guincho.',
    'Orientar afastamento imediato em caso de risco de incendio, vazamento grave de combustivel ou acidente e acionar Bombeiros 193 / 190.',
    array['garantia total sem vistoria', 'diagnostico definitivo sem ver', 'pode rodar tranquilo com freio falhando']
  ),
  (
    'comercio',
    'Comercio / Loja',
    'Lojas e operacoes comerciais com atendimento, catalogo/estoque, vendas, vitrine, financeiro e conteudo.',
    array['atendimento', 'financeiro', 'estoque', 'vendas', 'vitrine', 'redes_sociais'],
    'Suporte gerencial / Emergencia 190',
    '190',
    'Responder sobre produtos, precos confirmados, formas de pagamento, trocas e horarios de funcionamento.',
    'Registrar ocorrencias de pedido, entrega ou troca fora do padrao e notificar o contato secundario da loja.',
    'Encaminhar reclamacoes criticas, falhas graves de entrega ou risco operacional diretamente ao gerente principal.',
    'Em situacoes de risco fisico ou seguranca na loja, orientar acionar autoridades locais (190/193) imediatamente e avisar o responsavel.',
    array['desconto garantido sem aprovacao', 'entrega garantida hoje sem consultar']
  ),
  (
    'farmacia',
    'Farmacia',
    'Farmacias e drogarias com controle de estoque, vendas, vitrine, financeiro e atendimento orientado.',
    array['atendimento', 'financeiro', 'estoque', 'vendas', 'vitrine'],
    'SAMU 192 / Centro de Intoxicacoes',
    '192',
    'Informar horarios, endereco, entrega e disponibilidade cadastrada de itens nao restritos.',
    'Encaminhar duvidas sobre uso de medicamentos ou interacoes ao farmaceutico de plantao secundario.',
    'Orientar contato imediato com o farmaceutico responsavel em caso de reacao adversa ou duvida critica.',
    'Em sinais de reacao alergica grave, intoxicacao ou falta de ar, orientar SAMU 192 imediatamente sem aguardar resposta.',
    array['diagnostico', 'pode tomar sem receita', 'substitua o medicamento sem medico', 'prescrevo']
  ),
  (
    'personalizado',
    'Personalizado',
    'Configuracao modular livre para empresas de qualquer segmento.',
    array['atendimento', 'financeiro'],
    'Servicos de emergencia (192 / 193 / 190)',
    '192',
    'Responder exclusivamente com base nas informacoes confirmadas da empresa e encaminhar solicitacoes fora da base para a equipe.',
    'Registrar demanda que exige analise especializada e notificar o contato secundario.',
    'Acionar o contato principal com prioridade alta quando houver impacto operacional critico.',
    'Orientar busca imediata por servicos oficiais de emergencia em caso de risco grave a pessoas ou patrimonio.',
    array[]::text[]
  )
on conflict (slug) do nothing;

alter table public.tenants
  add column segment_slug text not null default 'personalizado'
  references public.segment_templates(slug);

-- Expande modulos suportados na sala modular da empresa.
alter table public.tenant_modules
  drop constraint if exists tenant_modules_module_key_check;

alter table public.tenant_modules
  add constraint tenant_modules_module_key_check
  check (
    module_key in (
      'atendimento',
      'agenda',
      'financeiro',
      'estoque',
      'vendas',
      'vitrine',
      'redes_sociais',
      'gestao',
      'contabilidade'
    )
  );

-- Protocolo especializado da area e configuracao de plantao por empresa.
create table public.tenant_protocols (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  segment_slug text not null default 'personalizado' references public.segment_templates(slug),
  business_hours text not null default 'Segunda a sexta, 8h as 18h'
    check (pg_catalog.char_length(business_hours) <= 300),
  timezone text not null default 'America/Sao_Paulo'
    check (pg_catalog.char_length(pg_catalog.btrim(timezone)) between 3 and 60),
  primary_contact_name text not null default '' check (pg_catalog.char_length(primary_contact_name) <= 120),
  primary_contact_phone text not null default '' check (pg_catalog.char_length(primary_contact_phone) <= 30),
  primary_contact_email text not null default '' check (pg_catalog.char_length(primary_contact_email) <= 254),
  secondary_contact_name text not null default '' check (pg_catalog.char_length(secondary_contact_name) <= 120),
  secondary_contact_phone text not null default '' check (pg_catalog.char_length(secondary_contact_phone) <= 30),
  secondary_contact_email text not null default '' check (pg_catalog.char_length(secondary_contact_email) <= 254),
  escalation_timeout_minutes integer not null default 15
    check (escalation_timeout_minutes between 1 and 240),
  emergency_service_name text not null default 'Servicos de emergencia (192 / 193 / 190)'
    check (pg_catalog.char_length(emergency_service_name) <= 160),
  emergency_service_phone text not null default '192'
    check (pg_catalog.char_length(emergency_service_phone) <= 30),
  normal_guidance text not null default '' check (pg_catalog.char_length(normal_guidance) <= 2000),
  moderate_guidance text not null default '' check (pg_catalog.char_length(moderate_guidance) <= 2000),
  urgent_guidance text not null default '' check (pg_catalog.char_length(urgent_guidance) <= 2000),
  emergency_guidance text not null default '' check (pg_catalog.char_length(emergency_guidance) <= 2000),
  prohibited_terms text[] not null default '{}',
  approved_by_name text not null default '' check (pg_catalog.char_length(approved_by_name) <= 120),
  approved_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.tenant_protocols enable row level security;
revoke all on public.tenant_protocols from public, anon, authenticated;
grant all on public.tenant_protocols to service_role;
grant select, insert, update on public.tenant_protocols to authenticated;

create policy tenant_protocols_read on public.tenant_protocols
  for select to authenticated
  using (winp_private.tenant_role_for(tenant_id) is not null);

create policy tenant_protocols_admin_insert on public.tenant_protocols
  for insert to authenticated
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy tenant_protocols_admin_update on public.tenant_protocols
  for update to authenticated
  using (winp_private.tenant_role_for(tenant_id) = 'company_admin')
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

-- Nucleo de Gestao Empresarial (Estoque/Produtos, Financeiro, Rascunhos de Conteudo e Propostas IA).
create table public.products (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 120),
  sku text not null check (pg_catalog.char_length(pg_catalog.btrim(sku)) between 1 and 50),
  description text not null default '' check (pg_catalog.char_length(description) <= 2000),
  price_cents integer not null check (price_cents between 0 and 100000000),
  cost_cents integer not null default 0 check (cost_cents between 0 and 100000000),
  stock integer not null default 0 check (stock between 0 and 1000000),
  min_stock integer not null default 0 check (min_stock between 0 and 1000000),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, id),
  unique (tenant_id, sku)
);

create index products_tenant_recent on public.products(tenant_id, created_at desc, id);

create table public.ledger_entries (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  entry_type text not null check (entry_type in ('income', 'expense')),
  category text not null default 'Geral' check (pg_catalog.char_length(pg_catalog.btrim(category)) between 1 and 60),
  description text not null check (pg_catalog.char_length(pg_catalog.btrim(description)) between 1 and 200),
  amount_cents integer not null check (amount_cents between 1 and 100000000),
  due_date date not null,
  paid boolean not null default false,
  voided boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create index ledger_tenant_due on public.ledger_entries(tenant_id, due_date desc, id);

create table public.content_drafts (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  channel text not null check (channel in ('Instagram', 'Facebook', 'LinkedIn', 'TikTok', 'Site', 'Outro')),
  title text not null check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 160),
  body text not null check (pg_catalog.char_length(pg_catalog.btrim(body)) between 1 and 10000),
  status text not null default 'draft' check (status in ('draft', 'planned')),
  scheduled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create index content_drafts_tenant_updated on public.content_drafts(tenant_id, updated_at desc, id);

create table public.business_actions (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  requested_by uuid references auth.users(id) on delete set null,
  action_kind text not null check (action_kind in ('product', 'ledger', 'content')),
  summary text not null check (pg_catalog.char_length(pg_catalog.btrim(summary)) between 1 and 240),
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create index business_actions_tenant_status on public.business_actions(tenant_id, status, created_at desc);

do $$
declare relation text;
begin
  foreach relation in array array['products', 'ledger_entries', 'content_drafts', 'business_actions']
  loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated', relation);
    execute format('grant all on public.%I to service_role', relation);
    execute format('grant select on public.%I to authenticated', relation);
    execute format(
      'create policy %I on public.%I for select to authenticated using (winp_private.tenant_role_for(tenant_id) is not null)',
      relation || '_tenant_read',
      relation
    );
  end loop;
end $$;

grant insert, update on public.products, public.ledger_entries, public.content_drafts to authenticated;
grant delete on public.content_drafts to authenticated;
grant insert on public.business_actions to authenticated;

create policy products_admin_insert on public.products
  for insert to authenticated
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy products_admin_update on public.products
  for update to authenticated
  using (winp_private.tenant_role_for(tenant_id) = 'company_admin')
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy ledger_admin_insert on public.ledger_entries
  for insert to authenticated
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy ledger_admin_update on public.ledger_entries
  for update to authenticated
  using (winp_private.tenant_role_for(tenant_id) = 'company_admin')
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy content_admin_insert on public.content_drafts
  for insert to authenticated
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy content_admin_update on public.content_drafts
  for update to authenticated
  using (winp_private.tenant_role_for(tenant_id) = 'company_admin')
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy content_admin_delete on public.content_drafts
  for delete to authenticated
  using (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy business_actions_admin_insert on public.business_actions
  for insert to authenticated
  with check (
    winp_private.tenant_role_for(tenant_id) = 'company_admin'
    and status = 'pending'
    and decided_by is null
    and decided_at is null
  );

-- Atualiza set_tenant_module para suportar todos os modulos da sala.
create or replace function public.set_tenant_module(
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
     or module_name not in (
       'atendimento',
       'agenda',
       'financeiro',
       'estoque',
       'vendas',
       'vitrine',
       'redes_sociais',
       'gestao',
       'contabilidade'
     )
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

-- Aplica um template de segmento (sala modular + protocolo inicial) a uma empresa.
create function public.apply_segment_template(
  company_id uuid,
  template_slug text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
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
  if company_id is null or template_slug is null then
    raise exception 'invalid template request' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tenants where id = company_id) then
    raise exception 'company not found' using errcode = '22023';
  end if;

  select * into tpl from public.segment_templates where slug = template_slug;
  if not found then
    raise exception 'template not found' using errcode = '22023';
  end if;

  update public.tenants
  set segment_slug = tpl.slug
  where id = company_id;

  foreach mod in array all_modules
  loop
    if mod = any(tpl.modules) then
      insert into public.tenant_modules (tenant_id, module_key, status, activated_at, updated_at)
      values (company_id, mod, 'active', now(), now())
      on conflict (tenant_id, module_key) do update
        set status = 'active',
            activated_at = coalesce(public.tenant_modules.activated_at, now()),
            updated_at = now();
    else
      insert into public.tenant_modules (tenant_id, module_key, status, activated_at, updated_at)
      values (company_id, mod, 'disabled', null, now())
      on conflict (tenant_id, module_key) do update
        set status = 'disabled',
            activated_at = null,
            updated_at = now();
    end if;
  end loop;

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
  )
  on conflict (tenant_id) do update
    set segment_slug = excluded.segment_slug,
        updated_at = now();

  insert into public.audit_logs (tenant_id, actor_user_id, action)
  values (company_id, actor, 'segment_template_' || tpl.slug);

  return true;
end;
$$;

revoke all on function public.apply_segment_template(uuid, text) from public, anon, authenticated;
grant execute on function public.apply_segment_template(uuid, text) to authenticated;

-- Confirmacao ou rejeicao atomica de uma proposta criada pela IA de Gestao.
create function public.decide_business_action(
  company_id uuid,
  target_action_id uuid,
  decision text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  act public.business_actions%rowtype;
  required_module text;
begin
  if actor is null or winp_private.tenant_role_for(company_id) <> 'company_admin' then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if decision not in ('confirm', 'reject') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;

  select * into act
  from public.business_actions
  where tenant_id = company_id
    and id = target_action_id
    and status = 'pending'
  for update;

  if not found then
    return false;
  end if;

  required_module := case act.action_kind
    when 'product' then 'estoque'
    when 'ledger' then 'financeiro'
    else 'redes_sociais'
  end;

  if not exists (
    select 1
    from public.tenant_modules
    where tenant_id = company_id
      and module_key = required_module
      and status in ('pilot', 'active')
  ) then
    raise exception 'module not enabled' using errcode = '42501';
  end if;

  if decision = 'reject' then
    update public.business_actions
    set status = 'rejected',
        decided_by = actor,
        decided_at = now()
    where tenant_id = company_id and id = target_action_id;

    insert into public.audit_logs (tenant_id, actor_user_id, action)
    values (company_id, actor, 'business_action_rejected_' || act.action_kind);
    return true;
  end if;

  if act.action_kind = 'product' then
    insert into public.products (
      tenant_id,
      name,
      sku,
      description,
      price_cents,
      cost_cents,
      stock,
      min_stock
    ) values (
      company_id,
      pg_catalog.btrim(coalesce(act.payload->>'name', '')),
      pg_catalog.btrim(coalesce(act.payload->>'sku', '')),
      coalesce(act.payload->>'description', ''),
      coalesce((act.payload->>'price_cents')::integer, 0),
      coalesce((act.payload->>'cost_cents')::integer, 0),
      coalesce((act.payload->>'stock')::integer, 0),
      coalesce((act.payload->>'min_stock')::integer, 0)
    );
  elsif act.action_kind = 'ledger' then
    insert into public.ledger_entries (
      tenant_id,
      entry_type,
      category,
      description,
      amount_cents,
      due_date,
      paid
    ) values (
      company_id,
      coalesce(act.payload->>'entry_type', ''),
      coalesce(nullif(pg_catalog.btrim(coalesce(act.payload->>'category', '')), ''), 'Geral'),
      pg_catalog.btrim(coalesce(act.payload->>'description', '')),
      (act.payload->>'amount_cents')::integer,
      (act.payload->>'due_date')::date,
      coalesce((act.payload->>'paid')::boolean, false)
    );
  elsif act.action_kind = 'content' then
    insert into public.content_drafts (
      tenant_id,
      channel,
      title,
      body,
      status
    ) values (
      company_id,
      coalesce(act.payload->>'channel', 'Instagram'),
      pg_catalog.btrim(coalesce(act.payload->>'title', '')),
      pg_catalog.btrim(coalesce(act.payload->>'body', '')),
      coalesce(nullif(act.payload->>'status', ''), 'draft')
    );
  end if;

  update public.business_actions
  set status = 'confirmed',
      decided_by = actor,
      decided_at = now()
  where tenant_id = company_id and id = target_action_id;

  insert into public.audit_logs (tenant_id, actor_user_id, action)
  values (company_id, actor, 'business_action_confirmed_' || act.action_kind);

  return true;
end;
$$;

revoke all on function public.decide_business_action(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.decide_business_action(uuid, uuid, text) to authenticated;
