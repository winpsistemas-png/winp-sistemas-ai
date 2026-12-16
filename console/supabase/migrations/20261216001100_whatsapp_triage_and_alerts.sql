-- Parte 2: Atendimento WhatsApp Especializado em 4 Niveis,
-- roteamento deterministico de faturas/horarios no turno (0 tokens de IA)
-- e Central Inteligente com Alertas de Plantao e confirmacao de recebimento.

alter table public.conversations
  add column triage_level text not null default 'normal'
    check (triage_level in ('normal', 'moderate', 'urgent', 'emergency')),
  add column ai_summary text
    check (ai_summary is null or pg_catalog.char_length(ai_summary) <= 600);

create index conversations_tenant_triage
  on public.conversations(tenant_id, triage_level, last_message_at desc);

create table public.triage_alerts (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  conversation_id uuid not null,
  severity text not null check (severity in ('moderate', 'urgent', 'emergency')),
  summary text not null check (pg_catalog.char_length(pg_catalog.btrim(summary)) between 1 and 600),
  notified_contact text not null default '' check (pg_catalog.char_length(notified_contact) <= 200),
  notified_channel text not null default 'panel' check (notified_channel in ('panel', 'email')),
  sent_at timestamptz not null default now(),
  acknowledged_by uuid references auth.users(id) on delete set null,
  acknowledged_at timestamptz,
  escalated_to_secondary_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, conversation_id) references public.conversations(tenant_id, id) on delete cascade
);

create index triage_alerts_tenant_open
  on public.triage_alerts(tenant_id, acknowledged_at, created_at desc);

alter table public.triage_alerts enable row level security;
revoke all on public.triage_alerts from public, anon, authenticated;
grant all on public.triage_alerts to service_role;
grant select on public.triage_alerts to authenticated;

create policy triage_alerts_tenant_read on public.triage_alerts
  for select to authenticated
  using (winp_private.tenant_role_for(tenant_id) is not null);

-- Confirmacao explicita de recebimento do alerta pela equipe (separada do envio).
create function public.acknowledge_triage_alert(
  company_id uuid,
  target_alert_id uuid
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  updated_rows integer;
begin
  if actor is null or winp_private.tenant_role_for(company_id) is null then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  update public.triage_alerts
  set acknowledged_by = actor,
      acknowledged_at = now()
  where tenant_id = company_id
    and id = target_alert_id
    and acknowledged_at is null;

  get diagnostics updated_rows = row_count;
  if updated_rows = 0 then
    return false;
  end if;

  insert into public.audit_logs(tenant_id, actor_user_id, action)
  values (company_id, actor, 'triage_alert_acknowledged');

  return true;
end;
$$;

revoke all on function public.acknowledge_triage_alert(uuid, uuid) from public, anon, authenticated;
grant execute on function public.acknowledge_triage_alert(uuid, uuid) to authenticated;

-- Evolui prepare_whatsapp_text_turn para incluir protocolo da area e faturas abertas (Codigo Primeiro).
create or replace function public.prepare_whatsapp_text_turn(
  phone_number_id text,
  message_id text,
  sender_phone text,
  content text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  target_tenant uuid;
  target_tenant_name text;
  target_channel uuid;
  target_daily_limit integer;
  target_handoff_message text;
  target_access_token text;
  target_contact uuid;
  target_conversation uuid;
  current_status text;
  inserted_events integer;
  inbound_msg_id uuid;
  active_agent jsonb;
  knowledge_items jsonb;
  recent_history jsonb;
  protocol_payload jsonb;
  open_invoices jsonb;
  quota_reserved boolean;
begin
  if phone_number_id is null or pg_catalog.char_length(phone_number_id) > 100 or
     message_id is null or pg_catalog.char_length(message_id) > 250 or
     sender_phone is null or sender_phone !~ '^[0-9]{8,20}$' or
     content is null or pg_catalog.char_length(pg_catalog.btrim(content)) = 0 or pg_catalog.char_length(content) > 10000 then
    return pg_catalog.jsonb_build_object('action', 'invalid');
  end if;

  select c.tenant_id, t.name, c.id, c.daily_ai_limit, c.handoff_message
    into target_tenant, target_tenant_name, target_channel, target_daily_limit, target_handoff_message
  from public.channels c
  join public.tenants t on t.id = c.tenant_id
  where c.provider = 'whatsapp'
    and c.provider_number_id = phone_number_id
    and c.status in ('testing', 'active');

  if target_tenant is null then
    return pg_catalog.jsonb_build_object('action', 'ignored', 'reason', 'channel_not_ready');
  end if;

  insert into public.events(tenant_id, provider, external_id, payload)
  values (
    target_tenant,
    'whatsapp',
    message_id,
    pg_catalog.jsonb_build_object('phone_number_id', phone_number_id, 'sender_phone', sender_phone)
  )
  on conflict (tenant_id, provider, external_id) do nothing;

  get diagnostics inserted_events = row_count;
  if inserted_events = 0 then
    return pg_catalog.jsonb_build_object('action', 'duplicate');
  end if;

  insert into public.contacts(tenant_id, display_name, phone)
  values (target_tenant, sender_phone, sender_phone)
  on conflict (tenant_id, phone) do update set phone = excluded.phone
  returning id into target_contact;

  insert into public.conversations(tenant_id, contact_id, channel_id, status, last_message_at, updated_at)
  values (target_tenant, target_contact, target_channel, 'waiting', now(), now())
  on conflict (tenant_id, channel_id, contact_id) where channel_id is not null
  do update set last_message_at = now(), updated_at = now()
  returning id, status into target_conversation, current_status;

  insert into public.messages(
    tenant_id,
    conversation_id,
    direction,
    body,
    provider_message_id,
    kind,
    sender_type,
    delivery_status
  ) values (
    target_tenant,
    target_conversation,
    'inbound',
    content,
    message_id,
    'text',
    'customer',
    'received'
  )
  returning id into inbound_msg_id;

  insert into public.usage(tenant_id, metric, quantity)
  values (target_tenant, 'whatsapp_inbound_text', 1);

  select cc.meta_access_token into target_access_token
  from winp_private.channel_credentials cc
  where cc.tenant_id = target_tenant and cc.channel_id = target_channel;

  if current_status = 'human' then
    return pg_catalog.jsonb_build_object(
      'action', 'human_only',
      'tenant_id', target_tenant,
      'conversation_id', target_conversation,
      'inbound_message_id', inbound_msg_id
    );
  end if;

  select pg_catalog.jsonb_build_object(
    'segment_slug', p.segment_slug,
    'business_hours', p.business_hours,
    'primary_contact_name', p.primary_contact_name,
    'secondary_contact_name', p.secondary_contact_name,
    'emergency_service_name', p.emergency_service_name,
    'emergency_service_phone', p.emergency_service_phone,
    'normal_guidance', p.normal_guidance,
    'moderate_guidance', p.moderate_guidance,
    'urgent_guidance', p.urgent_guidance,
    'emergency_guidance', p.emergency_guidance,
    'prohibited_terms', coalesce(to_jsonb(p.prohibited_terms), '[]'::jsonb)
  )
  into protocol_payload
  from public.tenant_protocols p
  where p.tenant_id = target_tenant;

  open_invoices := public.lookup_customer_invoices_by_phone(target_tenant, sender_phone);

  select pg_catalog.jsonb_build_object(
    'id', a.id,
    'name', a.name,
    'tone', a.tone,
    'instructions', a.instructions,
    'rules', a.rules
  )
  into active_agent
  from public.agents a
  where a.tenant_id = target_tenant and a.enabled = true
  order by a.created_at asc, a.id asc
  limit 1;

  if active_agent is null then
    update public.conversations
    set status = 'human',
        handoff_reason = 'Nenhum agente de IA habilitado para a empresa.',
        updated_at = now()
    where tenant_id = target_tenant and id = target_conversation;

    return pg_catalog.jsonb_build_object(
      'action', 'handoff',
      'reason', 'no_active_agent',
      'tenant_id', target_tenant,
      'tenant_name', target_tenant_name,
      'channel_id', target_channel,
      'conversation_id', target_conversation,
      'inbound_message_id', inbound_msg_id,
      'phone_number_id', phone_number_id,
      'sender_phone', sender_phone,
      'handoff_message', target_handoff_message,
      'channel_access_token', target_access_token,
      'protocol', protocol_payload,
      'open_invoices', open_invoices
    );
  end if;

  insert into winp_private.whatsapp_ai_quota as quota (tenant_id, usage_day, requests)
  values (target_tenant, (now() at time zone 'UTC')::date, 1)
  on conflict (tenant_id, usage_day) do update
    set requests = quota.requests + 1
    where quota.requests < target_daily_limit
  returning true into quota_reserved;

  if coalesce(quota_reserved, false) is false then
    update public.conversations
    set status = 'human',
        handoff_reason = 'Limite diário de respostas de IA atingido.',
        updated_at = now()
    where tenant_id = target_tenant and id = target_conversation;

    return pg_catalog.jsonb_build_object(
      'action', 'handoff',
      'reason', 'quota_exceeded',
      'tenant_id', target_tenant,
      'tenant_name', target_tenant_name,
      'channel_id', target_channel,
      'conversation_id', target_conversation,
      'inbound_message_id', inbound_msg_id,
      'phone_number_id', phone_number_id,
      'sender_phone', sender_phone,
      'handoff_message', target_handoff_message,
      'channel_access_token', target_access_token,
      'protocol', protocol_payload,
      'open_invoices', open_invoices
    );
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'kind', k.kind,
        'title', k.title,
        'body', k.body,
        'price_cents', k.price_cents
      )
      order by k.created_at desc, k.id asc
    ),
    '[]'::jsonb
  )
  into knowledge_items
  from (
    select kind, title, body, price_cents, created_at, id
    from public.knowledge
    where tenant_id = target_tenant
    order by created_at desc, id asc
    limit 30
  ) k;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'role', case when h.direction = 'inbound' then 'user' else 'assistant' end,
        'content', h.body
      )
      order by h.created_at asc, h.id asc
    ),
    '[]'::jsonb
  )
  into recent_history
  from (
    select direction, body, created_at, id
    from public.messages
    where tenant_id = target_tenant
      and conversation_id = target_conversation
      and id <> inbound_msg_id
      and kind = 'text'
      and delivery_status in ('received', 'sent')
    order by created_at desc, id desc
    limit 6
  ) h;

  update public.conversations
  set status = 'ai',
      handoff_reason = null,
      updated_at = now()
  where tenant_id = target_tenant and id = target_conversation;

  return pg_catalog.jsonb_build_object(
    'action', 'respond',
    'tenant_id', target_tenant,
    'tenant_name', target_tenant_name,
    'channel_id', target_channel,
    'conversation_id', target_conversation,
    'inbound_message_id', inbound_msg_id,
    'phone_number_id', phone_number_id,
    'sender_phone', sender_phone,
    'handoff_message', target_handoff_message,
    'channel_access_token', target_access_token,
    'agent', active_agent,
    'knowledge', knowledge_items,
    'history', recent_history,
    'protocol', protocol_payload,
    'open_invoices', open_invoices
  );
end;
$$;

-- Evolui record_whatsapp_outbound_result (mantendo retrocompatibilidade) para gravar triagem e alertas.
drop function if exists public.record_whatsapp_outbound_result(uuid, uuid, uuid, text, text, text, text, integer, text, text, text, integer, integer, text);

create function public.record_whatsapp_outbound_result(
  p_tenant_id uuid,
  p_conversation_id uuid,
  p_reply_to_message_id uuid,
  p_sender_type text,
  p_body text,
  p_delivery_status text,
  p_provider_message_id text default null,
  p_delivery_attempts integer default 1,
  p_delivery_error text default null,
  p_next_status text default null,
  p_handoff_reason text default null,
  p_input_tokens integer default 0,
  p_output_tokens integer default 0,
  p_audit_action text default null,
  p_triage_level text default 'normal',
  p_ai_summary text default null,
  p_create_alert boolean default false,
  p_notified_contact text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  saved_id uuid;
  safe_triage text := case
    when p_triage_level in ('normal', 'moderate', 'urgent', 'emergency') then p_triage_level
    else 'normal'
  end;
begin
  if p_sender_type not in ('ai', 'system') or p_delivery_status not in ('sent', 'failed') then
    raise exception 'invalid outbound parameters' using errcode = '22023';
  end if;

  insert into public.messages(
    tenant_id,
    conversation_id,
    direction,
    body,
    provider_message_id,
    kind,
    sender_type,
    delivery_status,
    delivery_attempts,
    delivery_error,
    reply_to_message_id
  ) values (
    p_tenant_id,
    p_conversation_id,
    'outbound',
    p_body,
    nullif(pg_catalog.btrim(coalesce(p_provider_message_id, '')), ''),
    'text',
    p_sender_type,
    p_delivery_status,
    greatest(coalesce(p_delivery_attempts, 1), 0),
    pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_delivery_error, '')), ''), 500),
    p_reply_to_message_id
  )
  on conflict (tenant_id, reply_to_message_id)
    where direction = 'outbound'
      and sender_type in ('ai', 'system')
      and reply_to_message_id is not null
  do nothing
  returning id into saved_id;

  update public.conversations
  set status = case
        when p_next_status in ('ai', 'human', 'waiting', 'closed') then p_next_status
        else status
      end,
      handoff_reason = case
        when p_next_status = 'human' then pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_handoff_reason, '')), ''), 300)
        else handoff_reason
      end,
      triage_level = safe_triage,
      ai_summary = coalesce(pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_ai_summary, '')), ''), 600), ai_summary),
      last_message_at = now(),
      updated_at = now()
  where tenant_id = p_tenant_id and id = p_conversation_id;

  if p_create_alert and safe_triage in ('moderate', 'urgent', 'emergency') then
    insert into public.triage_alerts(
      tenant_id,
      conversation_id,
      severity,
      summary,
      notified_contact,
      notified_channel
    ) values (
      p_tenant_id,
      p_conversation_id,
      safe_triage,
      coalesce(
        pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_ai_summary, '')), ''), 600),
        pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_handoff_reason, '')), ''), 600),
        'Alerta de triagem registrado.'
      ),
      pg_catalog.left(coalesce(pg_catalog.btrim(p_notified_contact), ''), 200),
      'panel'
    );
  end if;

  if p_delivery_status = 'sent' then
    insert into public.usage(tenant_id, metric, quantity)
    values (p_tenant_id, 'whatsapp_outbound_text', 1);
  else
    insert into public.usage(tenant_id, metric, quantity)
    values (p_tenant_id, 'whatsapp_outbound_failed', 1);
  end if;

  if coalesce(p_input_tokens, 0) > 0 then
    insert into public.usage(tenant_id, metric, quantity)
    values (p_tenant_id, 'openai_input_tokens', p_input_tokens);
  end if;

  if coalesce(p_output_tokens, 0) > 0 then
    insert into public.usage(tenant_id, metric, quantity)
    values (p_tenant_id, 'openai_output_tokens', p_output_tokens);
  end if;

  if nullif(pg_catalog.btrim(coalesce(p_audit_action, '')), '') is not null then
    insert into public.audit_logs(tenant_id, action)
    values (p_tenant_id, pg_catalog.btrim(p_audit_action));
  end if;

  return saved_id;
end;
$$;

revoke all on function public.record_whatsapp_outbound_result(uuid, uuid, uuid, text, text, text, text, integer, text, text, text, integer, integer, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.record_whatsapp_outbound_result(uuid, uuid, uuid, text, text, text, text, integer, text, text, text, integer, integer, text, text, text, boolean, text) to service_role;
