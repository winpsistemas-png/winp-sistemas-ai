-- Fechamento da Parte 2: Alertas reais de Plantao 24h via Brevo API
-- e escalonamento automatico ao contato secundario por Cron (FOR UPDATE SKIP LOCKED).

alter table public.triage_alerts
  add column notified_email text not null default ''
    check (pg_catalog.char_length(notified_email) <= 254),
  add column email_delivery_status text not null default 'not_sent'
    check (email_delivery_status in ('not_sent', 'sent', 'failed')),
  add column email_delivery_error text
    check (email_delivery_error is null or pg_catalog.char_length(email_delivery_error) <= 500),
  add column escalation_due_at timestamptz,
  add column secondary_notified_email text not null default ''
    check (pg_catalog.char_length(secondary_notified_email) <= 254),
  add column escalation_status text not null default 'none'
    check (escalation_status in ('none', 'pending', 'escalated', 'failed'));

create index triage_alerts_escalation_due
  on public.triage_alerts(escalation_due_at)
  where acknowledged_at is null and escalation_status = 'pending';

-- Inclui e-mails dos plantonistas no protocolo retornado por prepare_whatsapp_text_turn.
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
    'primary_contact_email', p.primary_contact_email,
    'secondary_contact_name', p.secondary_contact_name,
    'secondary_contact_email', p.secondary_contact_email,
    'escalation_timeout_minutes', p.escalation_timeout_minutes,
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

-- Evolui record_whatsapp_outbound_result com entrega Brevo e agendamento de escalonamento.
drop function if exists public.record_whatsapp_outbound_result(uuid, uuid, uuid, text, text, text, text, integer, text, text, text, integer, integer, text, text, text, boolean, text);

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
  p_notified_contact text default null,
  p_notified_email text default null,
  p_email_delivery_status text default 'not_sent',
  p_email_delivery_error text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  saved_id uuid;
  safe_triage text := case
    when p_triage_level in ('normal', 'moderate', 'urgent', 'emergency') then p_triage_level
    else 'normal'
  end;
  safe_email_status text := case
    when p_email_delivery_status in ('not_sent', 'sent', 'failed') then p_email_delivery_status
    else 'not_sent'
  end;
  timeout_mins integer := 15;
  needs_escalation boolean := false;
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
    select coalesce(tp.escalation_timeout_minutes, 15)
      into timeout_mins
    from public.tenant_protocols tp
    where tp.tenant_id = p_tenant_id;

    needs_escalation := safe_triage in ('urgent', 'emergency');

    insert into public.triage_alerts(
      tenant_id,
      conversation_id,
      severity,
      summary,
      notified_contact,
      notified_channel,
      notified_email,
      email_delivery_status,
      email_delivery_error,
      escalation_due_at,
      escalation_status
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
      case when safe_email_status = 'sent' then 'email' else 'panel' end,
      pg_catalog.left(coalesce(pg_catalog.btrim(p_notified_email), ''), 254),
      safe_email_status,
      pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_email_delivery_error, '')), ''), 500),
      case when needs_escalation then now() + pg_catalog.make_interval(mins => timeout_mins) else null end,
      case when needs_escalation then 'pending' else 'none' end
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

revoke all on function public.record_whatsapp_outbound_result(uuid, uuid, uuid, text, text, text, text, integer, text, text, text, integer, integer, text, text, text, boolean, text, text, text, text) from public, anon, authenticated;
grant execute on function public.record_whatsapp_outbound_result(uuid, uuid, uuid, text, text, text, text, integer, text, text, text, integer, integer, text, text, text, boolean, text, text, text, text) to service_role;

-- Cron (service_role): reserva atomicamente alertas vencidos sem confirmacao para escalonar ao secundario.
create function public.claim_due_alert_escalations(
  p_limit integer default 10
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  safe_limit integer := least(greatest(coalesce(p_limit, 10), 1), 20);
  claimed jsonb;
begin
  with due as (
    select
      a.tenant_id,
      a.id as alert_id,
      a.conversation_id,
      a.severity,
      a.summary,
      t.name as tenant_name,
      coalesce(tp.primary_contact_name, '') as primary_contact_name,
      coalesce(tp.secondary_contact_name, '') as secondary_contact_name,
      coalesce(tp.secondary_contact_email, '') as secondary_contact_email,
      coalesce(tp.secondary_contact_phone, '') as secondary_contact_phone
    from public.triage_alerts a
    join public.tenants t on t.id = a.tenant_id
    left join public.tenant_protocols tp on tp.tenant_id = a.tenant_id
    where a.acknowledged_at is null
      and a.escalation_status = 'pending'
      and a.escalation_due_at is not null
      and a.escalation_due_at <= now()
    order by a.escalation_due_at asc, a.id asc
    limit safe_limit
    for update of a skip locked
  ),
  updated as (
    update public.triage_alerts a
    set escalation_status = 'escalated',
        escalated_to_secondary_at = now(),
        secondary_notified_email = d.secondary_contact_email
    from due d
    where a.tenant_id = d.tenant_id and a.id = d.alert_id
    returning d.*
  ),
  audited as (
    insert into public.audit_logs(tenant_id, action)
    select tenant_id, 'triage_alert_escalated_secondary'
    from updated
    returning tenant_id
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'alert_id', u.alert_id,
        'tenant_id', u.tenant_id,
        'tenant_name', u.tenant_name,
        'conversation_id', u.conversation_id,
        'severity', u.severity,
        'summary', u.summary,
        'primary_contact_name', u.primary_contact_name,
        'secondary_contact_name', u.secondary_contact_name,
        'secondary_contact_email', u.secondary_contact_email,
        'secondary_contact_phone', u.secondary_contact_phone
      )
    ),
    '[]'::jsonb
  )
  into claimed
  from updated u;

  return claimed;
end;
$$;

revoke all on function public.claim_due_alert_escalations(integer) from public, anon, authenticated;
grant execute on function public.claim_due_alert_escalations(integer) to service_role;

create function public.complete_alert_escalation_delivery(
  p_tenant_id uuid,
  p_alert_id uuid,
  p_status text,
  p_error text default null
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  updated_rows integer;
begin
  if p_status not in ('escalated', 'failed') then
    raise exception 'invalid escalation status' using errcode = '22023';
  end if;

  update public.triage_alerts
  set escalation_status = p_status,
      email_delivery_error = coalesce(
        pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_error, '')), ''), 500),
        email_delivery_error
      )
  where tenant_id = p_tenant_id and id = p_alert_id;

  get diagnostics updated_rows = row_count;
  return updated_rows > 0;
end;
$$;

revoke all on function public.complete_alert_escalation_delivery(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.complete_alert_escalation_delivery(uuid, uuid, text, text) to service_role;
