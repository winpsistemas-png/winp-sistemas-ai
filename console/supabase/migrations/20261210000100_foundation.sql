create schema winp_private;
revoke all on schema winp_private from public;
grant usage on schema winp_private to authenticated;

create type public.tenant_role as enum ('company_admin', 'attendant');

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.memberships (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.tenant_role not null,
  primary key (tenant_id, user_id)
);
create index memberships_user on public.memberships(user_id, tenant_id);

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.agents (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null,
  instructions text not null default '',
  rules text not null default '',
  tone text not null default '',
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table public.contacts (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  display_name text not null,
  phone text,
  unique (tenant_id, phone),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table public.conversations (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  contact_id uuid not null,
  status text not null default 'waiting' check (status in ('waiting', 'ai', 'human', 'closed')),
  assigned_user_id uuid,
  foreign key (tenant_id, contact_id) references public.contacts(tenant_id, id),
  foreign key (tenant_id, assigned_user_id) references public.memberships(tenant_id, user_id),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table public.messages (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  conversation_id uuid not null,
  direction text not null check (direction in ('inbound', 'outbound')),
  body text not null,
  foreign key (tenant_id, conversation_id) references public.conversations(tenant_id, id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table public.knowledge (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  title text not null,
  body text not null,
  kind text not null check (kind in ('faq', 'catalog', 'price')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table public.events (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  provider text not null,
  external_id text not null,
  payload jsonb not null,
  unique (tenant_id, provider, external_id),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table public.usage (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  metric text not null,
  quantity numeric not null check (quantity >= 0),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table public.subscriptions (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  provider text not null,
  status text not null,
  unique (tenant_id, provider),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table public.audit_logs (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create index conversations_contact on public.conversations(tenant_id, contact_id);
create index conversations_assignee on public.conversations(tenant_id, assigned_user_id);
create index messages_timeline on public.messages(tenant_id, conversation_id, created_at);

create function winp_private.is_platform_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select from public.platform_admins where user_id = (select auth.uid())) $$;

create function winp_private.tenant_role_for(target uuid)
returns public.tenant_role language sql stable security definer set search_path = ''
as $$ select role from public.memberships where tenant_id = target and user_id = (select auth.uid()) $$;

revoke all on all functions in schema winp_private from public, anon, authenticated;
grant execute on all functions in schema winp_private to authenticated;

do $$
declare relation text;
begin
  foreach relation in array array['tenants','memberships','platform_admins','agents','contacts','conversations','messages','knowledge','events','usage','subscriptions','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from anon, authenticated, public', relation);
    execute format('grant all on public.%I to service_role', relation);
  end loop;
  foreach relation in array array['agents','contacts','conversations','messages','knowledge']
  loop
    execute format('grant select on public.%I to authenticated', relation);
    execute format('create policy tenant_read on public.%I for select to authenticated using (winp_private.tenant_role_for(tenant_id) is not null)', relation);
  end loop;
  foreach relation in array array['usage','subscriptions','audit_logs']
  loop
    execute format('grant select on public.%I to authenticated', relation);
    execute format('create policy company_admin_read on public.%I for select to authenticated using (winp_private.tenant_role_for(tenant_id) = ''company_admin'')', relation);
  end loop;
end $$;

grant select on public.tenants, public.memberships, public.platform_admins to authenticated;
create policy tenant_directory on public.tenants for select to authenticated
using (winp_private.tenant_role_for(id) is not null or (select winp_private.is_platform_admin()));
create policy own_memberships on public.memberships for select to authenticated
using (user_id = (select auth.uid()) or winp_private.tenant_role_for(tenant_id) = 'company_admin');
create policy own_platform_role on public.platform_admins for select to authenticated
using (user_id = (select auth.uid()));
