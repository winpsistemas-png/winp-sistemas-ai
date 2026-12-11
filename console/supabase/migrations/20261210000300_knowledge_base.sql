alter table public.knowledge
  add column price_cents integer,
  add constraint knowledge_title_length check (char_length(btrim(title)) between 1 and 160) not valid,
  add constraint knowledge_body_valid check (
    char_length(body) <= 4000 and (kind = 'price' or btrim(body) <> '')
  ) not valid,
  add constraint knowledge_price_valid check (
    (kind = 'price' and price_cents is not null and price_cents between 0 and 999999999)
    or (kind <> 'price' and price_cents is null)
  ) not valid;

create index knowledge_lookup on public.knowledge (tenant_id, kind, lower(btrim(title)));

grant insert (tenant_id, title, body, kind, price_cents),
  update (title, body, kind, price_cents) on public.knowledge to authenticated;

create policy knowledge_admin_insert on public.knowledge for insert to authenticated
with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy knowledge_admin_update on public.knowledge for update to authenticated
using (winp_private.tenant_role_for(tenant_id) = 'company_admin')
with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create function public.lookup_knowledge(company_id uuid, entry_kind text, entry_title text)
returns table (id uuid, title text, body text, kind text, price_cents integer)
language sql stable security invoker set search_path = ''
as $$
  with matches as (
    select k.id, k.title, k.body, k.kind, k.price_cents
    from public.knowledge as k
    where k.tenant_id = company_id
      and k.kind = entry_kind
      and pg_catalog.lower(pg_catalog.btrim(k.title)) = pg_catalog.lower(pg_catalog.btrim(entry_title))
    limit 2
  )
  select m.id, m.title, m.body, m.kind, m.price_cents
  from matches as m
  where (select count(*) from matches) = 1
    and (
      (m.kind = 'price' and m.price_cents between 0 and 999999999)
      or (m.kind in ('faq', 'catalog') and pg_catalog.btrim(m.body) <> '')
    );
$$;

revoke all on function public.lookup_knowledge(uuid, text, text) from public, anon, authenticated;
grant execute on function public.lookup_knowledge(uuid, text, text) to authenticated;
