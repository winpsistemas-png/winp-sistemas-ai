-- Reestruturacao Business OS da Winp Sistemas AI:
-- CRM em contacts, Financeiro com Faturas (2a via por programacao),
-- Documentos & Obrigacoes (Contabilidade/Servicos) e template de segmento Contabilidade.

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
) values (
  'contabilidade',
  'Contabilidade / Escritorio',
  'Escritorios contabeis e consultorias com CRM, Atendimento 24h, Financeiro/Faturas e Documentos & Obrigacoes (sem estoque).',
  array['atendimento', 'financeiro', 'contabilidade'],
  'Suporte prioritario do contador responsavel',
  '190',
  'Informar horarios, documentos solicitados, prazos cadastrados e consultar faturas/2a via diretamente no sistema sem inventar valores fiscais.',
  'Registrar duvidas fiscais, tributarias ou de folha e acionar o analista secundario do escritorio.',
  'Acionar o contador responsavel principal em caso de prazo fiscal vencendo hoje, fiscalizacao ou bloqueio urgente.',
  'Em situacoes de risco fisico ou incidente grave de seguranca, orientar acionar autoridades locais imediatamente e avisar o socio responsavel.',
  array['isencao garantida sem analise', 'nao precisa pagar imposto', 'pode sonegar']
) on conflict (slug) do nothing;

-- Evolucao do CRM de clientes (contacts)
alter table public.contacts
  add column document_number text not null default ''
    check (pg_catalog.char_length(document_number) <= 32),
  add column email text not null default ''
    check (pg_catalog.char_length(email) <= 254),
  add column notes text not null default ''
    check (pg_catalog.char_length(notes) <= 1000);

grant insert, update on public.contacts to authenticated;

create policy contacts_member_insert on public.contacts
  for insert to authenticated
  with check (winp_private.tenant_role_for(tenant_id) is not null);

create policy contacts_member_update on public.contacts
  for update to authenticated
  using (winp_private.tenant_role_for(tenant_id) is not null)
  with check (winp_private.tenant_role_for(tenant_id) is not null);

-- Faturas / Cobrancas (permitem consulta e 2a via 100% por programacao sem gastar IA)
create table public.invoices (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  contact_id uuid not null,
  reference_code text not null check (pg_catalog.char_length(pg_catalog.btrim(reference_code)) between 1 and 60),
  description text not null check (pg_catalog.char_length(pg_catalog.btrim(description)) between 1 and 200),
  amount_cents integer not null check (amount_cents between 1 and 100000000),
  due_date date not null,
  status text not null default 'open' check (status in ('open', 'paid', 'overdue', 'cancelled')),
  payment_link text not null default '' check (pg_catalog.char_length(payment_link) <= 500),
  barcode text not null default '' check (pg_catalog.char_length(barcode) <= 160),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  unique (tenant_id, reference_code),
  foreign key (tenant_id, contact_id) references public.contacts(tenant_id, id) on delete cascade
);

create index invoices_tenant_contact_status on public.invoices(tenant_id, contact_id, status, due_date);

-- Documentos & Obrigacoes (Contabilidade, Advocacia, Imobiliaria)
create table public.document_requests (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  contact_id uuid not null,
  title text not null check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 160),
  competence text not null default '' check (pg_catalog.char_length(competence) <= 20),
  due_date date,
  status text not null default 'pending' check (status in ('pending', 'received', 'approved')),
  notes text not null default '' check (pg_catalog.char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contacts(tenant_id, id) on delete cascade
);

create index document_requests_tenant_status on public.document_requests(tenant_id, status, due_date);

do $$
declare relation text;
begin
  foreach relation in array array['invoices', 'document_requests']
  loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated', relation);
    execute format('grant all on public.%I to service_role', relation);
    execute format('grant select, insert, update on public.%I to authenticated', relation);
    execute format(
      'create policy %I on public.%I for select to authenticated using (winp_private.tenant_role_for(tenant_id) is not null)',
      relation || '_tenant_read',
      relation
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (winp_private.tenant_role_for(tenant_id) = ''company_admin'')',
      relation || '_admin_insert',
      relation
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (winp_private.tenant_role_for(tenant_id) = ''company_admin'') with check (winp_private.tenant_role_for(tenant_id) = ''company_admin'')',
      relation || '_admin_update',
      relation
    );
  end loop;
end $$;

-- Consulta deterministica de faturas por telefone do WhatsApp (0 tokens de IA).
create function public.lookup_customer_invoices_by_phone(
  p_tenant_id uuid,
  p_phone text
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  digits text := pg_catalog.regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  caller_role text := current_setting('role', true);
  result jsonb;
begin
  if caller_role <> 'service_role' and winp_private.tenant_role_for(p_tenant_id) is null then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if pg_catalog.char_length(digits) < 8 then
    return '[]'::jsonb;
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'reference_code', i.reference_code,
        'description', i.description,
        'amount_cents', i.amount_cents,
        'due_date', i.due_date,
        'status', i.status,
        'payment_link', i.payment_link,
        'barcode', i.barcode
      )
      order by i.due_date asc, i.id asc
    ),
    '[]'::jsonb
  )
  into result
  from public.invoices i
  join public.contacts c on c.tenant_id = i.tenant_id and c.id = i.contact_id
  where i.tenant_id = p_tenant_id
    and pg_catalog.regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g') = digits
    and i.status in ('open', 'overdue')
  limit 10;

  return result;
end;
$$;

revoke all on function public.lookup_customer_invoices_by_phone(uuid, text) from public, anon, authenticated;
grant execute on function public.lookup_customer_invoices_by_phone(uuid, text) to authenticated, service_role;
