-- Etapa 4: envio oficial WhatsApp texto, cota por empresa, rastreamento de entregas e transferencia humana operacional.

alter table public.channels
  add column display_label text not null default ''
    check (pg_catalog.char_length(display_label) <= 120),
  add column daily_ai_limit integer not null default 200
    check (daily_ai_limit between 1 and 10000),
  add column handoff_message text not null
    default 'Vou encaminhar sua conversa para nossa equipe. Em breve um atendente continuará por aqui.'
    check (pg_catalog.char_length(pg_catalog.btrim(handoff_message)) between 1 and 1000),
  add column updated_at timestamptz not null default now();

grant update (display_label, handoff_message, updated_at) on public.channels to authenticated;

create policy channels_company_admin_update on public.channels
  for update to authenticated
  using (winp_private.tenant_role_for(tenant_id) = 'company_admin')
  with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

grant usage on schema winp_private to service_role;

create table winp_private.channel_credentials (
  tenant_id uuid not null,
  channel_id uuid not null,
  meta_access_token text not null check (pg_catalog.char_length(pg_catalog.btrim(meta_access_token)) > 0),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, channel_id),
  foreign key (tenant_id, channel_id) references public.channels(tenant_id, id) on delete cascade
);
revoke all on winp_private.channel_credentials from public, anon, authenticated;
grant all on winp_private.channel_credentials to service_role;

create table winp_private.whatsapp_ai_quota (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  usage_day date not null,
  requests integer not null check (requests >= 1),
  primary key (tenant_id, usage_day)
);
revoke all on winp_private.whatsapp_ai_quota from public, anon, authenticated;
grant all on winp_private.whatsapp_ai_quota to service_role;

alter table public.conversations
  add column handoff_reason text check (handoff_reason is null or pg_catalog.char_length(handoff_reason) <= 300),
  add column last_message_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now();

create index conversations_tenant_recent
  on public.conversations(tenant_id, last_message_at desc, id);

alter table public.messages
  add column sender_type text not null default 'customer'
    check (sender_type in ('customer', 'ai', 'human', 'system')),
  add column actor_user_id uuid references auth.users(id) on delete set null,
  add column delivery_status text not null default 'received'
    check (delivery_status in ('received', 'pending', 'sent', 'failed')),
  add column delivery_attempts integer not null default 0 check (delivery_attempts >= 0),
  add column delivery_error text check (delivery_error is null or pg_catalog.char_length(delivery_error) <= 500),
  add column reply_to_message_id uuid;

alter table public.messages
  add constraint messages_reply_to_fk
  foreign key (tenant_id, reply_to_message_id) references public.messages(tenant_id, id) on delete set null;

create unique index messages_auto_reply_once
  on public.messages(tenant_id, reply_to_message_id)
  where direction = 'outbound'
    and sender_type in ('ai', 'system')
    and reply_to_message_id is not null;

create index messages_delivery_pending
  on public.messages(tenant_id, delivery_status, created_at)
  where delivery_status in ('pending', 'failed');

-- Funcao administrativa de plataforma para cadastrar ou atualizar canal WhatsApp de uma empresa.
create function public.configure_whatsapp_channel(
  company_id uuid,
  phone_number_id text,
  channel_status text default 'testing',
  label text default '',
  ai_daily_limit integer default 200
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  saved_id uuid;
begin
  if not (select winp_private.is_platform_admin()) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if phone_number_id is null
     or pg_catalog.btrim(phone_number_id) = ''
     or pg_catalog.char_length(pg_catalog.btrim(phone_number_id)) > 100
     or channel_status not in ('draft', 'testing', 'active', 'suspended')
     or ai_daily_limit not between 1 and 10000 then
    raise exception 'invalid channel configuration' using errcode = '22023';
  end if;

  insert into public.channels(tenant_id, provider, provider_number_id, status, display_label, daily_ai_limit)
  values (
    company_id,
    'whatsapp',
    pg_catalog.btrim(phone_number_id),
    channel_status,
    pg_catalog.left(pg_catalog.btrim(coalesce(label, '')), 120),
    ai_daily_limit
  )
  on conflict (provider_number_id) do update
    set status = excluded.status,
        display_label = excluded.display_label,
        daily_ai_limit = excluded.daily_ai_limit,
        updated_at = now()
    where public.channels.tenant_id = company_id
  returning id into saved_id;

  if saved_id is null then
    raise exception 'channel belongs to another tenant' using errcode = '23505';
  end if;

  insert into public.audit_logs(tenant_id, actor_user_id, action)
  values (company_id, (select auth.uid()), 'whatsapp_channel_configured');

  return saved_id;
end;
$$;

revoke all on function public.configure_whatsapp_channel(uuid, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.configure_whatsapp_channel(uuid, text, text, text, integer) to authenticated;

-- Transicao segura de status da conversa pela equipe da empresa (assumir humano, devolver IA, encerrar).
create function public.transition_conversation_status(
  company_id uuid,
  target_conversation_id uuid,
  next_status text,
  reason text default null
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  updated_rows integer;
  audit_name text;
begin
  if actor is null or winp_private.tenant_role_for(company_id) is null then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if next_status not in ('human', 'ai', 'closed') then
    raise exception 'invalid status transition' using errcode = '22023';
  end if;

  update public.conversations
  set status = next_status,
      assigned_user_id = case
        when next_status = 'human' then actor
        when next_status = 'ai' then null
        else assigned_user_id
      end,
      handoff_reason = case
        when next_status = 'human' then pg_catalog.left(nullif(pg_catalog.btrim(coalesce(reason, '')), ''), 300)
        when next_status = 'ai' then null
        else handoff_reason
      end,
      updated_at = now()
  where tenant_id = company_id
    and id = target_conversation_id;

  get diagnostics updated_rows = row_count;
  if updated_rows = 0 then
    return false;
  end if;

  audit_name := case next_status
    when 'human' then 'conversation_handoff_human'
    when 'ai' then 'conversation_returned_to_ai'
    else 'conversation_closed'
  end;

  insert into public.audit_logs(tenant_id, actor_user_id, action)
  values (company_id, actor, audit_name);

  return true;
end;
$$;

revoke all on function public.transition_conversation_status(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.transition_conversation_status(uuid, uuid, text, text) to authenticated;

-- Registro de resposta humana na Central da empresa (garante modo humano e retorna contexto de envio).
create function public.queue_human_reply(
  company_id uuid,
  target_conversation_id uuid,
  reply_body text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  cleaned text := pg_catalog.btrim(coalesce(reply_body, ''));
  target_contact_phone text;
  target_channel_id uuid;
  target_provider_number_id text;
  target_channel_status text;
  saved_message_id uuid;
begin
  if actor is null or winp_private.tenant_role_for(company_id) is null then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if cleaned = '' or pg_catalog.char_length(cleaned) > 4096 then
    raise exception 'invalid message body' using errcode = '22023';
  end if;

  select ct.phone, cv.channel_id, ch.provider_number_id, ch.status
    into target_contact_phone, target_channel_id, target_provider_number_id, target_channel_status
  from public.conversations cv
  join public.contacts ct on ct.tenant_id = cv.tenant_id and ct.id = cv.contact_id
  left join public.channels ch on ch.tenant_id = cv.tenant_id and ch.id = cv.channel_id
  where cv.tenant_id = company_id
    and cv.id = target_conversation_id;

  if not found then
    return null;
  end if;

  update public.conversations
  set status = 'human',
      assigned_user_id = actor,
      last_message_at = now(),
      updated_at = now()
  where tenant_id = company_id
    and id = target_conversation_id;

  insert into public.messages(
    tenant_id,
    conversation_id,
    direction,
    body,
    kind,
    sender_type,
    actor_user_id,
    delivery_status
  ) values (
    company_id,
    target_conversation_id,
    'outbound',
    cleaned,
    'text',
    'human',
    actor,
    'pending'
  )
  returning id into saved_message_id;

  insert into public.audit_logs(tenant_id, actor_user_id, action)
  values (company_id, actor, 'human_reply_queued');

  return pg_catalog.jsonb_build_object(
    'message_id', saved_message_id,
    'conversation_id', target_conversation_id,
    'channel_id', target_channel_id,
    'phone_number_id', target_provider_number_id,
    'channel_status', target_channel_status,
    'recipient_phone', target_contact_phone
  );
end;
$$;

revoke all on function public.queue_human_reply(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.queue_human_reply(uuid, uuid, text) to authenticated;

-- Backend (service_role): ingestao idempotente + carregamento de contexto para resposta WhatsApp texto.
create function public.prepare_whatsapp_text_turn(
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
      'channel_access_token', target_access_token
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
      'channel_access_token', target_access_token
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
    'history', recent_history
  );
end;
$$;

revoke all on function public.prepare_whatsapp_text_turn(text, text, text, text) from public, anon, authenticated;
grant execute on function public.prepare_whatsapp_text_turn(text, text, text, text) to service_role;

-- Backend (service_role): registra resultado do envio automatico (IA ou aviso de transferencia), status e uso.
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
  p_audit_action text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  saved_id uuid;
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

  if p_next_status in ('ai', 'human', 'waiting', 'closed') then
    update public.conversations
    set status = p_next_status,
        handoff_reason = case
          when p_next_status = 'human' then pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_handoff_reason, '')), ''), 300)
          else handoff_reason
        end,
        last_message_at = now(),
        updated_at = now()
    where tenant_id = p_tenant_id and id = p_conversation_id;
  else
    update public.conversations
    set last_message_at = now(),
        updated_at = now()
    where tenant_id = p_tenant_id and id = p_conversation_id;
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

revoke all on function public.record_whatsapp_outbound_result(uuid, uuid, uuid, text, text, text, text, integer, text, text, text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.record_whatsapp_outbound_result(uuid, uuid, uuid, text, text, text, text, integer, text, text, text, integer, integer, text) to service_role;

-- Backend (service_role): conclui o status de entrega de uma mensagem humana enviada pela Central.
create function public.complete_human_reply_delivery(
  p_tenant_id uuid,
  p_message_id uuid,
  p_delivery_status text,
  p_provider_message_id text default null,
  p_delivery_attempts integer default 1,
  p_delivery_error text default null
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  updated_rows integer;
begin
  if p_delivery_status not in ('sent', 'failed') then
    raise exception 'invalid delivery status' using errcode = '22023';
  end if;

  update public.messages
  set delivery_status = p_delivery_status,
      provider_message_id = coalesce(nullif(pg_catalog.btrim(coalesce(p_provider_message_id, '')), ''), provider_message_id),
      delivery_attempts = greatest(coalesce(p_delivery_attempts, 1), 0),
      delivery_error = pg_catalog.left(nullif(pg_catalog.btrim(coalesce(p_delivery_error, '')), ''), 500)
  where tenant_id = p_tenant_id
    and id = p_message_id
    and direction = 'outbound'
    and sender_type = 'human';

  get diagnostics updated_rows = row_count;
  if updated_rows = 0 then
    return false;
  end if;

  if p_delivery_status = 'sent' then
    insert into public.usage(tenant_id, metric, quantity)
    values (p_tenant_id, 'whatsapp_outbound_human', 1);
  else
    insert into public.usage(tenant_id, metric, quantity)
    values (p_tenant_id, 'whatsapp_outbound_failed', 1);
  end if;

  return true;
end;
$$;

revoke all on function public.complete_human_reply_delivery(uuid, uuid, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.complete_human_reply_delivery(uuid, uuid, text, text, integer, text) to service_role;

-- Backend (service_role): leitura de credencial privada de canal para envio humano a partir do servidor do painel.
create function public.get_channel_access_token(
  p_tenant_id uuid,
  p_channel_id uuid
) returns text
language sql stable security definer set search_path = ''
as $$
  select meta_access_token
  from winp_private.channel_credentials
  where tenant_id = p_tenant_id
    and channel_id = p_channel_id;
$$;

revoke all on function public.get_channel_access_token(uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_channel_access_token(uuid, uuid) to service_role;
