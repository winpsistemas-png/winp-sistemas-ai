create table public.channels (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  provider text not null check (provider in ('whatsapp', 'telephone')),
  provider_number_id text not null unique,
  status text not null default 'draft' check (status in ('draft', 'testing', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);
create index channels_tenant on public.channels(tenant_id);
alter table public.channels enable row level security;
revoke all on public.channels from public, anon, authenticated;
grant all on public.channels to service_role;
grant select on public.channels to authenticated;
create policy channels_company_read on public.channels for select to authenticated
using (winp_private.tenant_role_for(tenant_id) is not null);

alter table public.conversations add column channel_id uuid;
alter table public.conversations add constraint conversations_channel_fk
  foreign key (tenant_id, channel_id) references public.channels(tenant_id, id);
create unique index conversations_channel_contact
  on public.conversations(tenant_id, channel_id, contact_id) where channel_id is not null;

alter table public.messages add column provider_message_id text;
alter table public.messages add column kind text not null default 'text'
  check (kind in ('text', 'audio', 'image', 'document', 'other'));
create unique index messages_provider_id on public.messages(tenant_id, provider_message_id)
  where provider_message_id is not null;

create function public.ingest_whatsapp_text(
  phone_number_id text, message_id text, sender_phone text, content text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  target_tenant uuid;
  target_channel uuid;
  target_contact uuid;
  target_conversation uuid;
  inserted_count integer;
begin
  if phone_number_id is null or length(phone_number_id) > 100 or
     message_id is null or length(message_id) > 250 or
     sender_phone !~ '^[0-9]{8,20}$' or
     content is null or length(content) = 0 or length(content) > 10000 then
    return false;
  end if;

  select c.tenant_id, c.id into target_tenant, target_channel
  from public.channels c
  where c.provider = 'whatsapp' and c.provider_number_id = phone_number_id
    and c.status in ('testing', 'active');
  if target_tenant is null then return false; end if;

  insert into public.events(tenant_id, provider, external_id, payload)
  values (target_tenant, 'whatsapp', message_id,
    pg_catalog.jsonb_build_object('phone_number_id', phone_number_id, 'sender_phone', sender_phone))
  on conflict (tenant_id, provider, external_id) do nothing;
  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then return false; end if;

  insert into public.contacts(tenant_id, display_name, phone)
  values (target_tenant, sender_phone, sender_phone)
  on conflict (tenant_id, phone) do update set phone = excluded.phone
  returning id into target_contact;

  insert into public.conversations(tenant_id, contact_id, channel_id, status)
  values (target_tenant, target_contact, target_channel, 'waiting')
  on conflict (tenant_id, channel_id, contact_id) where channel_id is not null
  do nothing;
  select id into target_conversation from public.conversations
  where tenant_id = target_tenant and channel_id = target_channel and contact_id = target_contact;

  insert into public.messages(tenant_id, conversation_id, direction, body, provider_message_id, kind)
  values (target_tenant, target_conversation, 'inbound', content, message_id, 'text');
  return true;
end;
$$;

revoke all on function public.ingest_whatsapp_text(text,text,text,text) from public, anon, authenticated;
grant execute on function public.ingest_whatsapp_text(text,text,text,text) to service_role;
